"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CopraHistoryLotGroup } from "@/lib/copra/history";
import { tLabel } from "@/lib/i18n/copra-labels";
import { getLocalizedName } from "@/lib/i18n/localize";
import type { PreferredLanguage } from "@/types/database";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatInr(value: number): string {
  return `₹${inrFormatter.format(value)}`;
}

function formatCompletedTimestamp(iso: string): string {
  if (!iso) return "—";
  return iso.slice(0, 16).replace("T", " ");
}

export function CopraHistoryView({
  groups,
  schemaNotice,
  language = "en",
}: {
  groups: CopraHistoryLotGroup[];
  schemaNotice?: string | null;
  language?: PreferredLanguage;
}) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return groups;
    return groups.filter(
      (group) =>
        group.ownerName.toLowerCase().includes(query) ||
        (group.ownerNameTa ?? "").toLowerCase().includes(query)
    );
  }, [groups, searchQuery]);

  const totalCompletedBatchCount = useMemo(
    () =>
      filteredGroups.reduce(
        (sum, g) => sum + (g.batches.length > 0 ? g.batches.length : 1),
        0
      ),
    [filteredGroups]
  );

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

      <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-950">
              {tLabel(
                language,
                "Copra Making History",
                "கொப்பரை தயாரிப்பு வரலாறு"
              )}
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              {tLabel(
                language,
                "Completed Copra batches grouped by lot (with lot-level summaries shown once per lot), ordered newest-first.",
                "முடிந்த கொப்பரை தொகுதிகள் தொகுப்பு வாரியாக (மீண்டும் வராமல் ஒரே முறை) புதியது முதலில் வரிசையில் காட்டப்படுகின்றன."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/ice-cream-shell"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-500 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100"
            >
              {tLabel(
                language,
                "← Ice Cream Shell Making",
                "← ஐஸ்கிரீம் ஓடு தயாரிப்பு"
              )}
            </Link>
            <Link
              href="/dashboard/copra-making"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
            >
              {tLabel(
                language,
                "← Active Copra Making",
                "← கொப்பரை தயாரிப்பு"
              )}
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div className="w-full max-w-md">
            <label
              htmlFor="history_owner_search"
              className="block text-xs font-bold uppercase tracking-wide text-stone-900"
            >
              {tLabel(
                language,
                "Search by Owner Name",
                "உரிமையாளர் பெயரால் தேடவும்"
              )}
            </label>
            <input
              id="history_owner_search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tLabel(
                language,
                "Type coconut owner name...",
                "தேங்காய் உரிமையாளர் பெயரை உள்ளிடவும்..."
              )}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
            />
          </div>

          <span className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-800">
            {filteredGroups.length}{" "}
            {filteredGroups.length === 1 ? "lot" : "lots"} ·{" "}
            {totalCompletedBatchCount} completed{" "}
            {totalCompletedBatchCount === 1 ? "entry" : "entries"}
          </span>
        </div>

        {filteredGroups.length === 0 ? (
          <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-sm text-stone-600">
            {groups.length === 0
              ? "No completed Copra batches or lots in History yet."
              : `No completed records match "${searchQuery}".`}
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto rounded-xl border border-stone-300">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-stone-100 text-xs uppercase tracking-wide text-stone-700">
                <tr>
                  <th scope="col" className="px-4 py-3 font-bold">
                    {tLabel(language, "Owner & Lot", "உரிமையாளர் & தொகுப்பு")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-bold">
                    {tLabel(
                      language,
                      "Completed Copra Batches",
                      "முடிந்த கொப்பரை தொகுதிகள்"
                    )}
                  </th>
                  <th scope="col" className="px-4 py-3 font-bold">
                    {tLabel(
                      language,
                      "Lot Shell & Copra %",
                      "ஓடு & கொப்பரை %"
                    )}
                  </th>
                  <th scope="col" className="px-4 py-3 font-bold">
                    {tLabel(
                      language,
                      "Lot Settlement / Net",
                      "தொகுப்பு தீர்வு / நிகரம்"
                    )}
                  </th>
                  <th scope="col" className="px-4 py-3 font-bold">
                    {tLabel(language, "Status & Time", "நிலை & நேரம்")}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">
                    {tLabel(language, "Details", "விவரம்")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredGroups.map((group) => {
                  const isProfit = group.netProfitLoss >= 0;
                  return (
                    <tr
                      key={group.key}
                      className="border-t border-stone-200 align-top"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-stone-950">
                            {getLocalizedName(
                              language,
                              group.ownerName,
                              group.ownerNameTa
                            )}
                          </p>
                          {group.isIceCreamShell ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-950">
                              {tLabel(
                                language,
                                "Ice Cream Shell",
                                "ஐஸ்கிரீம் ஓடு"
                              )}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 font-mono text-xs text-stone-600">
                          Lot: {group.lotDate} ·{" "}
                          {group.coconutCount.toLocaleString("en-IN")} coconuts
                        </p>
                        {group.isIceCreamShell ? (
                          <p className="mt-0.5 text-[11px] text-stone-600">
                            Ice Cream:{" "}
                            {group.iceCreamCoconutCount.toLocaleString("en-IN")}{" "}
                            | Normal:{" "}
                            {group.remainingCopraCoconuts.toLocaleString(
                              "en-IN"
                            )}
                          </p>
                        ) : null}
                        {group.note ? (
                          <p className="mt-1 text-xs text-stone-700">
                            {group.note}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-stone-900">
                        {group.batches.length > 0 ? (
                          <div className="space-y-2">
                            <ul className="space-y-1.5">
                              {group.batches.map((b, idx) => (
                                <li
                                  key={b.id}
                                  className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-bold text-stone-950">
                                      #{group.batches.length - idx} ·{" "}
                                      {b.copraWeightKg} kg @{" "}
                                      {formatInr(b.copraMarketPrice)}/kg
                                    </span>
                                    <span className="font-semibold text-emerald-900">
                                      {formatInr(b.copraValue)}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-stone-600">
                                    <span>Batch: {b.batchDate}</span>
                                    <span>
                                      {formatCompletedTimestamp(b.completedAt)}
                                    </span>
                                  </div>
                                  {b.note ? (
                                    <p className="mt-0.5 text-[11px] text-stone-700">
                                      {b.note}
                                    </p>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                            <div className="font-bold text-emerald-950">
                              Total Copra: {group.totalCopraWeightKg} kg (
                              {formatInr(group.totalCopraValue)})
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="font-bold">
                              {group.totalCopraWeightKg} kg
                            </div>
                            <div className="font-semibold text-emerald-900">
                              Value: {formatInr(group.totalCopraValue)}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-stone-900">
                        <div>
                          Shell: {group.shellWeightKg} kg (
                          {formatInr(group.shellValue)})
                        </div>
                        <div className="mt-0.5 font-semibold text-stone-800">
                          Lot Copra %: {group.copraPercentage.toFixed(2)}%
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        {group.isIceCreamShell ? (
                          <div className="space-y-1">
                            <div className="font-semibold text-amber-950">
                              Ice Cream Shells:{" "}
                              {group.selectedShellCount.toLocaleString("en-IN")}{" "}
                              ({formatInr(group.iceCreamShellValue)})
                            </div>
                            <div className="text-stone-700">
                              Cutting Labor ({group.iceCreamCoconutCount.toLocaleString("en-IN")} ×{" "}
                              {formatInr(group.iceCreamCuttingRate)}):{" "}
                              {formatInr(group.iceCreamCuttingCost)}
                            </div>
                            <div className="text-stone-700">
                              To Father:{" "}
                              {formatInr(group.amountToReturnToFather)}
                            </div>
                            <div
                              className={
                                group.fatherProfitLoss >= 0
                                  ? "font-semibold text-emerald-800"
                                  : "font-semibold text-red-700"
                              }
                            >
                              Father Net: {formatInr(group.fatherProfitLoss)}
                            </div>
                            <div
                              className={
                                group.yourProfitLoss >= 0
                                  ? "font-bold text-emerald-900"
                                  : "font-bold text-red-700"
                              }
                            >
                              Your Net: {formatInr(group.yourProfitLoss)}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="text-stone-700">
                              Spend: {formatInr(group.totalSpend)}
                            </div>
                            <div className="text-stone-700">
                              Return: {formatInr(group.totalReturn)}
                            </div>
                            <div
                              className={
                                isProfit
                                  ? "font-bold text-emerald-800"
                                  : "font-bold text-red-700"
                              }
                            >
                              {isProfit ? "Profit: " : "Loss: "}
                              {formatInr(group.netProfitLoss)}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <span
                          className={
                            group.lotCompleted
                              ? "inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-900"
                              : "inline-flex rounded-full bg-stone-200 px-2.5 py-0.5 font-bold text-stone-800"
                          }
                        >
                          {group.lotCompleted
                            ? tLabel(language, "Lot Done", "முடிந்தது")
                            : `${group.batches.length} ${tLabel(language, group.batches.length === 1 ? "Batch Done" : "Batches Done", "தொகுதி முடிந்தது")}`}
                        </span>
                        <div className="mt-1 font-mono text-[11px] text-stone-600">
                          {formatCompletedTimestamp(group.latestCompletedAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={
                            group.isIceCreamShell
                              ? `/dashboard/ice-cream-shell/${group.lotId}`
                              : `/dashboard/copra-making/${group.lotId}`
                          }
                          className="inline-flex min-h-[38px] items-center rounded-lg border border-stone-400 bg-white px-3 py-1.5 text-xs font-bold text-stone-900 hover:bg-stone-100"
                        >
                          {tLabel(language, "View", "பார்வை")}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
