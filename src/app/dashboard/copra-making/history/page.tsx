import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import {
  getIceCreamCuttingRate,
  getUserPreferredLanguage,
} from "@/lib/copra/queries";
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

  let schemaNotice: string | null = null;

  const [language, cuttingRate, lotsResult, batchesResult, outputsResult] =
    await Promise.all([
      getUserPreferredLanguage(profile.id),
      getIceCreamCuttingRate(),
      supabase
        .from("incoming_lots")
        .select("*"),
      supabase
        .from("copra_making_batches")
        .select("*")
        .order("completed_at", { ascending: false, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .order("id", { ascending: false }),
      supabase
        .from("copra_output_batches")
        .select("*")
        .eq("is_done", true)
        .order("completed_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false }),
    ]);

  if (lotsResult.error) {
    schemaNotice =
      "Unable to load incoming lots for History. Ensure db/schema.sql has been applied.";
  }

  if (batchesResult.error) {
    schemaNotice =
      schemaNotice ??
      "Table copra_making_batches needs the latest db/schema.sql (is_completed / completed_at).";
  }

  if (outputsResult.error) {
    schemaNotice =
      schemaNotice ??
      "Table copra_output_batches needs the latest db/schema.sql (is_done / completed_at).";
  }

  const groups = buildGroupedHistoryLots({
    lots: (lotsResult.data ?? []) as Array<
      Pick<
        IncomingLot,
        "id" | "delivery_date" | "supplier_name" | "supplier_name_ta" | "coconut_count"
      >
    >,
    batches: (batchesResult.data ?? []) as CopraMakingBatch[],
    doneOutputs: (outputsResult.data ?? []) as CopraOutputBatch[],
    defaultCuttingRate: cuttingRate,
  });

  return (
    <CopraHistoryView
      groups={groups}
      schemaNotice={schemaNotice}
      language={language}
    />
  );
}
