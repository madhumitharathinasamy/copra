import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getNavItemsForRole } from "@/lib/auth/roles";
import { requireDashboardRole } from "@/lib/auth/session";
import { getUserPreferredLanguage } from "@/lib/copra/queries";
import { COPRA_BILINGUAL, tLabel } from "@/lib/i18n/copra-labels";
import {
  IncomingCoconutSummaryTable,
  type IncomingCoconutSummaryRow,
} from "@/components/dashboard/IncomingCoconutSummaryTable";
import type { CopraMakingBatch, PreferredLanguage } from "@/types/database";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatInr(amount: number): string {
  return `₹${inrFormatter.format(amount)}`;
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
  yourExtraExpense: number;
  yourNetProfitLoss: number;
  totalShells: number;
  iceCreamLotCount: number;
  iceCreamCompletedCount: number;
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

  let summaryRecords: IncomingCoconutSummaryRow[] = [];
  let turnoverSummary: TurnoverSummary | null = null;

  try {
    const supabase = await createClient();
    const [langResult, lotsResult, batchesResult] = await Promise.all([
      profile.role !== "father"
        ? getUserPreferredLanguage(profile.id)
        : Promise.resolve<PreferredLanguage>("en"),
      supabase
        .from("incoming_lots")
        .select(
          "id, supplier_name, coconut_count, coconut_weight_kg, delivery_date"
        )
        .order("delivery_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(25),
      canViewTurnovers
        ? supabase
            .from("copra_making_batches")
            .select(
              "total_spend, total_return, net_profit_loss, is_completed, ice_cream_shell_enabled, selected_shell_count, ice_cream_shell_value, amount_to_return_to_father, father_profit_loss, ice_cream_extra_expense, ice_cream_copra_return, your_spend, your_return, your_profit_loss, ice_cream_completed"
            )
        : Promise.resolve({ data: null }),
    ]);

    language = langResult;

    if (lotsResult.data) {
      summaryRecords = lotsResult.data as IncomingCoconutSummaryRow[];
    }

    if (canViewTurnovers && batchesResult.data) {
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
          yourExtraExpense: 0,
          yourNetProfitLoss: 0,
          totalShells: 0,
          iceCreamLotCount: 0,
          iceCreamCompletedCount: 0,
        };

        for (const row of rows) {
          const isIc = Boolean(row.ice_cream_shell_enabled);
          const normalReturn = Number(row.total_return ?? 0);
          const returnedFather = isIc
            ? Number(row.amount_to_return_to_father ?? 0)
            : 0;
          const lotSpend = Number(row.total_spend ?? 0);
          const fatherNet = isIc
            ? Number(row.father_profit_loss ?? 0)
            : Number(row.net_profit_loss ?? 0);

          summary.fatherTurnover += normalReturn + returnedFather;
          summary.fatherSpend += lotSpend;
          summary.fatherNetProfitLoss += fatherNet;
          summary.fatherBatchCount += 1;
          if (row.is_completed) {
            summary.fatherCompletedCount += 1;
          }

          if (isIc) {
            summary.yourTurnover += Number(row.your_return ?? 0);
            summary.yourShellSales += Number(row.ice_cream_shell_value ?? 0);
            summary.yourCopraReturn += Number(row.ice_cream_copra_return ?? 0);
            summary.yourSpend += Number(row.your_spend ?? 0);
            summary.returnedToFather += Number(
              row.amount_to_return_to_father ?? 0
            );
            summary.yourExtraExpense += Number(
              row.ice_cream_extra_expense ?? 0
            );
            summary.yourNetProfitLoss += Number(row.your_profit_loss ?? 0);
            summary.totalShells += Number(row.selected_shell_count ?? 0);
            summary.iceCreamLotCount += 1;
            if (row.ice_cream_completed || row.is_completed) {
              summary.iceCreamCompletedCount += 1;
            }
          }
        }

        turnoverSummary = summary;
      }
  } catch {
    // Keep dashboard clean if tables are not migrated yet.
  }

  const accessDescription =
    profile.role === "admin"
      ? tLabel(
          language,
          "Administrator access: full visibility across user approvals, Admin Settings, Management Settings, User Settings, Encrypted Vault, Incoming Lots, Copra Making, and Ice Cream Shell Making.",
          "நிர்வாகி அணுகல்: பயனர் ஒப்புதல், நிர்வாக அமைப்புகள், மேலாண்மை அமைப்புகள், பெட்டகம், உள்வரும் தொகுப்புகள், கொப்பரை தயாரிப்பு மற்றும் ஐஸ்கிரீம் ஓடு தயாரிப்பு."
        )
      : profile.role === "father"
        ? "Executive read-only access: restricted to Dashboard and Incoming Lots only."
        : profile.role === "management"
          ? tLabel(
              language,
              "Management access: Dashboard, Incoming Lots, Copra Making, Ice Cream Shell Making, History, Encrypted Vault, Management Settings, and User Settings.",
              "மேலாண்மை அணுகல்: முகப்பு, உள்வரும் தொகுப்புகள், கொப்பரை தயாரிப்பு, ஐஸ்கிரீம் ஓடு தயாரிப்பு, வரலாறு, பெட்டகம் மற்றும் அமைப்புகள்."
            )
          : tLabel(
              language,
              "Approved staff access: Dashboard, Incoming Lots, Encrypted Vault, and User Settings.",
              "பணியாளர் அணுகல்: முகப்பு, உள்வரும் தொகுப்புகள், பெட்டகம் மற்றும் பயனர் அமைப்புகள்."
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

      <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-stone-950">
          {tLabel(
            language,
            COPRA_BILINGUAL.dashboardTitle.en,
            COPRA_BILINGUAL.dashboardTitle.ta
          )}
        </h1>
        <p className="mt-2 text-sm text-stone-700">{accessDescription}</p>

        <dl className="mt-6 grid gap-4 rounded-xl border border-stone-200 bg-stone-50 p-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">
              {tLabel(language, "Username", "பயனர் பெயர்")}
            </dt>
            <dd className="mt-1 font-mono text-stone-900">
              {profile.username ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">
              {tLabel(language, "Email", "மின்னஞ்சல்")}
            </dt>
            <dd className="mt-1 font-mono text-stone-900">{profile.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">
              {tLabel(language, "Account Status", "கணக்கு நிலை")}
            </dt>
            <dd className="mt-1 font-semibold capitalize text-emerald-700">
              {profile.status}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">
              {tLabel(language, "Assigned Role", "பங்கு")}
            </dt>
            <dd className="mt-1 font-semibold uppercase text-stone-900">
              {profile.role}
            </dd>
          </div>
        </dl>

        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            {tLabel(
              language,
              COPRA_BILINGUAL.authorizedSections.en,
              COPRA_BILINGUAL.authorizedSections.ta
            )}
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-h-[48px] items-center justify-between rounded-xl border border-stone-300 bg-stone-50 px-4 py-3 text-sm font-semibold text-stone-950 transition hover:border-emerald-700 hover:bg-emerald-50/40"
              >
                <span>{language === "ta" ? item.labelTa : item.label}</span>
                <span className="text-xs font-bold text-emerald-800">
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.openLink.en,
                    COPRA_BILINGUAL.openLink.ta
                  )}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {canViewTurnovers && turnoverSummary ? (
        <section
          aria-labelledby="turnover-separation-heading"
          className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm sm:p-8"
        >
          <div>
            <h2
              id="turnover-separation-heading"
              className="text-lg font-bold tracking-tight text-stone-950"
            >
              {tLabel(
                language,
                COPRA_BILINGUAL.turnoverSectionTitle.en,
                COPRA_BILINGUAL.turnoverSectionTitle.ta
              )}
            </h2>
            <p className="mt-1 text-xs text-stone-700">
              {tLabel(
                language,
                COPRA_BILINGUAL.turnoverSectionSubtitle.en,
                COPRA_BILINGUAL.turnoverSectionSubtitle.ta
              )}
            </p>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {/* 1. Previous / Father's Turnover */}
            <article className="rounded-2xl border-2 border-emerald-700 bg-emerald-50/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emerald-900">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.fatherTurnoverTag.en,
                      COPRA_BILINGUAL.fatherTurnoverTag.ta
                    )}
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-stone-950">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.fatherTurnoverTitle.en,
                      COPRA_BILINGUAL.fatherTurnoverTitle.ta
                    )}
                  </h3>
                </div>
                <Link
                  href="/dashboard/copra-making"
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-emerald-700 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-50"
                >
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.copraMakingTitle.en,
                    COPRA_BILINGUAL.copraMakingTitle.ta
                  )}{" "}
                  →
                </Link>
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                  <dt className="text-[11px] font-bold uppercase text-stone-600">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.fatherTotalTurnover.en,
                      COPRA_BILINGUAL.fatherTotalTurnover.ta
                    )}
                  </dt>
                  <dd className="mt-1 text-base font-bold text-stone-950">
                    {formatInr(turnoverSummary.fatherTurnover)}
                  </dd>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                  <dt className="text-[11px] font-bold uppercase text-stone-600">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.fatherTotalSpend.en,
                      COPRA_BILINGUAL.fatherTotalSpend.ta
                    )}
                  </dt>
                  <dd className="mt-1 text-base font-bold text-stone-950">
                    {formatInr(turnoverSummary.fatherSpend)}
                  </dd>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                  <dt className="text-[11px] font-bold uppercase text-stone-600">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.fatherNetProfitLoss.en,
                      COPRA_BILINGUAL.fatherNetProfitLoss.ta
                    )}
                  </dt>
                  <dd
                    className={
                      turnoverSummary.fatherNetProfitLoss >= 0
                        ? "mt-1 text-base font-bold text-emerald-800"
                        : "mt-1 text-base font-bold text-red-700"
                    }
                  >
                    {formatInr(turnoverSummary.fatherNetProfitLoss)}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-stone-700">
                {tLabel(language, "Saved Copra Lots", "சேமிக்கப்பட்ட கொப்பரை தொகுப்புகள்")}:{" "}
                <strong>{turnoverSummary.fatherBatchCount}</strong> ·{" "}
                {tLabel(language, "Completed", "முடிந்தது")}:{" "}
                <strong>{turnoverSummary.fatherCompletedCount}</strong>
              </p>
            </article>

            {/* 2. Ice Cream Shell Making Turnover (Your Turnover) */}
            <article className="rounded-2xl border-2 border-amber-500 bg-amber-50/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-950">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.iceCreamTurnoverTag.en,
                      COPRA_BILINGUAL.iceCreamTurnoverTag.ta
                    )}
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-stone-950">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.iceCreamTurnoverTitle.en,
                      COPRA_BILINGUAL.iceCreamTurnoverTitle.ta
                    )}
                  </h3>
                </div>
                <Link
                  href="/dashboard/ice-cream-shell"
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-amber-600 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-50"
                >
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.iceCreamShellTitle.en,
                    COPRA_BILINGUAL.iceCreamShellTitle.ta
                  )}{" "}
                  →
                </Link>
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-amber-200 bg-white p-3.5">
                  <dt className="text-[11px] font-bold uppercase text-stone-600">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.yourTotalTurnover.en,
                      COPRA_BILINGUAL.yourTotalTurnover.ta
                    )}
                  </dt>
                  <dd className="mt-1 text-base font-bold text-stone-950">
                    {formatInr(turnoverSummary.yourTurnover)}
                  </dd>
                  <p className="mt-1 text-[11px] text-stone-600">
                    {tLabel(language, "Ice Cream Shells", "ஐஸ்கிரீம் ஓடுகள்")}:{" "}
                    {turnoverSummary.totalShells.toLocaleString("en-IN")} pcs (
                    {formatInr(turnoverSummary.yourShellSales)})
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-white p-3.5">
                  <dt className="text-[11px] font-bold uppercase text-stone-600">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.yourTotalSpend.en,
                      COPRA_BILINGUAL.yourTotalSpend.ta
                    )}
                  </dt>
                  <dd className="mt-1 text-base font-bold text-stone-950">
                    {formatInr(turnoverSummary.yourSpend)}
                  </dd>
                  <p className="mt-1 text-[11px] text-stone-600">
                    {tLabel(language, "To Father", "தந்தையாருக்கு")}{" "}
                    {formatInr(turnoverSummary.returnedToFather)} +{" "}
                    {tLabel(language, "Extra", "கூடுதல்")}{" "}
                    {formatInr(turnoverSummary.yourExtraExpense)}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-white p-3.5">
                  <dt className="text-[11px] font-bold uppercase text-stone-600">
                    {tLabel(
                      language,
                      COPRA_BILINGUAL.yourNetProfitLoss.en,
                      COPRA_BILINGUAL.yourNetProfitLoss.ta
                    )}
                  </dt>
                  <dd
                    className={
                      turnoverSummary.yourNetProfitLoss >= 0
                        ? "mt-1 text-base font-bold text-emerald-800"
                        : "mt-1 text-base font-bold text-red-700"
                    }
                  >
                    {formatInr(turnoverSummary.yourNetProfitLoss)}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-stone-700">
                {tLabel(language, "Ice Cream Lots", "ஐஸ்கிரீம் தொகுப்புகள்")}:{" "}
                <strong>{turnoverSummary.iceCreamLotCount}</strong> ·{" "}
                {tLabel(language, "Shells", "ஓடுகள்")}:{" "}
                <strong>
                  {turnoverSummary.totalShells.toLocaleString("en-IN")}
                </strong>{" "}
                · {tLabel(language, "Completed", "முடிந்தது")}:{" "}
                <strong>{turnoverSummary.iceCreamCompletedCount}</strong>
              </p>
            </article>
          </div>
        </section>
      ) : null}

      <IncomingCoconutSummaryTable records={summaryRecords} />
    </div>
  );
}
