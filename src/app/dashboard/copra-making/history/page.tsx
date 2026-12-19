import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { getUserPreferredLanguage } from "@/lib/copra/queries";
import { buildGroupedHistoryLots } from "@/lib/copra/history";
import { CopraHistoryView } from "@/components/dashboard/CopraHistoryView";
import type {
  CopraMakingBatch,
  CopraOutputBatch,
  IncomingLot,
} from "@/types/database";

export default async function CopraMakingHistoryPage() {
  const profile = await requireDashboardRole(["admin", "management"]);
  const supabase = await createClient();
  const language = await getUserPreferredLanguage(profile.id);

  let schemaNotice: string | null = null;

  const { data: lotsData, error: lotsError } = await supabase
    .from("incoming_lots")
    .select("id, delivery_date, supplier_name, coconut_count");

  if (lotsError) {
    schemaNotice =
      "Unable to load incoming lots for History. Ensure db/schema.sql has been applied.";
  }

  const { data: batchesData, error: batchesError } = await supabase
    .from("copra_making_batches")
    .select("*")
    .order("completed_at", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false });

  if (batchesError) {
    schemaNotice =
      schemaNotice ??
      "Table copra_making_batches needs the latest db/schema.sql (is_completed / completed_at).";
  }

  const { data: doneOutputsData, error: outputsError } = await supabase
    .from("copra_output_batches")
    .select("*")
    .eq("is_done", true)
    .order("completed_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (outputsError) {
    schemaNotice =
      schemaNotice ??
      "Table copra_output_batches needs the latest db/schema.sql (is_done / completed_at).";
  }

  const groups = buildGroupedHistoryLots({
    lots: (lotsData ?? []) as Array<
      Pick<
        IncomingLot,
        "id" | "delivery_date" | "supplier_name" | "coconut_count"
      >
    >,
    batches: (batchesData ?? []) as CopraMakingBatch[],
    doneOutputs: (doneOutputsData ?? []) as CopraOutputBatch[],
  });

  return (
    <CopraHistoryView
      groups={groups}
      schemaNotice={schemaNotice}
      language={language}
    />
  );
}
