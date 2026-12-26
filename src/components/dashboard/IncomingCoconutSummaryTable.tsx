import { tLabel } from "@/lib/i18n/copra-labels";
import { getLocalizedLotOwner } from "@/lib/i18n/localize";
import type { IncomingLot, PreferredLanguage } from "@/types/database";

export type IncomingCoconutSummaryRow = Pick<
  IncomingLot,
  | "id"
  | "supplier_name"
  | "supplier_name_ta"
  | "coconut_count"
  | "coconut_weight_kg"
  | "delivery_date"
>;

interface IncomingCoconutSummaryTableProps {
  records: IncomingCoconutSummaryRow[];
  highContrastMode?: boolean;
  language?: PreferredLanguage;
}

const numberFormatter = new Intl.NumberFormat("en-IN");

export function IncomingCoconutSummaryTable({
  records,
  highContrastMode = false,
  language = "en",
}: IncomingCoconutSummaryTableProps) {
  const cardClass = highContrastMode
    ? "rounded-2xl border-2 border-stone-900 bg-white p-5 shadow-sm sm:p-6"
    : "rounded-2xl border border-[#E3E8E5] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,20,0.04)] sm:p-6";

  return (
    <section aria-labelledby="coconut-summary-heading" className={cardClass}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="coconut-summary-heading"
            className="text-base font-bold tracking-tight text-stone-950"
          >
            {tLabel(
              language,
              "Incoming Coconut Summary",
              "உள்வரும் தேங்காய் சுருக்கம்"
            )}
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {tLabel(
              language,
              "Focused incoming record overview: Coconut Owner Name, Number of Coconuts, Weight of Coconuts, and Date.",
              "உள்வரும் பதிவு சுருக்கம்: உரிமையாளர் பெயர், தேங்காய் எண்ணிக்கை, எடை மற்றும் தேதி."
            )}
          </p>
        </div>
        <span className="rounded-full bg-[#F1F5F3] px-2.5 py-0.5 text-[11px] font-semibold text-stone-600 tabular-nums">
          {records.length}
        </span>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-[#EAEFED]">
        <table
          aria-label="Incoming Coconut Summary Table"
          className="min-w-full text-left text-sm"
        >
          <thead className="bg-[#F8FAF9] text-[11px] uppercase tracking-wider text-stone-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                {tLabel(
                  language,
                  "Coconut Owner Name",
                  "தேங்காய் உரிமையாளர் பெயர்"
                )}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                {tLabel(
                  language,
                  "Number of Coconuts",
                  "தேங்காய் எண்ணிக்கை"
                )}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                {tLabel(language, "Weight of Coconuts", "தேங்காய் எடை")}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                {tLabel(language, "Date", "தேதி")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2F0]">
            {records.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-8 text-center text-sm text-stone-500"
                >
                  {tLabel(
                    language,
                    "No incoming coconut records yet.",
                    "உள்வரும் தேங்காய் பதிவுகள் இன்னும் இல்லை."
                  )}
                </td>
              </tr>
            ) : (
              records.map((record) => (
                <tr
                  key={record.id}
                  className="transition hover:bg-[#FAFBFB]"
                >
                  <td className="px-4 py-3.5 text-sm font-semibold text-stone-900">
                    {getLocalizedLotOwner(language, record)}
                  </td>
                  <td className="px-4 py-3.5 text-right text-sm font-semibold tabular-nums text-stone-900">
                    {numberFormatter.format(record.coconut_count)}
                  </td>
                  <td className="px-4 py-3.5 text-right text-sm tabular-nums text-stone-700">
                    {record.coconut_weight_kg !== null &&
                    record.coconut_weight_kg !== undefined
                      ? `${numberFormatter.format(record.coconut_weight_kg)} kg`
                      : "—"}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-stone-500">
                    {record.delivery_date}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
