"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DEFAULT_COPRA_RATES,
  reconcileSavedBatchTotals,
} from "@/lib/copra/calculator";
import { COPRA_BILINGUAL, tLabel } from "@/lib/i18n/copra-labels";
import { getLocalizedLotOwner } from "@/lib/i18n/localize";
import type {
  CopraMakingBatch,
  IncomingLot,
  PreferredLanguage,
} from "@/types/database";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatInr(amount: number): string {
  return `₹${inrFormatter.format(amount)}`;
}

interface CopraLotCardsGridProps {
  lots: IncomingLot[];
  batchesByLotId: Record<number, CopraMakingBatch>;
  section: "copra" | "ice-cream";
  language?: PreferredLanguage;
  defaultCuttingRate?: number;
  emptyMessage?: string;
}

export function CopraLotCardsGrid({
  lots,
  batchesByLotId,
  section,
  language = "en",
  defaultCuttingRate = DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate,
  emptyMessage,
}: CopraLotCardsGridProps) {
  const router = useRouter();
  const [togglingLotId, setTogglingLotId] = useState<number | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  async function handleToggleIceCream(lotId: number, nextEnabled: boolean) {
    if (togglingLotId !== null) return;
    setTogglingLotId(lotId);
    setToggleError(null);

    try {
      const response = await fetch("/api/ice-cream-shell/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ lot_id: lotId, enabled: nextEnabled }),
      });

      const body = (await response.json()) as {
        error?: string;
        redirectTo?: string;
      };

      if (!response.ok) {
        setToggleError(
          body.error ?? "Failed to update Ice Cream Shell Produce setting."
        );
        return;
      }

      if (nextEnabled && body.redirectTo) {
        router.push(body.redirectTo);
      }
      router.refresh();
    } catch (err) {
      setToggleError(
        err instanceof Error
          ? `Failed to toggle Ice Cream Shell Produce: ${err.message}`
          : "Failed to toggle Ice Cream Shell Produce."
      );
    } finally {
      setTogglingLotId(null);
    }
  }

  if (lots.length === 0) {
    return (
      <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-sm text-stone-700">
        {emptyMessage ??
          tLabel(
            language,
            "No active incoming lots in this section.",
            "இந்தப் பிரிவில் செயலில் உள்ள தொகுப்புகள் எதுவும் இல்லை."
          )}
      </div>
    );
  }

  return (
    <div className="mt-5 space-y-4">
      {toggleError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {toggleError}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {lots.map((lot) => {
          const saved = batchesByLotId[lot.id];
          const reconciled = saved
            ? reconcileSavedBatchTotals(
                saved,
                lot.coconut_count,
                defaultCuttingRate
              )
            : null;
          const isIceCreamSection = section === "ice-cream";
          const ownerLabel = getLocalizedLotOwner(language, lot);
          const isCurrentlyEnabled = Boolean(
            saved?.ice_cream_shell_enabled ?? isIceCreamSection
          );
          const targetHref = isIceCreamSection
            ? `/dashboard/ice-cream-shell/${lot.id}`
            : `/dashboard/copra-making/${lot.id}`;
          const isBusy = togglingLotId === lot.id;

          return (
            <article
              key={lot.id}
              className={
                isIceCreamSection
                  ? "flex flex-col justify-between rounded-xl border-2 border-amber-400 bg-amber-50/40 p-5 transition hover:border-amber-600"
                  : "flex flex-col justify-between rounded-xl border border-stone-300 bg-stone-50 p-5 transition hover:border-emerald-700 hover:bg-emerald-50/40"
              }
            >
              <Link href={targetHref} prefetch={true} className="group block">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-stone-950">
                    {ownerLabel}
                  </h2>
                  <span className="font-mono text-xs text-stone-600">
                    {lot.delivery_date}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <dt className="text-stone-600">
                      {tLabel(language, "Coconuts", "தேங்காய்கள்")}
                    </dt>
                    <dd className="mt-0.5 font-bold text-stone-950">
                      {lot.coconut_count.toLocaleString("en-IN")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-stone-600">
                      {tLabel(language, "Weight", "எடை")}
                    </dt>
                    <dd className="mt-0.5 font-bold text-stone-950">
                      {lot.coconut_weight_kg !== null
                        ? `${lot.coconut_weight_kg} kg`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-stone-600">
                      {tLabel(language, "Mkt Price", "சந்தை விலை")}
                    </dt>
                    <dd className="mt-0.5 font-bold text-stone-950">
                      {lot.coconut_market_price !== null
                        ? `₹${lot.coconut_market_price}/kg`
                        : "—"}
                    </dd>
                  </div>
                </dl>

                {isIceCreamSection && saved ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-amber-300 bg-white/90 px-3 py-2 text-[11px]">
                    <div>
                      <span className="text-stone-600">
                        {tLabel(language, "Ice Cream Split", "ஐஸ்கிரீம் பிரிவு")}
                        :
                      </span>{" "}
                      <span className="font-bold text-stone-950">
                        {Number(
                          saved.ice_cream_coconut_count ?? 0
                        ).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-600">
                        {tLabel(language, "Remaining Copra", "மீதமுள்ள கொப்பரை")}
                        :
                      </span>{" "}
                      <span className="font-bold text-stone-950">
                        {Number(
                          saved.remaining_copra_coconuts ?? 0
                        ).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-600">
                        {tLabel(language, "Shells", "ஓடுகள்")}:
                      </span>{" "}
                      <span className="font-bold text-stone-950">
                        {Number(
                          saved.selected_shell_count ?? 0
                        ).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-600">
                        {tLabel(language, "To Father", "தந்தையாருக்கு")}:
                      </span>{" "}
                      <span className="font-bold text-stone-950">
                        {formatInr(Number(saved.amount_to_return_to_father ?? 0))}
                      </span>
                    </div>
                  </div>
                ) : null}

                <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-3 text-xs font-bold">
                  <span
                    className={
                      isIceCreamSection
                        ? "text-amber-900 group-hover:underline"
                        : "text-emerald-800 group-hover:underline"
                    }
                  >
                    {isIceCreamSection
                      ? tLabel(
                          language,
                          "Open Ice Cream Shell →",
                          "ஐஸ்கிரீம் ஓடு பக்கத்தை திறக்க →"
                        )
                      : tLabel(
                          language,
                          COPRA_BILINGUAL.openCalculator.en,
                          COPRA_BILINGUAL.openCalculator.ta
                        )}
                  </span>
                  {saved && reconciled ? (
                    isIceCreamSection ? (
                      <span
                        className={
                          reconciled.yourProfitLoss >= 0
                            ? "text-emerald-800"
                            : "text-red-700"
                        }
                      >
                        {tLabel(language, "Your Net", "உங்கள் நிகரம்")}:{" "}
                        {formatInr(reconciled.yourProfitLoss)}
                      </span>
                    ) : (
                      <span
                        className={
                          reconciled.netProfitLoss >= 0
                            ? "text-emerald-800"
                            : "text-red-700"
                        }
                      >
                        {tLabel(language, "Saved", "சேமிக்கப்பட்டது")}:{" "}
                        {formatInr(reconciled.netProfitLoss)}
                      </span>
                    )
                  ) : (
                    <span className="text-stone-500">
                      {tLabel(language, "Not saved yet", "சேமிக்கப்படவில்லை")}
                    </span>
                  )}
                </div>
              </Link>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-stone-200 pt-3">
                <span className="text-xs font-semibold text-stone-800">
                  {tLabel(
                    language,
                    COPRA_BILINGUAL.iceCreamToggleLabel.en,
                    COPRA_BILINGUAL.iceCreamToggleLabel.ta
                  )}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isCurrentlyEnabled}
                  aria-label={`${tLabel(
                    language,
                    COPRA_BILINGUAL.iceCreamToggleLabel.en,
                    COPRA_BILINGUAL.iceCreamToggleLabel.ta
                  )} — ${ownerLabel}`}
                  disabled={isBusy}
                  onClick={() =>
                    void handleToggleIceCream(lot.id, !isCurrentlyEnabled)
                  }
                  className={
                    isCurrentlyEnabled
                      ? "inline-flex min-h-[38px] items-center gap-2 rounded-full bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-amber-800 disabled:opacity-50"
                      : "inline-flex min-h-[38px] items-center gap-2 rounded-full border border-stone-400 bg-white px-3.5 py-1.5 text-xs font-bold text-stone-900 transition hover:border-amber-700 hover:bg-amber-50 disabled:opacity-50"
                  }
                >
                  <span
                    className={
                      isCurrentlyEnabled
                        ? "h-2.5 w-2.5 rounded-full bg-white"
                        : "h-2.5 w-2.5 rounded-full bg-stone-400"
                    }
                  />
                  {isBusy
                    ? tLabel(language, "Updating...", "மாற்றப்படுகிறது...")
                    : isCurrentlyEnabled
                      ? tLabel(language, "ON · Move Back", "இயக்கத்தில் · திரும்பு")
                      : tLabel(language, "OFF · Move & Open", "இயக்கு · திறக்க")}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
