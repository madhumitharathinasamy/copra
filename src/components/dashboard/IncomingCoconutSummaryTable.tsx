import type { IncomingLot } from "@/types/database";

export type IncomingCoconutSummaryRow = Pick<
  IncomingLot,
  "id" | "supplier_name" | "coconut_count" | "coconut_weight_kg" | "delivery_date"
>;

interface IncomingCoconutSummaryTableProps {
  records: IncomingCoconutSummaryRow[];
  highContrastMode?: boolean;
}

const numberFormatter = new Intl.NumberFormat("en-IN");

export function IncomingCoconutSummaryTable({
  records,
  highContrastMode = false,
}: IncomingCoconutSummaryTableProps) {
  const cardClass = highContrastMode
    ? "rounded-2xl border-2 border-stone-900 bg-white p-5 shadow-sm sm:p-6"
    : "rounded-2xl border border-stone-300 bg-white p-5 shadow-sm sm:p-6";

  return (
    <section aria-labelledby="coconut-summary-heading" className={cardClass}>
      <div>
        <h2
          id="coconut-summary-heading"
          className="text-lg font-bold tracking-tight text-stone-950"
        >
          Incoming Coconut Summary
        </h2>
        <p className="mt-1 text-xs text-stone-700">
          Focused incoming record overview: Coconut Owner Name, Number of
          Coconuts, Weight of Coconuts, and Date.
        </p>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-stone-300">
        <table
          aria-label="Incoming Coconut Summary Table"
          className="min-w-full text-left text-sm"
        >
          <thead className="bg-stone-100 text-xs uppercase tracking-wide text-stone-700">
            <tr>
              <th scope="col" className="px-4 py-3 font-bold">
                Coconut Owner Name
              </th>
              <th scope="col" className="px-4 py-3 font-bold">
                Number of Coconuts
              </th>
              <th scope="col" className="px-4 py-3 font-bold">
                Weight of Coconuts
              </th>
              <th scope="col" className="px-4 py-3 font-bold">
                Date
              </th>
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-6 text-center text-sm text-stone-600"
                >
                  No incoming coconut records yet.
                </td>
              </tr>
            ) : (
              records.map((record) => (
                <tr key={record.id} className="border-t border-stone-200">
                  <td className="px-4 py-3 text-sm font-medium text-stone-950">
                    {record.supplier_name}
                  </td>
                  <td className="px-4 py-3 text-sm text-stone-900">
                    {numberFormatter.format(record.coconut_count)}
                  </td>
                  <td className="px-4 py-3 text-sm text-stone-900">
                    {record.coconut_weight_kg !== null &&
                    record.coconut_weight_kg !== undefined
                      ? `${numberFormatter.format(record.coconut_weight_kg)} kg`
                      : "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-800">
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
