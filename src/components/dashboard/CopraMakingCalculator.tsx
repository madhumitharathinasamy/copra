"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SaveCopraBatchResult } from "@/lib/copra/save-batch";
import {
  calculateCopraMaking,
  calculateIceCreamShellSplit,
} from "@/lib/copra/calculator";
import { COPRA_BILINGUAL, tLabel } from "@/lib/i18n/copra-labels";
import { getLocalizedLotOwner } from "@/lib/i18n/localize";
import { getTodayIsoDate } from "@/lib/lots/dates";
import type {
  CopraMakingBatch,
  CopraMakingDefaultRates,
  CopraOutputBatch,
  IncomingLot,
  PreferredLanguage,
  ProfileRole,
} from "@/types/database";

interface CopraBatchDraft {
  id?: number | null;
  key: string;
  batchDate: string;
  copraWeightKg: string;
  copraMarketPrice: string;
  notes: string;
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatInr(amount: number): string {
  return `₹${inrFormatter.format(amount)}`;
}

interface CopraMakingCalculatorProps {
  role: ProfileRole;
  lot: IncomingLot;
  savedBatch: CopraMakingBatch | null;
  outputBatches: CopraOutputBatch[];
  defaultRates: CopraMakingDefaultRates;
  schemaNotice?: string | null;
  mode?: "copra" | "ice-cream";
  language?: PreferredLanguage;
}

export function CopraMakingCalculator({
  role,
  lot,
  savedBatch,
  outputBatches,
  defaultRates,
  schemaNotice,
  mode = "copra",
  language = "en",
}: CopraMakingCalculatorProps) {
  const router = useRouter();
  const [state, setState] = useState<SaveCopraBatchResult>({});
  const [pendingButtonKey, setPendingButtonKey] = useState<string | null>(null);
  const [isTogglingMode, setIsTogglingMode] = useState(false);
  const isIceCreamMode = mode === "ice-cream";

  const [doneOutputs, setDoneOutputs] = useState<CopraOutputBatch[]>(() =>
    outputBatches.filter((b) => b.is_done)
  );

  function buildActiveDrafts(rows: CopraOutputBatch[]): CopraBatchDraft[] {
    const active = rows.filter((b) => !b.is_done);
    if (active.length > 0) {
      return active.map((row, idx) => ({
        id: row.id,
        key: `saved-${row.id}-${idx}`,
        batchDate: row.batch_date || getTodayIsoDate(),
        copraWeightKg: String(row.copra_weight_kg),
        copraMarketPrice: String(row.copra_market_price),
        notes: row.notes ?? "",
      }));
    }

    // If all existing batches are already marked done, do not fabricate a 0 kg placeholder batch
    if (rows.some((b) => b.is_done)) {
      return [];
    }

    // Legacy single-batch fallback if no copra_output_batches rows exist yet
    if (
      rows.length === 0 &&
      savedBatch &&
      !savedBatch.is_completed &&
      (savedBatch.copra_weight_kg > 0 || savedBatch.copra_market_price > 0)
    ) {
      return [
        {
          key: `legacy-${lot.id}`,
          batchDate: lot.delivery_date || getTodayIsoDate(),
          copraWeightKg: String(savedBatch.copra_weight_kg),
          copraMarketPrice: String(savedBatch.copra_market_price),
          notes: "",
        },
      ];
    }

    return [
      {
        key: `fresh-${lot.id}-1`,
        batchDate: lot.delivery_date || getTodayIsoDate(),
        copraWeightKg: "0",
        copraMarketPrice: String(defaultRates.default_copra_rate),
        notes: "",
      },
    ];
  }

  const [coconutWeightKg, setCoconutWeightKg] = useState(
    String(savedBatch?.coconut_weight_kg ?? lot.coconut_weight_kg ?? 0)
  );
  const [coconutMarketPrice, setCoconutMarketPrice] = useState(
    String(savedBatch?.coconut_market_price ?? lot.coconut_market_price ?? 0)
  );
  const [vettalRate, setVettalRate] = useState(
    String(savedBatch?.vettal_rate_per_1000 ?? defaultRates.vettal_rate_per_1000)
  );
  const [uriAalRate, setUriAalRate] = useState(
    String(
      savedBatch?.uri_aal_rate_per_1000 ?? defaultRates.uri_aal_rate_per_1000
    )
  );
  const [driverFee, setDriverFee] = useState(
    String(savedBatch?.driver_fee ?? defaultRates.driver_fee)
  );
  const [eathuKooliRate, setEathuKooliRate] = useState(
    String(
      savedBatch?.eathu_kooli_rate_per_1000 ??
        defaultRates.eathu_kooli_rate_per_1000
    )
  );
  const [odaiAalRate, setOdaiAalRate] = useState(
    String(
      savedBatch?.odai_aal_rate_per_1000 ?? defaultRates.odai_aal_rate_per_1000
    )
  );
  const [otherExpenses, setOtherExpenses] = useState(
    String(savedBatch?.other_expenses ?? 0)
  );
  const [huskCount, setHuskCount] = useState(
    String(savedBatch?.husk_count ?? lot.coconut_count)
  );
  const [huskMarketPrice, setHuskMarketPrice] = useState(
    String(savedBatch?.husk_market_price ?? defaultRates.default_husk_rate)
  );
  const [shellWeightKg, setShellWeightKg] = useState(
    String(savedBatch?.shell_weight_kg ?? 0)
  );
  const [shellMarketPrice, setShellMarketPrice] = useState(
    String(savedBatch?.shell_market_price ?? defaultRates.default_shell_rate)
  );
  const [normalShellCount, setNormalShellCount] = useState(
    savedBatch?.normal_shell_count !== null &&
      savedBatch?.normal_shell_count !== undefined
      ? String(savedBatch.normal_shell_count)
      : ""
  );
  const [copraBatches, setCopraBatches] = useState<CopraBatchDraft[]>(() =>
    buildActiveDrafts(outputBatches)
  );
  const [notes, setNotes] = useState(savedBatch?.notes ?? "");

  // Ice Cream Shell Making split & Father Settlement / Tally state
  const [iceCreamCoconutCount, setIceCreamCoconutCount] = useState(() =>
    String(
      savedBatch?.ice_cream_coconut_count && savedBatch.ice_cream_coconut_count > 0
        ? savedBatch.ice_cream_coconut_count
        : lot.coconut_count
    )
  );
  const [selectedShellCount, setSelectedShellCount] = useState(() =>
    String(
      savedBatch?.selected_shell_count && savedBatch.selected_shell_count > 0
        ? savedBatch.selected_shell_count
        : savedBatch?.ice_cream_coconut_count &&
            savedBatch.ice_cream_coconut_count > 0
          ? savedBatch.ice_cream_coconut_count
          : lot.coconut_count
    )
  );
  const [shellPricePerShell, setShellPricePerShell] = useState(
    String(
      savedBatch?.shell_price_per_shell ??
        defaultRates.default_ice_cream_shell_price ??
        8
    )
  );
  const [fatherCopraWeightKg, setFatherCopraWeightKg] = useState(
    String(savedBatch?.father_copra_weight_kg ?? 0)
  );
  const [referenceCopraRate, setReferenceCopraRate] = useState(
    String(
      savedBatch?.reference_copra_rate ??
        defaultRates.default_reference_copra_rate ??
        144
    )
  );
  const [settlementCopraRate, setSettlementCopraRate] = useState(
    String(
      savedBatch?.settlement_copra_rate ??
        defaultRates.default_settlement_copra_rate ??
        140
    )
  );
  const [fatherNormalShellWeightKg, setFatherNormalShellWeightKg] = useState(
    () => {
      const copraW = savedBatch?.father_copra_weight_kg ?? 0;
      if (
        savedBatch?.father_normal_shell_weight_kg !== undefined &&
        savedBatch?.father_normal_shell_weight_kg !== null
      ) {
        return String(savedBatch.father_normal_shell_weight_kg);
      }
      return String(copraW);
    }
  );
  const [isNormalShellWeightOverridden, setIsNormalShellWeightOverridden] =
    useState(() => {
      if (
        savedBatch?.father_normal_shell_weight_kg === undefined ||
        savedBatch?.father_normal_shell_weight_kg === null
      ) {
        return false;
      }
      return (
        Number(savedBatch.father_normal_shell_weight_kg) !==
        Number(savedBatch.father_copra_weight_kg ?? 0)
      );
    });
  const [fatherNormalShellRate, setFatherNormalShellRate] = useState(
    String(
      savedBatch?.father_normal_shell_rate ??
        savedBatch?.shell_market_price ??
        defaultRates.default_shell_rate ??
        0
    )
  );
  const [fatherDeductions, setFatherDeductions] = useState(
    String(savedBatch?.father_deductions ?? 0)
  );
  const [iceCreamExtraExpense, setIceCreamExtraExpense] = useState(
    String(savedBatch?.ice_cream_extra_expense ?? 0)
  );
  const [iceCreamCuttingRate, setIceCreamCuttingRate] = useState(
    String(
      savedBatch?.ice_cream_cutting_rate ??
        defaultRates.ice_cream_cutting_rate ??
        1.05
    )
  );

  const ratesLocked =
    !defaultRates.allow_manual_rate_override && role !== "admin";

  function applyAdminDefaults() {
    setVettalRate(String(defaultRates.vettal_rate_per_1000));
    setUriAalRate(String(defaultRates.uri_aal_rate_per_1000));
    setDriverFee(String(defaultRates.driver_fee));
    setEathuKooliRate(String(defaultRates.eathu_kooli_rate_per_1000));
    setOdaiAalRate(String(defaultRates.odai_aal_rate_per_1000));
    setHuskMarketPrice(String(defaultRates.default_husk_rate));
    setShellMarketPrice(String(defaultRates.default_shell_rate));
    setFatherNormalShellRate(String(defaultRates.default_shell_rate));
    setShellPricePerShell(
      String(defaultRates.default_ice_cream_shell_price ?? 8)
    );
    setReferenceCopraRate(
      String(defaultRates.default_reference_copra_rate ?? 144)
    );
    setSettlementCopraRate(
      String(defaultRates.default_settlement_copra_rate ?? 140)
    );
    setIceCreamCuttingRate(String(defaultRates.ice_cream_cutting_rate ?? 1.05));
  }

  function handleAddCopraBatch() {
    setCopraBatches((prev) => [
      ...prev,
      {
        key: `batch-${Date.now()}-${prev.length + 1}`,
        batchDate: getTodayIsoDate(),
        copraWeightKg: "0",
        copraMarketPrice: String(defaultRates.default_copra_rate),
        notes: "",
      },
    ]);
  }

  function handleUpdateCopraBatch(
    key: string,
    field: keyof Omit<CopraBatchDraft, "key">,
    value: string
  ) {
    setCopraBatches((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, [field]: value } : item
      )
    );
  }

  function handleRemoveCopraBatch(key: string) {
    setCopraBatches((prev) =>
      prev.length <= 1 ? prev : prev.filter((item) => item.key !== key)
    );
  }

  const allBatchesForCalculation = [
    ...doneOutputs.map((b) => ({
      copraWeightKg: Number(b.copra_weight_kg || 0),
      copraMarketPrice: Number(b.copra_market_price || 0),
    })),
    ...copraBatches.map((b) => ({
      copraWeightKg: Number(b.copraWeightKg || 0),
      copraMarketPrice: Number(b.copraMarketPrice || 0),
    })),
  ];

  const effectiveIceCreamEnabled =
    isIceCreamMode || Boolean(savedBatch?.ice_cream_shell_enabled);

  const calc = calculateCopraMaking({
    coconutCount: lot.coconut_count,
    coconutWeightKg: Number(coconutWeightKg || 0),
    coconutMarketPrice: Number(coconutMarketPrice || 0),
    vettalRatePer1000: Number(vettalRate || 0),
    uriAalRatePer1000: Number(uriAalRate || 0),
    driverFee: Number(driverFee || 0),
    eathuKooliRatePer1000: Number(eathuKooliRate || 0),
    odaiAalRatePer1000: Number(odaiAalRate || 0),
    iceCreamShellEnabled: effectiveIceCreamEnabled,
    iceCreamCoconutCount: effectiveIceCreamEnabled
      ? Number(iceCreamCoconutCount || 0)
      : 0,
    otherExpenses: Number(otherExpenses || 0),
    huskCount: Number(huskCount || 0),
    huskMarketPrice: Number(huskMarketPrice || 0),
    shellWeightKg: Number(shellWeightKg || 0),
    shellMarketPrice: Number(shellMarketPrice || 0),
    copraBatches: allBatchesForCalculation,
  });

  const icCalc = calculateIceCreamShellSplit(calc, lot.coconut_count, {
    iceCreamCoconutCount: Number(iceCreamCoconutCount || 0),
    selectedShellCount: Number(selectedShellCount || 0),
    shellPricePerShell: Number(shellPricePerShell || 0),
    fatherCopraWeightKg: Number(fatherCopraWeightKg || 0),
    referenceCopraRate: Number(referenceCopraRate || 0),
    settlementCopraRate: Number(settlementCopraRate || 0),
    fatherNormalShellWeightKg: isNormalShellWeightOverridden
      ? Number(fatherNormalShellWeightKg || 0)
      : Number(fatherCopraWeightKg || 0),
    fatherNormalShellRate: Number(fatherNormalShellRate || 0),
    fatherDeductions: Number(fatherDeductions || 0),
    iceCreamExtraExpense: Number(iceCreamExtraExpense || 0),
    iceCreamCuttingRate: Number(iceCreamCuttingRate || 0),
    iceCreamShellEnabled: effectiveIceCreamEnabled,
  });

  const isProfit = calc.netProfitLoss >= 0;
  const isYourProfit = icCalc.yourProfitLoss >= 0;
  const isFatherProfit = icCalc.fatherProfitLoss >= 0;
  const localizedOwnerName = getLocalizedLotOwner(language, lot);

  async function handleToggleIceCreamMode(nextEnabled: boolean) {
    if (isTogglingMode || pendingButtonKey !== null) return;
    setIsTogglingMode(true);
    setState({});
    try {
      const response = await fetch("/api/ice-cream-shell/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ lot_id: lot.id, enabled: nextEnabled }),
      });
      const body = (await response.json()) as {
        error?: string;
        redirectTo?: string;
      };
      if (!response.ok) {
        setState({
          error: body.error ?? "Failed to switch Ice Cream Shell Making mode.",
        });
        return;
      }
      router.push(
        body.redirectTo ??
          (nextEnabled
            ? `/dashboard/ice-cream-shell/${lot.id}`
            : `/dashboard/copra-making/${lot.id}`)
      );
      router.refresh();
    } catch (err) {
      setState({
        error:
          err instanceof Error
            ? `Failed to switch mode: ${err.message}`
            : "Failed to switch mode.",
      });
    } finally {
      setIsTogglingMode(false);
    }
  }

  async function submitBatchRequest(options?: {
    markBatchIndex?: number;
    completeLot?: boolean;
    buttonKey?: string;
  }) {
    if (pendingButtonKey !== null) return;
    const activeKey =
      options?.buttonKey ??
      (options?.completeLot
        ? "done-lot"
        : options?.markBatchIndex !== undefined
          ? `done-batch-${options.markBatchIndex}`
          : "save-lot");
    setPendingButtonKey(activeKey);
    setState({});

    try {
      const response = await fetch("/api/copra-making", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          lot_id: lot.id,
          coconut_weight_kg: coconutWeightKg,
          coconut_market_price: coconutMarketPrice,
          vettal_rate_per_1000: vettalRate,
          uri_aal_rate_per_1000: uriAalRate,
          driver_fee: driverFee,
          eathu_kooli_rate_per_1000: eathuKooliRate,
          odai_aal_rate_per_1000: odaiAalRate,
          other_expenses: otherExpenses,
          husk_count: huskCount,
          husk_market_price: huskMarketPrice,
          shell_weight_kg: shellWeightKg,
          shell_market_price: shellMarketPrice,
          normal_shell_count: normalShellCount || null,
          copra_batches: copraBatches.map((b) => ({
            id: b.id ?? null,
            batch_date: b.batchDate,
            copra_weight_kg: b.copraWeightKg,
            copra_market_price: b.copraMarketPrice,
            notes: b.notes,
          })),
          ice_cream_shell_enabled: isIceCreamMode
            ? true
            : Boolean(savedBatch?.ice_cream_shell_enabled ?? false),
          ice_cream_coconut_count: iceCreamCoconutCount,
          selected_shell_count: selectedShellCount,
          shell_price_per_shell: shellPricePerShell,
          father_copra_weight_kg: fatherCopraWeightKg,
          reference_copra_rate: referenceCopraRate,
          settlement_copra_rate: settlementCopraRate,
          father_normal_shell_weight_kg: isNormalShellWeightOverridden
            ? fatherNormalShellWeightKg
            : fatherCopraWeightKg,
          father_normal_shell_rate: fatherNormalShellRate,
          father_deductions: fatherDeductions,
          ice_cream_extra_expense: iceCreamExtraExpense,
          ice_cream_cutting_rate: iceCreamCuttingRate,
          complete_ice_cream: Boolean(isIceCreamMode && options?.completeLot),
          mark_batch_index: options?.markBatchIndex ?? null,
          complete_lot: Boolean(options?.completeLot),
          notes,
        }),
      });

      const body = (await response.json()) as SaveCopraBatchResult;
      setState(body);

      if (response.ok) {
        if (body.lotCompleted) {
          router.push(
            isIceCreamMode
              ? "/dashboard/ice-cream-shell"
              : "/dashboard/copra-making"
          );
          router.refresh();
          return;
        }

        if (body.outputBatches) {
          setDoneOutputs(body.outputBatches.filter((b) => b.is_done));
          setCopraBatches(buildActiveDrafts(body.outputBatches));
        }
        router.refresh();
      }
    } catch (err) {
      setState({
        error:
          err instanceof Error
            ? `Failed to save Copra Making calculation: ${err.message}`
            : "Failed to save Copra Making calculation.",
      });
    } finally {
      setPendingButtonKey(null);
    }
  }

  function handleSaveSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitBatchRequest({ buttonKey: "save-lot" });
  }

  return (
    <div className="space-y-6">
      {schemaNotice ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-950"
        >
          {schemaNotice}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-stone-950">
            {isIceCreamMode
              ? tLabel(
                  language,
                  `Ice Cream Shell Making · ${localizedOwnerName}`,
                  `ஐஸ்கிரீம் ஓடு தயாரிப்பு · ${localizedOwnerName}`
                )
              : tLabel(
                  language,
                  `Copra Making · ${localizedOwnerName}`,
                  `கொப்பரை தயாரிப்பு · ${localizedOwnerName}`
                )}
          </h1>
          <p className="mt-0.5 text-xs text-stone-700">
            {tLabel(language, "Delivery Date", "தேதி")}:{" "}
            <span className="font-mono">{lot.delivery_date}</span> ·{" "}
            {lot.coconut_count.toLocaleString("en-IN")}{" "}
            {tLabel(language, "coconuts", "தேங்காய்கள்")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isIceCreamMode ? (
            <>
              <button
                type="button"
                disabled={isTogglingMode}
                onClick={() => void handleToggleIceCreamMode(false)}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-500 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
              >
                {tLabel(
                  language,
                  "Move Back to Copra Making",
                  "கொப்பரை தயாரிப்புக்கு திரும்பு"
                )}
              </button>
              <Link
                href="/dashboard/ice-cream-shell"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
              >
                {tLabel(
                  language,
                  "← All Ice Cream Shell Cards",
                  "← அனைத்து ஐஸ்கிரீம் ஓடு அட்டைகள்"
                )}
              </Link>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isTogglingMode}
                onClick={() => void handleToggleIceCreamMode(true)}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-600 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
              >
                {tLabel(
                  language,
                  COPRA_BILINGUAL.iceCreamToggleLabel.en + " →",
                  COPRA_BILINGUAL.iceCreamToggleLabel.ta + " →"
                )}
              </button>
              <Link
                href="/dashboard/copra-making"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
              >
                {tLabel(
                  language,
                  "← All Lot Cards",
                  "← அனைத்து தொகுப்பு அட்டைகள்"
                )}
              </Link>
            </>
          )}
          <Link
            href="/dashboard/copra-making/history"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
          >
            {tLabel(language, "History →", "வரலாறு →")}
          </Link>
        </div>
      </div>

      <form onSubmit={handleSaveSubmit} className="space-y-6">
        {state.error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
          >
            {state.error}
          </div>
        ) : null}
        {state.success ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
          >
            {state.success}
          </div>
        ) : null}

        {isIceCreamMode ? (
          <>
            {/* Ice Cream Shell Split vs. Normal Coconut Shell Details */}
            <section className="rounded-2xl border-2 border-amber-500 bg-amber-50/30 p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-stone-950">
                    {tLabel(
                      language,
                      "1. Lot Split: Ice Cream Shells vs. Normal Coconut Shells",
                      "1. தொகுப்பு பிரிப்பு: ஐஸ்கிரீம் ஓடுகள் vs சாதாரண தேங்காய் ஓடுகள்"
                    )}
                  </h2>
                  <p className="mt-1 text-xs text-stone-700">
                    {tLabel(
                      language,
                      "Track selected Ice Cream Shells (per-piece pricing) alongside remaining Normal Coconut Shells (weight × rate).",
                      "தேர்ந்தெடுத்த ஐஸ்கிரீம் ஓடுகள் (எண்ணிக்கை விலை) மற்றும் மீதமுள்ள சாதாரண தேங்காய் ஓடுகள் (எடை × விலை) இரண்டையும் தனித்தனியாக கண்காணிக்கவும்."
                    )}
                  </p>
                </div>
                <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-bold text-amber-950">
                  {tLabel(language, "Total Lot", "மொத்த தொகுப்பு")}:{" "}
                  {lot.coconut_count.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {/* Left: Selected Ice Cream Shells */}
                <div className="rounded-xl border-2 border-amber-400 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-amber-950">
                      {tLabel(
                        language,
                        "Ice Cream Shells (Selected)",
                        "ஐஸ்கிரீம் ஓடுகள் (தேர்வு)"
                      )}
                    </h3>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                      {formatInr(icCalc.iceCreamShellValue)}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="ice_cream_coconut_count"
                        className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                      >
                        {tLabel(
                          language,
                          "Ice Cream Coconuts (Selected)",
                          "ஐஸ்கிரீம் தேங்காய்கள் (தேர்வு)"
                        )}
                      </label>
                      <input
                        id="ice_cream_coconut_count"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max={lot.coconut_count}
                        step="1"
                        required
                        value={iceCreamCoconutCount}
                        onChange={(e) =>
                          setIceCreamCoconutCount(e.target.value)
                        }
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="selected_shell_count"
                        className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                      >
                        {tLabel(
                          language,
                          "Selected Shell Count",
                          "தேர்ந்தெடுத்த ஓடு எண்ணிக்கை"
                        )}
                      </label>
                      <div className="mt-1.5 flex gap-2">
                        <input
                          id="selected_shell_count"
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          required
                          value={selectedShellCount}
                          onChange={(e) =>
                            setSelectedShellCount(e.target.value)
                          }
                          className="min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedShellCount(
                              String(icCalc.iceCreamCoconutCount)
                            )
                          }
                          className="min-h-[48px] shrink-0 rounded-xl border border-stone-400 bg-white px-3 text-xs font-bold text-stone-900 hover:bg-stone-100"
                        >
                          {tLabel(language, "Match", "சமன்")}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="shell_price_per_shell"
                        className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                      >
                        {tLabel(
                          language,
                          "Shell Price (₹ / shell)",
                          "ஓடு விலை (₹ / ஓடு)"
                        )}
                      </label>
                      <input
                        id="shell_price_per_shell"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        required
                        value={shellPricePerShell}
                        onChange={(e) => setShellPricePerShell(e.target.value)}
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                      />
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-700">
                        {tLabel(
                          language,
                          "Ice Cream Shell Value",
                          "ஐஸ்கிரீம் ஓடு மதிப்பு"
                        )}
                      </p>
                      <p className="mt-1 text-lg font-bold text-amber-950">
                        {formatInr(icCalc.iceCreamShellValue)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-700">
                        {icCalc.selectedShellCount.toLocaleString("en-IN")} pcs ×{" "}
                        {formatInr(icCalc.shellPricePerShell)}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-amber-950">
                        {tLabel(language, "Cutting Labor", "வெட்டும் கூலி")}:{" "}
                        {icCalc.iceCreamCoconutCount.toLocaleString("en-IN")} ×{" "}
                        {formatInr(icCalc.iceCreamCuttingRate)} ={" "}
                        {formatInr(icCalc.iceCreamCuttingCost)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right: Normal Coconut Shells (Remaining) */}
                <div className="rounded-xl border-2 border-emerald-600 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-emerald-950">
                      {tLabel(
                        language,
                        "Normal Coconut Shells (Remaining)",
                        "சாதாரண தேங்காய் ஓடுகள் (மீதம்)"
                      )}
                    </h3>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-950">
                      {formatInr(calc.shellValue)}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-700">
                        {tLabel(
                          language,
                          "Remaining Normal Coconuts",
                          "மீதமுள்ள சாதாரண தேங்காய்கள்"
                        )}
                      </p>
                      <p className="mt-1 text-lg font-bold text-emerald-950">
                        {icCalc.remainingCopraCoconuts.toLocaleString("en-IN")}
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-600">
                        {lot.coconut_count.toLocaleString("en-IN")} −{" "}
                        {icCalc.iceCreamCoconutCount.toLocaleString("en-IN")}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="normal_shell_count"
                        className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                      >
                        {tLabel(
                          language,
                          "Normal Shell Count (Optional)",
                          "சாதாரண ஓடு எண்ணிக்கை (விருப்பம்)"
                        )}
                      </label>
                      <input
                        id="normal_shell_count"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        value={normalShellCount}
                        onChange={(e) => setNormalShellCount(e.target.value)}
                        placeholder={String(icCalc.remainingCopraCoconuts)}
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ic_normal_shell_weight_kg"
                        className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                      >
                        {tLabel(
                          language,
                          "Normal Shell Weight (kg)",
                          "சாதாரண ஓடு எடை (kg)"
                        )}
                      </label>
                      <input
                        id="ic_normal_shell_weight_kg"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        required
                        value={shellWeightKg}
                        onChange={(e) => setShellWeightKg(e.target.value)}
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ic_normal_shell_rate"
                        className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                      >
                        {tLabel(
                          language,
                          "Normal Shell Rate (₹ / kg)",
                          "சாதாரண ஓடு விலை (₹ / kg)"
                        )}
                      </label>
                      <input
                        id="ic_normal_shell_rate"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        required
                        value={shellMarketPrice}
                        onChange={(e) => setShellMarketPrice(e.target.value)}
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                      />
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs font-semibold text-emerald-900">
                    {tLabel(
                      language,
                      "Remaining Normal Shell Value",
                      "மீதமுள்ள சாதாரண ஓடு மதிப்பு"
                    )}
                    : {Number(shellWeightKg || 0)} kg ×{" "}
                    {formatInr(Number(shellMarketPrice || 0))}/kg ={" "}
                    <strong>{formatInr(calc.shellValue)}</strong>
                  </p>
                </div>
              </div>
            </section>

            {/* Father Settlement / Tally & Split Profit / Loss */}
            <section className="rounded-2xl border-2 border-stone-800 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-stone-950">
                    {tLabel(
                      language,
                      "2. Father Settlement / Tally Inputs",
                      "2. தந்தையார் தீர்வு கணக்கு உள்ளீடுகள்"
                    )}
                  </h2>
                  <p className="mt-1 text-xs text-stone-700">
                    {tLabel(
                      language,
                      "Return-to-father uses Copra Rate Difference + Normal Shell Return − Deductions (keeping Ice Cream Shell piece revenue separate).",
                      "தந்தையாருக்கு திருப்பித் தரும் தொகை: கொப்பரை விலை வித்தியாசம் + சாதாரண ஓடு மதிப்பு − கழிவுகள் (ஐஸ்கிரீம் ஓடு வருமானம் தனித்தனியாக கணக்கிடப்படும்)."
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label
                    htmlFor="father_copra_weight_kg"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Copra Tally Weight (kg)",
                      "தந்தையார் கொப்பரை எடை (kg)"
                    )}
                  </label>
                  <input
                    id="father_copra_weight_kg"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    required
                    value={fatherCopraWeightKg}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setFatherCopraWeightKg(nextVal);
                      if (!isNormalShellWeightOverridden) {
                        setFatherNormalShellWeightKg(nextVal);
                      }
                    }}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reference_copra_rate"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Market Copra Rate (₹/kg)",
                      "சந்தை கொப்பரை விலை (₹/kg)"
                    )}
                  </label>
                  <input
                    id="reference_copra_rate"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    required
                    value={referenceCopraRate}
                    onChange={(e) => setReferenceCopraRate(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settlement_copra_rate"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Discounted Settlement Copra Rate (₹/kg)",
                      "தள்ளுபடி தீர்வு கொப்பரை விலை (₹/kg)"
                    )}
                  </label>
                  <input
                    id="settlement_copra_rate"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    required
                    value={settlementCopraRate}
                    onChange={(e) => setSettlementCopraRate(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                  <p className="mt-1 text-xs font-semibold text-emerald-900">
                    {tLabel(language, "Copra Difference", "கொப்பரை வித்தியாசம்")}:
                    ({icCalc.referenceCopraRate} − {icCalc.settlementCopraRate})
                    × {icCalc.fatherCopraWeightKg} ={" "}
                    {formatInr(icCalc.copraDifferenceValue)}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="father_normal_shell_weight_kg"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Tally Normal Shell Weight (kg)",
                      "தீர்வு சாதாரண ஓடு எடை (kg)"
                    )}
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="father_normal_shell_weight_kg"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      required
                      value={
                        isNormalShellWeightOverridden
                          ? fatherNormalShellWeightKg
                          : fatherCopraWeightKg
                      }
                      onChange={(e) => {
                        setFatherNormalShellWeightKg(e.target.value);
                        setIsNormalShellWeightOverridden(true);
                      }}
                      className="min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setFatherNormalShellWeightKg(fatherCopraWeightKg);
                        setIsNormalShellWeightOverridden(false);
                      }}
                      className="min-h-[48px] shrink-0 rounded-xl border border-stone-400 bg-white px-3 text-xs font-bold text-stone-900 hover:bg-stone-100"
                    >
                      {tLabel(language, "Match", "சமன்")}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-stone-600">
                    {isNormalShellWeightOverridden
                      ? tLabel(
                          language,
                          "Custom override active",
                          "தனிப்பயன் எடை இயக்கத்தில்"
                        )
                      : tLabel(
                          language,
                          "Auto-matched to Copra Tally Weight",
                          "கொப்பரை எடையுடன் தானாக சமன்"
                        )}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="father_normal_shell_rate"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Tally Normal Shell Rate (₹/kg)",
                      "தீர்வு சாதாரண ஓடு விலை (₹/kg)"
                    )}
                  </label>
                  <input
                    id="father_normal_shell_rate"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    required
                    value={fatherNormalShellRate}
                    onChange={(e) => setFatherNormalShellRate(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                  <p className="mt-1 text-xs font-semibold text-emerald-900">
                    {tLabel(
                      language,
                      "Normal Shell Return",
                      "சாதாரண ஓடு மதிப்பு"
                    )}
                    : {icCalc.fatherNormalShellWeightKg} ×{" "}
                    {icCalc.fatherNormalShellRate} ={" "}
                    {formatInr(icCalc.fatherNormalShellValue)}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="father_deductions"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Deductions / Weight Adj. (₹)",
                      "கழிவுகள் / எடை சரிசெய்தல் (₹)"
                    )}
                  </label>
                  <input
                    id="father_deductions"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={fatherDeductions}
                    onChange={(e) => setFatherDeductions(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ice_cream_extra_expense"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Your Other / Extra Expenses (Actual Amount) (₹)",
                      "உங்கள் பிற / கூடுதல் செலவுகள் (₹)"
                    )}
                  </label>
                  <input
                    id="ice_cream_extra_expense"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={iceCreamExtraExpense}
                    onChange={(e) => setIceCreamExtraExpense(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>
              </div>
            </section>
          </>
        ) : null}

        {/* Coconut Weight & Market Value */}
        <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-stone-950">
              {isIceCreamMode
                ? tLabel(
                    language,
                    "Coconut Weight & Market Value",
                    "தேங்காய் எடை & சந்தை மதிப்பு"
                  )
                : tLabel(
                    language,
                    "1. Coconut Lot & Market Value",
                    "1. தேங்காய் தொகுப்பு & சந்தை மதிப்பு"
                  )}
            </h2>
            <span className="text-sm font-bold text-emerald-900">
              {tLabel(language, "Coconut Value", "தேங்காய் மதிப்பு")}:{" "}
              {formatInr(calc.coconutValue)}
            </span>
          </div>

          {!isIceCreamMode ? (
            <dl className="mt-4 grid gap-4 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs font-bold uppercase text-stone-600">
                  {tLabel(
                    language,
                    "Coconut Owner Name",
                    "தேங்காய் உரிமையாளர் பெயர்"
                  )}
                </dt>
                <dd className="mt-1 text-base font-bold text-stone-950">
                  {localizedOwnerName}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-stone-600">
                  {tLabel(
                    language,
                    "Number of Coconuts",
                    "தேங்காய் எண்ணிக்கை"
                  )}
                </dt>
                <dd className="mt-1 text-base font-bold text-stone-950">
                  {lot.coconut_count.toLocaleString("en-IN")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase text-stone-600">
                  {tLabel(language, "Delivery Date", "தேதி")}
                </dt>
                <dd className="mt-1 font-mono text-base font-bold text-stone-950">
                  {lot.delivery_date}
                </dd>
              </div>
            </dl>
          ) : null}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="calc_coconut_weight_kg"
                className="block text-xs font-bold uppercase tracking-wide text-stone-900"
              >
                Weight of Coconuts (kg)
              </label>
              <input
                id="calc_coconut_weight_kg"
                name="coconut_weight_kg"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={coconutWeightKg}
                onChange={(e) => setCoconutWeightKg(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
              />
            </div>

            <div>
              <label
                htmlFor="calc_coconut_market_price"
                className="block text-xs font-bold uppercase tracking-wide text-stone-900"
              >
                Coconut Market Price (₹ / kg)
              </label>
              <input
                id="calc_coconut_market_price"
                name="coconut_market_price"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={coconutMarketPrice}
                onChange={(e) => setCoconutMarketPrice(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
              />
            </div>
          </div>
        </section>

        {/* 2. Labor & Transport Costs */}
        <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-stone-950">
                2. Labor &amp; Transport Costs
              </h2>
              <p className="mt-1 text-xs text-stone-700">
                Vettal, Uri aal, and Eathu kooli are calculated on{" "}
                <code>
                  {lot.coconut_count.toLocaleString("en-IN")} coconuts × entered
                  rate
                </code>
                .{" "}
                {effectiveIceCreamEnabled ? (
                  <>
                    Odai aal / Breaking Labor is split:{" "}
                    <code>
                      {calc.odaiAalCoconuts.toLocaleString("en-IN")} remaining ×
                      normal rate
                    </code>{" "}
                    (Father),{" "}
                    <code>
                      {icCalc.iceCreamCoconutCount.toLocaleString("en-IN")} Ice
                      Cream × {formatInr(icCalc.iceCreamCuttingRate)}
                    </code>{" "}
                    (Your Spend).
                  </>
                ) : (
                  <>
                    Odai aal is calculated on{" "}
                    <code>
                      {lot.coconut_count.toLocaleString("en-IN")} coconuts ×
                      entered rate
                    </code>
                    .
                  </>
                )}{" "}
                (Driver Fee is flat).
                {ratesLocked ? " Rate overrides are locked by Admin Settings." : ""}
              </p>
            </div>
            {!ratesLocked ? (
              <button
                type="button"
                onClick={applyAdminDefaults}
                className="min-h-[44px] rounded-xl border border-stone-400 bg-white px-3.5 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
              >
                Reset to Admin Defaults
              </button>
            ) : null}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <label
                htmlFor="vettal_rate_per_1000"
                className="block text-xs font-bold text-stone-900"
              >
                Vettal / Plucking (₹ / coconut)
              </label>
              <input
                id="vettal_rate_per_1000"
                name="vettal_rate_per_1000"
                type="number"
                step="0.01"
                min="0"
                required
                readOnly={ratesLocked}
                value={vettalRate}
                onChange={(e) => setVettalRate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950 read-only:bg-stone-100"
              />
              <p className="mt-1.5 text-xs font-bold text-stone-800">
                Vettal Cost: {formatInr(calc.vettalCost)}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <label
                htmlFor="uri_aal_rate_per_1000"
                className="block text-xs font-bold text-stone-900"
              >
                Uri aal / Husk Removal (₹ / coconut)
              </label>
              <input
                id="uri_aal_rate_per_1000"
                name="uri_aal_rate_per_1000"
                type="number"
                step="0.01"
                min="0"
                required
                readOnly={ratesLocked}
                value={uriAalRate}
                onChange={(e) => setUriAalRate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950 read-only:bg-stone-100"
              />
              <p className="mt-1.5 text-xs font-bold text-stone-800">
                Uri aal Cost: {formatInr(calc.uriAalCost)}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <label
                htmlFor="calc_driver_fee"
                className="block text-xs font-bold text-stone-900"
              >
                Driver Fee (₹ flat)
              </label>
              <input
                id="calc_driver_fee"
                name="driver_fee"
                type="number"
                step="0.01"
                min="0"
                required
                readOnly={ratesLocked}
                value={driverFee}
                onChange={(e) => setDriverFee(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950 read-only:bg-stone-100"
              />
              <p className="mt-1.5 text-xs font-bold text-stone-800">
                Driver Fee: {formatInr(calc.driverFee)}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <label
                htmlFor="eathu_kooli_rate_per_1000"
                className="block text-xs font-bold text-stone-900"
              >
                Eathu kooli / Hauling (₹ / coconut)
              </label>
              <input
                id="eathu_kooli_rate_per_1000"
                name="eathu_kooli_rate_per_1000"
                type="number"
                step="0.01"
                min="0"
                required
                readOnly={ratesLocked}
                value={eathuKooliRate}
                onChange={(e) => setEathuKooliRate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950 read-only:bg-stone-100"
              />
              <p className="mt-1.5 text-xs font-bold text-stone-800">
                Eathu kooli Cost: {formatInr(calc.eathuKooliCost)}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <label
                htmlFor="odai_aal_rate_per_1000"
                className="block text-xs font-bold text-stone-900"
              >
                Odai aal / Breaking Labor (₹ / coconut)
              </label>
              <input
                id="odai_aal_rate_per_1000"
                name="odai_aal_rate_per_1000"
                type="number"
                step="0.01"
                min="0"
                required
                readOnly={ratesLocked}
                value={odaiAalRate}
                onChange={(e) => setOdaiAalRate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950 read-only:bg-stone-100"
              />
              <p className="mt-1.5 text-xs font-bold text-stone-800">
                Odai aal Cost: {formatInr(calc.odaiAalCost)}
                {effectiveIceCreamEnabled ? (
                  <span className="mt-0.5 block font-normal text-stone-700">
                    ({calc.odaiAalCoconuts.toLocaleString("en-IN")} remaining ×{" "}
                    {formatInr(Number(odaiAalRate || 0))} · Ice Cream{" "}
                    {icCalc.iceCreamCoconutCount.toLocaleString("en-IN")} ×{" "}
                    {formatInr(icCalc.iceCreamCuttingRate)} ={" "}
                    {formatInr(icCalc.iceCreamCuttingCost)} in Your Spend)
                  </span>
                ) : null}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <label
                htmlFor="other_expenses"
                className="block text-xs font-bold text-stone-900"
              >
                {tLabel(
                  language,
                  "Other Expenses (Actual Amount) (₹)",
                  "பிற செலவுகள் (உண்மையான தொகை) (₹)"
                )}
              </label>
              <input
                id="other_expenses"
                name="other_expenses"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={otherExpenses}
                onChange={(e) => setOtherExpenses(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950"
              />
              <p className="mt-1.5 text-xs font-bold text-stone-800">
                {tLabel(language, "Other Expenses", "பிற செலவுகள்")}:{" "}
                {formatInr(calc.otherExpenses)}
              </p>
            </div>
          </div>
        </section>

        {/* 3. Husk, Shell & Copra Output Returns */}
        <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-stone-950">
            {isIceCreamMode
              ? tLabel(
                  language,
                  "Husk & Remaining Copra Output Batches",
                  "மட்டை & மீதமுள்ள கொப்பரை தொகுப்புகள்"
                )
              : "3. Husk, Shell & Copra Output Returns"}
          </h2>

          <div
            className={
              isIceCreamMode
                ? "mt-4 grid gap-4 sm:grid-cols-2"
                : "mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            }
          >
            <div>
              <label
                htmlFor="husk_count"
                className="block text-xs font-bold uppercase tracking-wide text-stone-900"
              >
                Husk Count
              </label>
              <input
                id="husk_count"
                name="husk_count"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                required
                value={huskCount}
                onChange={(e) => setHuskCount(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
              />
            </div>

            <div>
              <label
                htmlFor="husk_market_price"
                className="block text-xs font-bold uppercase tracking-wide text-stone-900"
              >
                Husk Market Price (₹ / husk)
              </label>
              <input
                id="husk_market_price"
                name="husk_market_price"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                required
                value={huskMarketPrice}
                onChange={(e) => setHuskMarketPrice(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
              />
              <p className="mt-1 text-xs font-semibold text-stone-700">
                Husk Value: {formatInr(calc.huskValue)}
              </p>
            </div>

            {!isIceCreamMode ? (
              <>
                <div>
                  <label
                    htmlFor="shell_weight_kg"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Shell Weight (kg)
                  </label>
                  <input
                    id="shell_weight_kg"
                    name="shell_weight_kg"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    required
                    value={shellWeightKg}
                    onChange={(e) => setShellWeightKg(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="shell_market_price"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Shell Market Price (₹ / kg)
                  </label>
                  <input
                    id="shell_market_price"
                    name="shell_market_price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    required
                    value={shellMarketPrice}
                    onChange={(e) => setShellMarketPrice(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                  <p className="mt-1 text-xs font-semibold text-stone-700">
                    Shell Value: {formatInr(calc.shellValue)}
                  </p>
                </div>
              </>
            ) : null}
          </div>

          {/* Active Copra Output Batches */}
          <div className="mt-6 space-y-4 rounded-xl border border-stone-300 bg-stone-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-950">
                  Active Copra Batches ({copraBatches.length})
                </h3>
                <p className="text-xs text-stone-700">
                  Add 1 or more Copra drying/sale batches. Click{" "}
                  <strong>Save</strong> to store or <strong>Done</strong> when
                  copra &amp; shell from that batch are sent out to move it to{" "}
                  <Link
                    href="/dashboard/copra-making/history"
                    className="font-bold text-emerald-800 underline"
                  >
                    History
                  </Link>
                  .
                </p>
                {doneOutputs.length > 0 ? (
                  <p className="mt-1 text-xs font-semibold text-emerald-900">
                    {doneOutputs.length} completed batch(es) already moved to
                    History and included in lot totals below.
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={handleAddCopraBatch}
                className="min-h-[44px] rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
              >
                + Add Copra Batch
              </button>
            </div>

            <div className="space-y-3">
              {copraBatches.length === 0 ? (
                <div className="rounded-xl border border-stone-300 bg-white p-4 text-xs text-stone-700">
                  All batches so far have been moved to History. Click{" "}
                  <strong>+ Add Copra Batch</strong> to log another batch, or{" "}
                  <strong>Save</strong> / <strong>Done (Move to History)</strong>{" "}
                  below.
                </div>
              ) : null}
              {copraBatches.map((batch, index) => {
                const batchWeight = Math.max(
                  0,
                  Number(batch.copraWeightKg || 0)
                );
                const batchPrice = Math.max(
                  0,
                  Number(batch.copraMarketPrice || 0)
                );
                const batchValue =
                  Math.round(batchWeight * batchPrice * 100) / 100;
                const coconutW = Math.max(0, Number(coconutWeightKg || 0));
                const batchPct =
                  coconutW > 0
                    ? Math.round((batchWeight / coconutW) * 10000) / 100
                    : 0;

                return (
                  <div
                    key={batch.key}
                    className="rounded-xl border border-stone-300 bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                        Copra Batch #{index + 1}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-stone-800">
                          Value: {formatInr(batchValue)} ·{" "}
                          {batchPct.toFixed(2)}%
                        </span>
                        <button
                          type="button"
                          disabled={
                            Boolean(schemaNotice) ||
                            pendingButtonKey === `save-batch-${batch.key}`
                          }
                          onClick={(e) => {
                            const form = e.currentTarget.form;
                            if (form && !form.reportValidity()) return;
                            void submitBatchRequest({
                              buttonKey: `save-batch-${batch.key}`,
                            });
                          }}
                          className="min-h-[38px] rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                        >
                          {pendingButtonKey === `save-batch-${batch.key}`
                            ? tLabel(language, "Saving...", "சேமிக்கிறது...")
                            : tLabel(
                                language,
                                COPRA_BILINGUAL.saveLabel.en,
                                COPRA_BILINGUAL.saveLabel.ta
                              )}
                        </button>
                        <button
                          type="button"
                          disabled={
                            Boolean(schemaNotice) ||
                            pendingButtonKey === `done-batch-${batch.key}`
                          }
                          onClick={(e) => {
                            const form = e.currentTarget.form;
                            if (form && !form.reportValidity()) return;
                            void submitBatchRequest({
                              markBatchIndex: index,
                              buttonKey: `done-batch-${batch.key}`,
                            });
                          }}
                          className="min-h-[38px] rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-60"
                        >
                          {pendingButtonKey === `done-batch-${batch.key}`
                            ? tLabel(language, "Saving...", "சேமிக்கிறது...")
                            : tLabel(language, "Done", "முடிந்தது")}
                        </button>
                        {copraBatches.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveCopraBatch(batch.key)}
                            className="min-h-[38px] rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label
                          htmlFor={`batch_date_${batch.key}`}
                          className="block text-xs font-bold text-stone-900"
                        >
                          Batch Date
                        </label>
                        <input
                          id={`batch_date_${batch.key}`}
                          type="date"
                          required
                          value={batch.batchDate}
                          onChange={(e) =>
                            handleUpdateCopraBatch(
                              batch.key,
                              "batchDate",
                              e.target.value
                            )
                          }
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-400 px-3 py-2 text-sm text-stone-950"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`batch_weight_${batch.key}`}
                          className="block text-xs font-bold text-stone-900"
                        >
                          Copra Weight (kg)
                        </label>
                        <input
                          id={`batch_weight_${batch.key}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          required
                          value={batch.copraWeightKg}
                          onChange={(e) =>
                            handleUpdateCopraBatch(
                              batch.key,
                              "copraWeightKg",
                              e.target.value
                            )
                          }
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-400 px-3 py-2 text-sm text-stone-950"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`batch_price_${batch.key}`}
                          className="block text-xs font-bold text-stone-900"
                        >
                          Copra Market Price (₹ / kg)
                        </label>
                        <input
                          id={`batch_price_${batch.key}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          required
                          value={batch.copraMarketPrice}
                          onChange={(e) =>
                            handleUpdateCopraBatch(
                              batch.key,
                              "copraMarketPrice",
                              e.target.value
                            )
                          }
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-400 px-3 py-2 text-sm text-stone-950"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`batch_notes_${batch.key}`}
                          className="block text-xs font-bold text-stone-900"
                        >
                          Batch Note (Optional)
                        </label>
                        <input
                          id={`batch_notes_${batch.key}`}
                          type="text"
                          value={batch.notes}
                          onChange={(e) =>
                            handleUpdateCopraBatch(
                              batch.key,
                              "notes",
                              e.target.value
                            )
                          }
                          placeholder="e.g. 1st drying"
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-400 px-3 py-2 text-sm text-stone-950"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-950">
              <span>Total Copra Weight: {calc.totalCopraWeightKg} kg</span>
              <span>Total Copra %: {calc.copraPercentage.toFixed(2)}%</span>
              <span>Total Copra Value: {formatInr(calc.copraValue)}</span>
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="copra_notes"
              className="block text-xs font-bold uppercase tracking-wide text-stone-900"
            >
              Batch Notes (Optional)
            </label>
            <input
              id="copra_notes"
              name="notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Drying batch notes, grade details, or buyer remarks"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
            />
          </div>
        </section>

        {/* Final Profit & Loss Summary (Single Unified Summary & Action Bar) */}
        <section className="rounded-2xl border-2 border-stone-900 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-stone-950">
            {isIceCreamMode
              ? tLabel(
                  language,
                  "Settlement & Profit / Loss Summary",
                  "தீர்வு & லாபம் / நஷ்ட சுருக்கம்"
                )
              : "4. Batch Profit & Loss Summary"}
          </h2>

          {isIceCreamMode ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {/* Dedicated Father Calculation & Settlement Card */}
              <div className="rounded-xl border-2 border-emerald-700 bg-stone-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-950">
                  {tLabel(
                    language,
                    "Father Settlement Summary & Calculation",
                    "தந்தையார் தீர்வு & முழு கணக்கு"
                  )}
                </p>

                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <dt>
                      {tLabel(
                        language,
                        `Coconut Value (${coconutWeightKg || 0} kg × ${formatInr(Number(coconutMarketPrice || 0))}/kg)`,
                        `தேங்காய் மதிப்பு (${coconutWeightKg || 0} kg × ${formatInr(Number(coconutMarketPrice || 0))})`
                      )}
                    </dt>
                    <dd className="font-semibold text-stone-900">
                      {formatInr(calc.coconutValue)}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <dt>
                      {tLabel(
                        language,
                        `Labor & Transport (Odai aal on ${calc.odaiAalCoconuts.toLocaleString("en-IN")} remaining)`,
                        `கூலி & போக்குவரத்து (ஓடை ஆள்: ${calc.odaiAalCoconuts.toLocaleString("en-IN")} மீதம்)`
                      )}
                    </dt>
                    <dd className="font-semibold text-stone-900">
                      {formatInr(calc.totalLaborAndTransport)}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <dt>
                      {tLabel(
                        language,
                        "Other Expenses (Actual Amount)",
                        "பிற செலவுகள் (உண்மையான தொகை)"
                      )}
                    </dt>
                    <dd className="font-semibold text-stone-900">
                      {formatInr(calc.otherExpenses)}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                    <dt className="font-semibold text-stone-800">
                      {tLabel(
                        language,
                        "Father's Total Spend (Coconut + Labor + Other)",
                        "தந்தையார் மொத்த செலவு"
                      )}
                    </dt>
                    <dd className="font-bold text-stone-950">
                      {formatInr(icCalc.fatherTotalSpend)}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <dt className="font-semibold text-stone-800">
                      {tLabel(
                        language,
                        "Amount to Return to Father",
                        "தந்தையாருக்கு திருப்பித் தரும் தொகை"
                      )}
                    </dt>
                    <dd className="text-base font-bold text-stone-950">
                      {formatInr(icCalc.amountToReturnToFather)}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-stone-200 bg-white p-2.5 text-xs text-stone-700">
                    <p className="font-semibold text-stone-900">
                      {tLabel(
                        language,
                        "Return Formula: copra_difference + tally_normal_shell − deductions",
                        "திருப்பும் சூத்திரம்: கொப்பரை வித்தியாசம் + சாதாரண ஓடு மதிப்பு − கழிவு"
                      )}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-stone-700">
                      ({icCalc.referenceCopraRate} −{" "}
                      {icCalc.settlementCopraRate}) ×{" "}
                      {icCalc.fatherCopraWeightKg} [
                      {formatInr(icCalc.copraDifferenceValue)}] + (
                      {icCalc.fatherNormalShellWeightKg} ×{" "}
                      {icCalc.fatherNormalShellRate}) [
                      {formatInr(icCalc.fatherNormalShellValue)}] −{" "}
                      {formatInr(icCalc.fatherDeductions)} ={" "}
                      <strong>
                        {formatInr(icCalc.amountToReturnToFather)}
                      </strong>
                    </p>
                  </div>

                  <div className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 text-xs text-stone-800">
                    <p className="font-bold text-emerald-950">
                      {tLabel(
                        language,
                        "Father's Total Return Reconciliation",
                        "தந்தையார் மொத்த வருமான இணைப்பு"
                      )}
                    </p>
                    <div className="flex justify-between">
                      <span>
                        Copra Output Batches ({calc.totalCopraWeightKg} kg ·{" "}
                        {calc.copraPercentage.toFixed(2)}%)
                      </span>
                      <span className="font-semibold">
                        {formatInr(calc.copraValue)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        Husk Value ({huskCount || 0} ×{" "}
                        {formatInr(Number(huskMarketPrice || 0))})
                      </span>
                      <span className="font-semibold">
                        {formatInr(calc.huskValue)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        Remaining Normal Shell ({shellWeightKg || 0} kg ×{" "}
                        {formatInr(Number(shellMarketPrice || 0))})
                      </span>
                      <span className="font-semibold">
                        {formatInr(calc.shellValue)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Returned from Ice Cream Split</span>
                      <span className="font-semibold">
                        {formatInr(icCalc.amountToReturnToFather)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-emerald-200 pt-1 font-bold text-stone-950">
                      <span>
                        {tLabel(
                          language,
                          "Father's Total Return",
                          "தந்தையார் மொத்த வருமானம்"
                        )}
                      </span>
                      <span>{formatInr(icCalc.fatherTotalReturn)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-stone-300 pt-2">
                    <div>
                      <dt className="font-bold text-stone-950">
                        {tLabel(
                          language,
                          "Father's Profit / Loss",
                          "தந்தையார் லாபம் / நஷ்டம்"
                        )}
                      </dt>
                      <p className="text-[11px] text-stone-600">
                        {formatInr(icCalc.fatherTotalReturn)} −{" "}
                        {formatInr(icCalc.fatherTotalSpend)}
                      </p>
                    </div>
                    <dd
                      className={
                        isFatherProfit
                          ? "text-lg font-bold text-emerald-800"
                          : "text-lg font-bold text-red-700"
                      }
                    >
                      {formatInr(icCalc.fatherProfitLoss)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Your Ice Cream Shell Summary Card */}
              <div className="rounded-xl border-2 border-amber-500 bg-amber-50/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-950">
                  {tLabel(
                    language,
                    "Your Ice Cream Shell Summary",
                    "உங்கள் ஐஸ்கிரீம் ஓடு சுருக்கம்"
                  )}
                </p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <dt>
                      {tLabel(
                        language,
                        "Returned to Father (Copra Diff + Tally Normal Shell − Deductions)",
                        "தந்தையாருக்கு திருப்பியது"
                      )}
                    </dt>
                    <dd className="font-semibold text-stone-900">
                      {formatInr(icCalc.amountToReturnToFather)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <dt>
                      {tLabel(
                        language,
                        `Ice Cream Cutting Labor (${icCalc.iceCreamCoconutCount.toLocaleString("en-IN")} × ${formatInr(icCalc.iceCreamCuttingRate)})`,
                        `ஐஸ்கிரீம் வெட்டும் கூலி (${icCalc.iceCreamCoconutCount.toLocaleString("en-IN")} × ${formatInr(icCalc.iceCreamCuttingRate)})`
                      )}
                    </dt>
                    <dd className="font-semibold text-stone-900">
                      {formatInr(icCalc.iceCreamCuttingCost)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <dt>
                      {tLabel(
                        language,
                        "Your Other / Extra Expenses (Actual Amount)",
                        "உங்கள் பிற / கூடுதல் செலவுகள்"
                      )}
                    </dt>
                    <dd className="font-semibold text-stone-900">
                      {formatInr(icCalc.iceCreamExtraExpense)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                    <dt className="font-semibold text-stone-800">
                      {tLabel(
                        language,
                        "Your Total Spend (To Father + Extra)",
                        "உங்கள் மொத்த செலவு (தந்தையாருக்கு + கூடுதல்)"
                      )}
                    </dt>
                    <dd className="font-bold text-stone-950">
                      {formatInr(icCalc.yourSpend)}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <dt className="font-semibold text-stone-800">
                      {tLabel(
                        language,
                        "Your Return (Ice Cream Shells by Piece)",
                        "உங்கள் வருமானம் (ஐஸ்கிரீம் ஓடு விற்பனை)"
                      )}
                    </dt>
                    <dd className="font-bold text-stone-950">
                      {formatInr(icCalc.yourReturn)}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-white p-2.5 text-xs text-stone-700">
                    <p className="font-semibold text-stone-900">
                      {tLabel(
                        language,
                        "Shell Revenue Formula: selected_shell_count × shell_price_per_shell",
                        "ஓடு வருமானம் சூத்திரம்: ஓடு எண்ணிக்கை × ஓடு விலை"
                      )}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-stone-700">
                      {icCalc.selectedShellCount.toLocaleString("en-IN")} ×{" "}
                      {formatInr(icCalc.shellPricePerShell)} ={" "}
                      <strong>{formatInr(icCalc.iceCreamShellValue)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-amber-300 pt-2">
                    <div>
                      <dt className="font-bold text-stone-950">
                        {tLabel(
                          language,
                          "Your Profit / Loss",
                          "உங்கள் லாபம் / நஷ்டம்"
                        )}
                      </dt>
                      <p className="text-[11px] text-stone-700">
                        {formatInr(icCalc.yourReturn)} −{" "}
                        {formatInr(icCalc.yourSpend)}
                      </p>
                    </div>
                    <dd
                      className={
                        isYourProfit
                          ? "text-lg font-bold text-emerald-800"
                          : "text-lg font-bold text-red-700"
                      }
                    >
                      {formatInr(icCalc.yourProfitLoss)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : (
            <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
                <dt className="text-xs font-bold uppercase text-stone-600">
                  Total Spend
                </dt>
                <dd className="mt-1 text-xl font-bold text-stone-950">
                  {formatInr(calc.totalSpend)}
                </dd>
                <p className="mt-1 text-xs text-stone-600">
                  Coconuts {formatInr(calc.coconutValue)} + Labor/Transport{" "}
                  {formatInr(calc.totalLaborAndTransport)} + Other{" "}
                  {formatInr(calc.otherExpenses)}
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
                <dt className="text-xs font-bold uppercase text-stone-600">
                  Total Return
                </dt>
                <dd className="mt-1 text-xl font-bold text-stone-950">
                  {formatInr(calc.totalReturn)}
                </dd>
                <p className="mt-1 text-xs text-stone-600">
                  Copra {formatInr(calc.copraValue)} + Husk{" "}
                  {formatInr(calc.huskValue)} + Shell{" "}
                  {formatInr(calc.shellValue)}
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
                <dt className="text-xs font-bold uppercase text-stone-600">
                  Copra %
                </dt>
                <dd className="mt-1 text-xl font-bold text-emerald-900">
                  {calc.copraPercentage.toFixed(2)}%
                </dd>
                <p className="mt-1 text-xs text-stone-600">
                  ({calc.totalCopraWeightKg} kg / {coconutWeightKg || 0} kg) ×
                  100
                </p>
              </div>

              <div
                className={
                  isProfit
                    ? "rounded-xl border-2 border-emerald-700 bg-emerald-50 p-4"
                    : "rounded-xl border-2 border-red-600 bg-red-50 p-4"
                }
              >
                <dt
                  className={
                    isProfit
                      ? "text-xs font-bold uppercase text-emerald-900"
                      : "text-xs font-bold uppercase text-red-900"
                  }
                >
                  {isProfit ? "Net Profit" : "Net Loss"}
                </dt>
                <dd
                  className={
                    isProfit
                      ? "mt-1 text-xl font-bold text-emerald-950"
                      : "mt-1 text-xl font-bold text-red-900"
                  }
                >
                  {formatInr(calc.netProfitLoss)}
                </dd>
                <p className="mt-1 text-xs text-stone-700">
                  Total Return − Total Spend
                </p>
              </div>
            </dl>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={Boolean(schemaNotice) || pendingButtonKey === "save-lot"}
              className="min-h-[48px] rounded-xl bg-emerald-800 px-6 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
            >
              {pendingButtonKey === "save-lot"
                ? tLabel(language, "Saving...", "சேமிக்கிறது...")
                : tLabel(
                    language,
                    COPRA_BILINGUAL.saveLabel.en,
                    COPRA_BILINGUAL.saveLabel.ta
                  )}
            </button>

            <button
              type="button"
              disabled={Boolean(schemaNotice) || pendingButtonKey === "done-lot"}
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (form && !form.reportValidity()) return;
                void submitBatchRequest({
                  completeLot: true,
                  buttonKey: "done-lot",
                });
              }}
              className="min-h-[48px] rounded-xl bg-stone-900 px-6 py-3 text-sm font-bold text-white transition hover:bg-stone-800 disabled:opacity-60"
            >
              {pendingButtonKey === "done-lot"
                ? tLabel(language, "Completing...", "முடிக்கிறது...")
                : tLabel(
                    language,
                    COPRA_BILINGUAL.doneMoveHistory.en,
                    COPRA_BILINGUAL.doneMoveHistory.ta
                  )}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
