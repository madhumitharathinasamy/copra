import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getNavItemsForRole } from "@/lib/auth/roles";
import { requireDashboardRole } from "@/lib/auth/session";
import {
  getIceCreamCuttingRate,
  getUserPreferredLanguage,
} from "@/lib/copra/queries";
import {
  DEFAULT_COPRA_RATES,
  reconcileSavedBatchTotals,
} from "@/lib/copra/calculator";
import { COPRA_BILINGUAL, tLabel } from "@/lib/i18n/copra-labels";
import {
  calculateVettalRemaining,
  getLocalizedLotOwner,
  translateRole,
} from "@/lib/i18n/localize";
import type {
  CopraMakingBatch,
  CopraOutputBatch,
  IncomingLot,
  PreferredLanguage,
  VettalEntry,
} from "@/types/database";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numFormatter = new Intl.NumberFormat("en-IN");

function formatInr(amount: number): string {
  return `₹${inrFormatter.format(amount)}`;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function isWithinLast30Days(
  dateOrIso: string | null | undefined,
  cutoffMs: number
): boolean {
  if (!dateOrIso) return false;
  const normalized =
    dateOrIso.length === 10 ? `${dateOrIso}T00:00:00Z` : dateOrIso;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) && parsed >= cutoffMs;
}

interface TurnoverSummary {
  fatherTurnover: number;
  fatherSpend: number;
  fatherNetProfitLoss: number;
  fatherBatchCount: number;
  fatherCompletedCount: number;
  yourTurnover: number;
  yourShellSales: number;
  yourCopraReturn: number;
  yourSpend: number;
  returnedToFather: number;
  yourCuttingCost: number;
  yourOtherExtraExpense: number;
  yourExtraExpense: number;
  yourNetProfitLoss: number;
  totalShells: number;
  iceCreamLotCount: number;
  iceCreamCompletedCount: number;
}

interface StockBreakdownRow {
  lotId: number;
  supplierName: string;
  supplierNameTa: string | null;
  deliveryDate: string;
  totalCoconuts: number;
  remainingCoconuts: number;
  weightKg: number | null;
  cutSoFar: number;
  isCompleted: boolean;
  isIceCreamShell: boolean;
}

interface DashboardKpis {
  stockCoconutsLeft: number;
  stockWeightKg: number;
  activeLotCount: number;
  activeFatherLotCount: number;
  activeIceCreamLotCount: number;
  totalCutSoFar: number;
  cuttingTypeCount: number;
  odaiyalTypeCount: number;
  soldRevenue30d: number;
  soldCopraKg30d: number;
  soldShells30d: number;
  soldLots30d: number;
  investedInStock: number;
  investedIncomingCapital: number;
  investedLaborAndOther: number;
  netSalesVsInvested: number;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ restricted?: string }>;
}) {
  const profile = await requireDashboardRole([
    "admin",
    "father",
    "management",
    "staff",
  ]);
  const params = await searchParams;
  const navItems = getNavItemsForRole(profile.role).filter(
    (item) => item.href !== "/dashboard"
  );

  let language: PreferredLanguage = "en";
  const canViewTurnovers =
    profile.role === "admin" || profile.role === "management";

  let turnoverSummary: TurnoverSummary | null = null;
  let breakdownRows: StockBreakdownRow[] = [];
  let effectiveCuttingRate: number =
    DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate;
  let kpis: DashboardKpis = {
    stockCoconutsLeft: 0,
    stockWeightKg: 0,
    activeLotCount: 0,
    activeFatherLotCount: 0,
    activeIceCreamLotCount: 0,
    totalCutSoFar: 0,
    cuttingTypeCount: 0,
    odaiyalTypeCount: 0,
    soldRevenue30d: 0,
    soldCopraKg30d: 0,
    soldShells30d: 0,
    soldLots30d: 0,
    investedInStock: 0,
    investedIncomingCapital: 0,
    investedLaborAndOther: 0,
    netSalesVsInvested: 0,
  };

  try {
    const supabase = await createClient();
    const [langResult, lotsResult, vettalResult, batchesResult, outputsResult, cuttingRate] =
      await Promise.all([
        getUserPreferredLanguage(profile.id),
        supabase
          .from("incoming_lots")
          .select("*")
          .order("delivery_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("vettal_entries")
          .select("lot_id, work_date, work_type, coconuts_taken, count_adjustment"),
        canViewTurnovers
          ? supabase.from("copra_making_batches").select("*")
          : Promise.resolve({ data: null }),
        canViewTurnovers
          ? supabase
              .from("copra_output_batches")
              .select("lot_id, batch_date, copra_weight_kg, copra_market_price, is_done, completed_at")
              .eq("is_done", true)
          : Promise.resolve({ data: null }),
        canViewTurnovers
          ? getIceCreamCuttingRate()
          : Promise.resolve(DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate),
      ]);

    language = langResult;
    effectiveCuttingRate = cuttingRate;

    const allLots = (lotsResult.data ?? []) as IncomingLot[];
    const allVettalEntries = (vettalResult.data ?? []) as Array<
      Pick<
        VettalEntry,
        "lot_id" | "work_date" | "work_type" | "coconuts_taken" | "count_adjustment"
      >
    >;

    // Group Odaiyal entries by lot and compute cumulative cutting breakdown
    const vettalByLotId = new Map<number, typeof allVettalEntries>();
    let totalCutSoFar = 0;
    let cuttingTypeCount = 0;
    let odaiyalTypeCount = 0;

    for (const entry of allVettalEntries) {
      const lotId = Number(entry.lot_id);
      const list = vettalByLotId.get(lotId) ?? [];
      list.push(entry);
      vettalByLotId.set(lotId, list);

      const taken = Math.max(0, Math.floor(Number(entry.coconuts_taken || 0)));
      totalCutSoFar += taken;
      if (entry.work_type === "coconut_odaiyaal") {
        odaiyalTypeCount += taken;
      } else {
        cuttingTypeCount += taken;
      }
    }

    const batchByLotId = new Map<number, Partial<CopraMakingBatch>>();
    if (canViewTurnovers && batchesResult.data) {
      for (const row of batchesResult.data as Partial<CopraMakingBatch>[]) {
        batchByLotId.set(Number(row.lot_id ?? 0), row);
      }
    }

    // Active stock & breakdown rows
    const nextBreakdown: StockBreakdownRow[] = [];
    let stockCoconutsLeft = 0;
    let stockWeightKg = 0;
    let activeLotCount = 0;
    let activeFatherLotCount = 0;
    let activeIceCreamLotCount = 0;
    let investedIncomingCapital = 0;
    let investedLaborAndOther = 0;

    const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
    let soldRevenue30d = 0;
    let soldCopraKg30d = 0;
    let soldShells30d = 0;
    const soldLotIds30d = new Set<number>();

    // Completed copra output batches in last 30 days
    const doneOutputs30d = (outputsResult.data ?? []) as Array<
      Pick<
        CopraOutputBatch,
        "lot_id" | "batch_date" | "copra_weight_kg" | "copra_market_price" | "is_done" | "completed_at"
      >
    >;
    const copraLotIdsWithOutput30d = new Set<number>();
    for (const ob of doneOutputs30d) {
      if (isWithinLast30Days(ob.completed_at ?? ob.batch_date, cutoffMs)) {
        const w = Math.max(0, Number(ob.copra_weight_kg ?? 0));
        const p = Math.max(0, Number(ob.copra_market_price ?? 0));
        soldCopraKg30d += w;
        const lotId = Number(ob.lot_id);
        copraLotIdsWithOutput30d.add(lotId);
        // Add copra value if its parent lot isn't already counted as completed below
        const parent = batchByLotId.get(lotId);
        if (!parent?.is_completed && !parent?.ice_cream_completed) {
          soldRevenue30d += round2(w * p);
          soldLotIds30d.add(lotId);
        }
      }
    }

    for (const lot of allLots) {
      const lotId = Number(lot.id);
      const lotEntries = vettalByLotId.get(lotId) ?? [];
      const vettalStats = calculateVettalRemaining(
        lot.coconut_count,
        lotEntries
      );
      const batch = batchByLotId.get(lotId);
      const isCompleted = Boolean(
        batch?.is_completed ||
          batch?.ice_cream_completed ||
          vettalStats.remainingCoconuts === 0
      );
      const isIceCreamShell = Boolean(batch?.ice_cream_shell_enabled);

      nextBreakdown.push({
        lotId,
        supplierName: lot.supplier_name,
        supplierNameTa: lot.supplier_name_ta ?? null,
        deliveryDate: lot.delivery_date,
        totalCoconuts: lot.coconut_count,
        remainingCoconuts: vettalStats.remainingCoconuts,
        weightKg: lot.coconut_weight_kg ?? null,
        cutSoFar: vettalStats.totalTaken,
        isCompleted,
        isIceCreamShell,
      });

      if (!isCompleted) {
        activeLotCount += 1;
        stockCoconutsLeft += vettalStats.remainingCoconuts;
        stockWeightKg += Number(lot.coconut_weight_kg ?? 0);

        if (isIceCreamShell) {
          activeIceCreamLotCount += 1;
        } else {
          activeFatherLotCount += 1;
        }

        if (canViewTurnovers) {
          const rawWeight = Number(
            batch?.coconut_weight_kg ?? lot.coconut_weight_kg ?? 0
          );
          const rawPrice = Number(
            batch?.coconut_market_price ?? lot.coconut_market_price ?? 0
          );
          const incomingCap = round2(rawWeight * rawPrice);

          if (batch) {
            const totals = reconcileSavedBatchTotals(
              batch,
              lot.coconut_count,
              cuttingRate
            );
            // Total invested without double-counting internal transfer to Father
            const totalLotCapital = round2(
              totals.totalSpend +
                (totals.isIceCreamShell ? totals.yourTotalExtraExpense : 0)
            );
            const laborAndOther = round2(
              Math.max(0, totalLotCapital - incomingCap)
            );
            investedIncomingCapital += Math.min(incomingCap, totalLotCapital);
            investedLaborAndOther += laborAndOther;
          } else {
            investedIncomingCapital += incomingCap;
          }
        }
      }
    }

    // Turnover & 30-day sales aggregation (admin & management only)
    if (canViewTurnovers && batchesResult.data) {
      const lotCoconutCountById = new Map<number, number>();
      for (const lot of allLots) {
        lotCoconutCountById.set(Number(lot.id), Number(lot.coconut_count ?? 0));
      }

      const rows = batchesResult.data as Partial<CopraMakingBatch>[];
      const summary: TurnoverSummary = {
        fatherTurnover: 0,
        fatherSpend: 0,
        fatherNetProfitLoss: 0,
        fatherBatchCount: 0,
        fatherCompletedCount: 0,
        yourTurnover: 0,
        yourShellSales: 0,
        yourCopraReturn: 0,
        yourSpend: 0,
        returnedToFather: 0,
        yourCuttingCost: 0,
        yourOtherExtraExpense: 0,
        yourExtraExpense: 0,
        yourNetProfitLoss: 0,
        totalShells: 0,
        iceCreamLotCount: 0,
        iceCreamCompletedCount: 0,
      };

      for (const row of rows) {
        const lotId = Number(row.lot_id ?? 0);
        const lotCoconutCount = lotCoconutCountById.get(lotId) ?? 0;
        const totals = reconcileSavedBatchTotals(
          row,
          lotCoconutCount,
          cuttingRate
        );

        summary.fatherTurnover += totals.fatherTotalReturn;
        summary.fatherSpend += totals.totalSpend;
        summary.fatherNetProfitLoss += totals.isIceCreamShell
          ? totals.fatherProfitLoss
          : totals.netProfitLoss;
        summary.fatherBatchCount += 1;
        if (row.is_completed) {
          summary.fatherCompletedCount += 1;
        }

        if (totals.isIceCreamShell) {
          summary.yourTurnover += totals.yourReturn;
          summary.yourShellSales += Number(row.ice_cream_shell_value ?? 0);
          summary.yourCopraReturn += Number(row.ice_cream_copra_return ?? 0);
          summary.yourSpend += totals.yourSpend;
          summary.returnedToFather += totals.amountToReturnToFather;
          summary.yourCuttingCost += totals.iceCreamCuttingCost;
          summary.yourOtherExtraExpense += totals.iceCreamExtraExpense;
          summary.yourExtraExpense += totals.yourTotalExtraExpense;
          summary.yourNetProfitLoss += totals.yourProfitLoss;
          summary.totalShells += Number(row.selected_shell_count ?? 0);
          summary.iceCreamLotCount += 1;
          if (row.ice_cream_completed || row.is_completed) {
            summary.iceCreamCompletedCount += 1;
          }
        }

        // Rolling 30-day completed lot sales (no double-counting internal transfer)
        const lotCompleted = Boolean(
          row.is_completed || row.ice_cream_completed
        );
        const completedTimestamp =
          row.ice_cream_completed_at ?? row.completed_at ?? row.updated_at;
        if (lotCompleted && isWithinLast30Days(completedTimestamp, cutoffMs)) {
          soldLotIds30d.add(lotId);
          soldRevenue30d += round2(
            totals.fatherTotalReturn +
              totals.yourReturn -
              totals.amountToReturnToFather
          );
          if (!copraLotIdsWithOutput30d.has(lotId)) {
            soldCopraKg30d += Number(row.copra_weight_kg ?? 0);
          }
          if (totals.isIceCreamShell) {
            soldShells30d += Number(row.selected_shell_count ?? 0);
          }
        }
      }

      turnoverSummary = summary;
    }

    const investedInStock = round2(
      investedIncomingCapital + investedLaborAndOther
    );

    breakdownRows = nextBreakdown;
    kpis = {
      stockCoconutsLeft,
      stockWeightKg: round2(stockWeightKg),
      activeLotCount,
      activeFatherLotCount,
      activeIceCreamLotCount,
      totalCutSoFar,
      cuttingTypeCount,
      odaiyalTypeCount,
      soldRevenue30d: round2(soldRevenue30d),
      soldCopraKg30d: round2(soldCopraKg30d),
      soldShells30d,
      soldLots30d: soldLotIds30d.size,
      investedInStock,
      investedIncomingCapital: round2(investedIncomingCapital),
      investedLaborAndOther: round2(investedLaborAndOther),
      netSalesVsInvested: round2(soldRevenue30d - investedInStock),
    };
  } catch {
    // Keep dashboard clean if tables are not migrated yet.
  }

  const activeRows = breakdownRows.filter((row) => !row.isCompleted);
  const displayRows = (activeRows.length > 0 ? activeRows : breakdownRows).slice(
    0,
    12
  );

  const accessDescription =
    profile.role === "admin"
      ? tLabel(
          language,
          "Administrator overview across stock, Odaiyal cutting, Copra Making, and Ice Cream Shell Making.",
          "இருப்பு, உடையாள் வெட்டுதல், கொப்பரை தயாரிப்பு மற்றும் ஐஸ்கிரீம் ஓடு தயாரிப்பின் முழு பார்வை."
        )
      : profile.role === "father"
        ? tLabel(
            language,
            "Executive read-only view: live stock counts and incoming coconut overview.",
            "நிர்வாக பார்வை மட்டுமே: இருப்பு எண்ணிக்கை மற்றும் உள்வரும் தேங்காய் சுருக்கம்."
          )
        : profile.role === "management"
          ? tLabel(
              language,
              "Management overview across stock, Odaiyal, Copra Making, Ice Cream Shell Making, and History.",
              "மேலாண்மை பார்வை: இருப்பு, உடையாள், கொப்பரை தயாரிப்பு, ஐஸ்கிரீம் ஓடு தயாரிப்பு மற்றும் வரலாறு."
            )
          : tLabel(
              language,
              "Staff overview: live stock counts, Incoming Lots, Odaiyal, Vault, and User Settings.",
              "பணியாளர் பார்வை: இருப்பு, உள்வரும் தொகுப்புகள், உடையாள், பெட்டகம் மற்றும் அமைப்புகள்."
            );

  return (
    <div className="space-y-6">
      {params.restricted === "1" ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Access restricted: your current role (<code>{profile.role}</code>)
          does not have permission to open that route.
        </div>
      ) : null}

      {/* Compact Workspace Header */}
      <section className="rounded-2xl border border-[#E3E8E5] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,20,0.04)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-stone-950">
              {tLabel(
                language,
                COPRA_BILINGUAL.dashboardTitle.en,
                COPRA_BILINGUAL.dashboardTitle.ta
              )}
            </h1>
            <p className="mt-1 text-sm text-stone-600">{accessDescription}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#0B4D36] ring-1 ring-inset ring-emerald-200">
              {profile.status === "approved"
                ? tLabel(language, "Approved", "அனுமதிக்கப்பட்டது")
                : profile.status}
            </span>
            <span className="inline-flex items-center rounded-full bg-[#F1F5F3] px-3 py-1 text-xs font-bold uppercase tracking-wide text-stone-800">
              {translateRole(language, profile.role)}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {navItems.slice(0, 5).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DCE4E0] bg-[#F8FAF9] px-3.5 py-1.5 text-xs font-semibold text-stone-800 transition hover:border-[#0B4D36]/40 hover:bg-emerald-50 hover:text-[#0B4D36]"
            >
              <span>{language === "ta" ? item.labelTa : item.label}</span>
              <span className="text-[#0B4D36]">→</span>
            </Link>
          ))}
        </div>
      </section>

      {/* 1. Top KPI Summary Cards */}
      <section
        aria-label={tLabel(language, "Key Metrics", "முக்கிய அளவீடுகள்")}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {/* KPI 1: Coconuts Left in Stock */}
        <article className="rounded-2xl border border-[#0B4D36] bg-[#0B4D36] p-5 text-white shadow-[0_6px_18px_rgba(11,77,54,0.14)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100/85">
            {tLabel(
              language,
              "Coconuts Left in Stock",
              "இருப்பில் உள்ள தேங்காய்கள்"
            )}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white sm:text-3xl">
            {numFormatter.format(kpis.stockCoconutsLeft)}
          </p>
          <p className="mt-2 text-[11px] leading-snug text-emerald-100/80 tabular-nums">
            {tLabel(language, "Active lots", "செயலில் உள்ளவை")}:{" "}
            <strong className="text-white">{kpis.activeLotCount}</strong> ·{" "}
            {numFormatter.format(kpis.stockWeightKg)} kg
          </p>
        </article>

        {/* KPI 2: Sold (Last 30 Days) — revenue for ops roles; lot count for read-only */}
        <article className="rounded-2xl border border-[#E3E8E5] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            {tLabel(
              language,
              "Sold (Last 30 Days)",
              "விற்பனை (கடந்த 30 நாட்கள்)"
            )}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-stone-950 sm:text-3xl">
            {canViewTurnovers
              ? formatInr(kpis.soldRevenue30d)
              : numFormatter.format(breakdownRows.length - kpis.activeLotCount)}
          </p>
          <p className="mt-2 text-[11px] leading-snug text-stone-500 tabular-nums">
            {canViewTurnovers
              ? `${tLabel(language, "Copra", "கொப்பரை")} ${numFormatter.format(kpis.soldCopraKg30d)} kg · ${tLabel(language, "Shells", "ஓடுகள்")} ${numFormatter.format(kpis.soldShells30d)} · ${kpis.soldLots30d} ${tLabel(language, "lots", "தொகுப்பு")}`
              : tLabel(
                  language,
                  "Completed incoming lots",
                  "முடிந்த உள்வரும் தொகுப்புகள்"
                )}
          </p>
        </article>

        {/* KPI 3: Total Invested in Stock (ops roles) / Total Active Weight */}
        <article className="rounded-2xl border border-[#E3E8E5] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            {canViewTurnovers
              ? tLabel(
                  language,
                  "Total Invested in Stock",
                  "இருப்பில் முதலீடு"
                )
              : tLabel(language, "Active Stock Weight", "செயலில் உள்ள எடை")}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-stone-950 sm:text-3xl">
            {canViewTurnovers
              ? formatInr(kpis.investedInStock)
              : `${numFormatter.format(kpis.stockWeightKg)} kg`}
          </p>
          <p className="mt-2 text-[11px] leading-snug text-stone-500 tabular-nums">
            {canViewTurnovers
              ? `${tLabel(language, "Lots", "தொகுப்பு")} ${formatInr(kpis.investedIncomingCapital)} + ${tLabel(language, "Labor/Other", "கூலி/பிற")} ${formatInr(kpis.investedLaborAndOther)}`
              : tLabel(
                  language,
                  "Combined weight of active lots",
                  "செயலில் உள்ள தொகுப்புகளின் மொத்த எடை"
                )}
          </p>
        </article>

        {/* KPI 4: Coconuts Cut So Far (Odaiyal) */}
        <article className="rounded-2xl border border-[#E3E8E5] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            {tLabel(
              language,
              "Coconuts Cut So Far",
              "இதுவரை வெட்டிய தேங்காய்கள்"
            )}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#0B4D36] sm:text-3xl">
            {numFormatter.format(kpis.totalCutSoFar)}
          </p>
          <p className="mt-2 text-[11px] leading-snug text-stone-500 tabular-nums">
            {tLabel(language, "Cutting", "வெட்டுதல்")}:{" "}
            {numFormatter.format(kpis.cuttingTypeCount)} ·{" "}
            {tLabel(language, "Odaiyal", "உடையாள்")}:{" "}
            {numFormatter.format(kpis.odaiyalTypeCount)}
          </p>
        </article>
      </section>

      {/* 2. Turnover Separation Finance Cards (Admin & Management) */}
      {canViewTurnovers && turnoverSummary ? (
        <section
          aria-labelledby="turnover-separation-heading"
          className="grid gap-5 lg:grid-cols-2"
        >
          {/* Father's Turnover */}
          <article className="flex flex-col justify-between rounded-2xl border border-[#E3E8E5] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-[#0B4D36] ring-1 ring-inset ring-emerald-200">
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.fatherTurnoverTag.en,
                    COPRA_BILINGUAL.fatherTurnoverTag.ta
                  )}
                </span>
                <Link
                  href="/dashboard/copra-making"
                  className="inline-flex min-h-[34px] items-center rounded-full border border-[#DCE4E0] bg-[#F8FAF9] px-3.5 py-1 text-xs font-semibold text-[#0B4D36] transition hover:bg-emerald-50"
                >
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.copraMakingTitle.en,
                    COPRA_BILINGUAL.copraMakingTitle.ta
                  )}{" "}
                  →
                </Link>
              </div>

              <h2
                id="turnover-separation-heading"
                className="mt-4 text-sm font-medium text-stone-600"
              >
                {tLabel(
                  language,
                  COPRA_BILINGUAL.fatherTurnoverTitle.en,
                  COPRA_BILINGUAL.fatherTurnoverTitle.ta
                )}
              </h2>
              <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-stone-950 sm:text-3xl">
                {formatInr(turnoverSummary.fatherTurnover)}
              </p>

              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#EAEFED] bg-[#F8FAF9] p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.fatherTotalSpend.en,
                      COPRA_BILINGUAL.fatherTotalSpend.ta
                    )}
                  </dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-stone-950">
                    {formatInr(turnoverSummary.fatherSpend)}
                  </dd>
                </div>

                <div className="rounded-xl border border-[#EAEFED] bg-[#F8FAF9] p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.fatherNetProfitLoss.en,
                      COPRA_BILINGUAL.fatherNetProfitLoss.ta
                    )}
                  </dt>
                  <dd
                    className={
                      turnoverSummary.fatherNetProfitLoss >= 0
                        ? "mt-1 text-lg font-bold tabular-nums text-[#0B4D36]"
                        : "mt-1 text-lg font-bold tabular-nums text-red-700"
                    }
                  >
                    {formatInr(turnoverSummary.fatherNetProfitLoss)}
                  </dd>
                </div>
              </dl>
            </div>

            <p className="mt-4 border-t border-[#EAEFED] pt-3 text-xs text-stone-600 tabular-nums">
              {tLabel(language, "Saved Copra Lots", "சேமிக்கப்பட்ட கொப்பரை தொகுப்புகள்")}:{" "}
              <strong className="text-stone-900">
                {turnoverSummary.fatherBatchCount}
              </strong>{" "}
              · {tLabel(language, "Completed", "முடிந்தது")}:{" "}
              <strong className="text-stone-900">
                {turnoverSummary.fatherCompletedCount}
              </strong>
            </p>
          </article>

          {/* Ice Cream Shell Making Turnover (Your Turnover) */}
          <article className="flex flex-col justify-between rounded-2xl border border-[#E3E8E5] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-900 ring-1 ring-inset ring-amber-200">
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.iceCreamTurnoverTag.en,
                    COPRA_BILINGUAL.iceCreamTurnoverTag.ta
                  )}
                </span>
                <Link
                  href="/dashboard/ice-cream-shell"
                  className="inline-flex min-h-[34px] items-center rounded-full border border-[#DCE4E0] bg-[#F8FAF9] px-3.5 py-1 text-xs font-semibold text-[#0B4D36] transition hover:bg-emerald-50"
                >
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.iceCreamShellTitle.en,
                    COPRA_BILINGUAL.iceCreamShellTitle.ta
                  )}{" "}
                  →
                </Link>
              </div>

              <h3 className="mt-4 text-sm font-medium text-stone-600">
                {tLabel(
                  language,
                  COPRA_BILINGUAL.iceCreamTurnoverTitle.en,
                  COPRA_BILINGUAL.iceCreamTurnoverTitle.ta
                )}
              </h3>
              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <p className="text-2xl font-bold tracking-tight tabular-nums text-stone-950 sm:text-3xl">
                  {formatInr(turnoverSummary.yourTurnover)}
                </p>
                <span className="text-xs text-stone-500 tabular-nums">
                  {numFormatter.format(turnoverSummary.totalShells)} pcs
                </span>
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#EAEFED] bg-[#F8FAF9] p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.yourTotalSpend.en,
                      COPRA_BILINGUAL.yourTotalSpend.ta
                    )}
                  </dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-stone-950">
                    {formatInr(turnoverSummary.yourSpend)}
                  </dd>
                  <p className="mt-1 text-[11px] leading-snug text-stone-500 tabular-nums">
                    {tLabel(language, "To Father", "தந்தையாருக்கு")}{" "}
                    {formatInr(turnoverSummary.returnedToFather)} +{" "}
                    {tLabel(language, "Cutting", "வெட்டு")}{" "}
                    {formatInr(turnoverSummary.yourCuttingCost)} +{" "}
                    {tLabel(language, "Other", "பிற")}{" "}
                    {formatInr(turnoverSummary.yourOtherExtraExpense)}
                  </p>
                </div>

                <div className="rounded-xl border border-[#EAEFED] bg-[#F8FAF9] p-3.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.yourNetProfitLoss.en,
                      COPRA_BILINGUAL.yourNetProfitLoss.ta
                    )}
                  </dt>
                  <dd
                    className={
                      turnoverSummary.yourNetProfitLoss >= 0
                        ? "mt-1 text-lg font-bold tabular-nums text-[#0B4D36]"
                        : "mt-1 text-lg font-bold tabular-nums text-red-700"
                    }
                  >
                    {formatInr(turnoverSummary.yourNetProfitLoss)}
                  </dd>
                </div>
              </dl>
            </div>

            <p className="mt-4 border-t border-[#EAEFED] pt-3 text-xs text-stone-600 tabular-nums">
              {tLabel(language, "Ice Cream Lots", "ஐஸ்கிரீம் தொகுப்புகள்")}:{" "}
              <strong className="text-stone-900">
                {turnoverSummary.iceCreamLotCount}
              </strong>{" "}
              · {tLabel(language, "Cutting Rate", "வெட்டுக் கூலி")}:{" "}
              <strong className="text-stone-900">
                ₹{effectiveCuttingRate.toFixed(2)}
              </strong>{" "}
              · {tLabel(language, "Completed", "முடிந்தது")}:{" "}
              <strong className="text-stone-900">
                {turnoverSummary.iceCreamCompletedCount}
              </strong>
            </p>
          </article>
        </section>
      ) : null}

      {/* 3. Stock & Overall Breakdown List */}
      <section
        aria-labelledby="stock-breakdown-heading"
        className="rounded-2xl border border-[#E3E8E5] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,20,0.04)] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="stock-breakdown-heading"
              className="text-base font-bold tracking-tight text-stone-950"
            >
              {tLabel(
                language,
                "Stock & Overall Breakdown",
                "இருப்பு & ஒட்டுமொத்த விவரம்"
              )}
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {tLabel(
                language,
                "Active coconut lots with live remaining counts, weight, and Odaiyal cutting progress.",
                "செயலில் உள்ள தேங்காய் தொகுப்புகள், மீதமுள்ள எண்ணிக்கை, எடை மற்றும் உடையாள் வெட்டு முன்னேற்றம்."
              )}
            </p>
          </div>
          {profile.role !== "father" ? (
            <Link
              href="/dashboard/odaiyal"
              className="inline-flex min-h-[34px] items-center rounded-full border border-[#DCE4E0] bg-[#F8FAF9] px-3.5 py-1 text-xs font-semibold text-[#0B4D36] transition hover:bg-emerald-50"
            >
              {tLabel(language, "Open Odaiyal →", "உடையாள் திறக்க →")}
            </Link>
          ) : null}
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#EAEFED]">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-[#F8FAF9] text-[11px] uppercase tracking-wider text-stone-500">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">
                  {tLabel(
                    language,
                    "Owner Name",
                    "உரிமையாளர் பெயர்"
                  )}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">
                  {tLabel(
                    language,
                    "Remaining Coconuts",
                    "மீதமுள்ள தேங்காய்கள்"
                  )}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">
                  {tLabel(language, "Weight (kg)", "எடை (kg)")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">
                  {tLabel(language, "Cut So Far", "வெட்டியவை")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">
                  {tLabel(language, "Status", "நிலை")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {displayRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-sm text-stone-500"
                  >
                    {tLabel(
                      language,
                      "No incoming lots recorded yet.",
                      "உள்வரும் தொகுப்புகள் இன்னும் இல்லை."
                    )}
                  </td>
                </tr>
              ) : (
                displayRows.map((row) => (
                  <tr
                    key={row.lotId}
                    className="transition hover:bg-[#FAFBFB]"
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-stone-900">
                        {getLocalizedLotOwner(language, {
                          supplier_name: row.supplierName,
                          supplier_name_ta: row.supplierNameTa,
                        })}
                      </p>
                      <p className="font-mono text-[11px] text-stone-500">
                        {row.deliveryDate}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-stone-900">
                      {numFormatter.format(row.remainingCoconuts)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-stone-700">
                      {row.weightKg !== null
                        ? `${numFormatter.format(row.weightKg)} kg`
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-stone-700">
                      {numFormatter.format(row.cutSoFar)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span
                        className={
                          row.isCompleted
                            ? "inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700"
                            : row.isIceCreamShell
                              ? "inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-inset ring-amber-200"
                              : "inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0B4D36] ring-1 ring-inset ring-emerald-200"
                        }
                      >
                        {row.isCompleted
                          ? tLabel(language, "Completed", "முடிந்தது")
                          : row.isIceCreamShell
                            ? tLabel(language, "Ice Cream", "ஐஸ்கிரீம்")
                            : tLabel(language, "Active", "செயலில்")}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Quick Overall Summary Rows (Admin & Management) */}
        {canViewTurnovers && turnoverSummary ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#EAEFED] bg-[#F8FAF9] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {tLabel(
                  language,
                  "Father's Copra Making",
                  "தந்தையார் கொப்பரை தயாரிப்பு"
                )}
              </p>
              <dl className="mt-2 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(language, "Spend", "செலவு")}
                  </dt>
                  <dd className="font-semibold text-stone-900">
                    {formatInr(turnoverSummary.fatherSpend)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(language, "Settlement", "தீர்வு மதிப்பு")}
                  </dt>
                  <dd className="font-semibold text-[#0B4D36]">
                    {formatInr(turnoverSummary.fatherTurnover)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(language, "Active Lots", "மீதமுள்ள தொகுப்பு")}
                  </dt>
                  <dd className="font-semibold text-stone-900">
                    {kpis.activeFatherLotCount} / {kpis.activeLotCount}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-[#EAEFED] bg-[#F8FAF9] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {tLabel(
                  language,
                  "Ice Cream Shell Making",
                  "ஐஸ்கிரீம் ஓடு தயாரிப்பு"
                )}
              </p>
              <dl className="mt-2 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(language, "Your Turnover", "உங்கள் வருவாய்")}
                  </dt>
                  <dd className="font-semibold text-stone-900">
                    {formatInr(turnoverSummary.yourTurnover)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(
                      language,
                      `Cutting (₹${effectiveCuttingRate.toFixed(2)})`,
                      `வெட்டு (₹${effectiveCuttingRate.toFixed(2)})`
                    )}
                  </dt>
                  <dd className="font-semibold text-stone-900">
                    {formatInr(turnoverSummary.yourCuttingCost)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(language, "Shells / Rev", "ஓடுகள் / வருவாய்")}
                  </dt>
                  <dd className="font-semibold text-stone-900">
                    {numFormatter.format(turnoverSummary.totalShells)} ·{" "}
                    {formatInr(turnoverSummary.yourShellSales)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-[#EAEFED] bg-[#F8FAF9] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {tLabel(
                  language,
                  "30d Sales vs. Invested Stock",
                  "30 நா. விற்பனை vs முதலீடு"
                )}
              </p>
              <dl className="mt-2 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(language, "Sold (30d)", "விற்பனை (30 நா.)")}
                  </dt>
                  <dd className="font-semibold text-stone-900">
                    {formatInr(kpis.soldRevenue30d)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">
                    {tLabel(language, "Invested Stock", "இருப்பு முதலீடு")}
                  </dt>
                  <dd className="font-semibold text-stone-900">
                    {formatInr(kpis.investedInStock)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[#E3E8E5] pt-1">
                  <dt className="font-semibold text-stone-700">
                    {tLabel(language, "Net Position", "நிகர நிலை")}
                  </dt>
                  <dd
                    className={
                      kpis.netSalesVsInvested >= 0
                        ? "font-bold text-[#0B4D36]"
                        : "font-bold text-red-700"
                    }
                  >
                    {formatInr(kpis.netSalesVsInvested)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
