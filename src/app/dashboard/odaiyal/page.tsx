import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { getUserPreferredLanguage } from "@/lib/copra/queries";
import { OdaiyalWorkspace } from "@/components/dashboard/OdaiyalWorkspace";
import type {
  IncomingLot,
  VettalEntry,
  VettalWorker,
} from "@/types/database";

export type OdaiyalLotView = Pick<
  IncomingLot,
  | "id"
  | "delivery_date"
  | "supplier_name"
  | "supplier_name_ta"
  | "coconut_count"
  | "coconut_weight_kg"
>;

export default async function OdaiyalPage() {
  const profile = await requireDashboardRole([
    "admin",
    "management",
    "staff",
    "worker",
  ]);
  const supabase = await createClient();
  const isWorker = profile.role === "worker";

  let lots: OdaiyalLotView[] = [];
  let workers: VettalWorker[] = [];
  let entries: VettalEntry[] = [];
  let schemaNotice: string | null = null;

  // Never query prices, labor rates, or profit/loss fields on this page.
  const [language, lotsResult, workersResult, entriesResult] =
    await Promise.all([
      getUserPreferredLanguage(profile.id),
      supabase
        .from("incoming_lots")
        .select(
          isWorker
            ? "id, delivery_date, supplier_name, supplier_name_ta, coconut_count"
            : "id, delivery_date, supplier_name, supplier_name_ta, coconut_count, coconut_weight_kg"
        )
        .order("delivery_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("vettal_workers")
        .select("*")
        .order("name_en", { ascending: true }),
      supabase
        .from("vettal_entries")
        .select("*")
        .order("work_date", { ascending: false })
        .order("id", { ascending: false }),
    ]);

  if (lotsResult.error) {
    // Graceful fallback if supplier_name_ta has not been added yet
    const fallbackLots = await supabase
      .from("incoming_lots")
      .select(
        isWorker
          ? "id, delivery_date, supplier_name, coconut_count"
          : "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg"
      )
      .order("delivery_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (!fallbackLots.error && fallbackLots.data) {
      lots = (fallbackLots.data as unknown as Array<Partial<OdaiyalLotView>>).map(
        (row) => ({
          id: Number(row.id),
          delivery_date: String(row.delivery_date ?? ""),
          supplier_name: String(row.supplier_name ?? ""),
          supplier_name_ta: row.supplier_name_ta ?? null,
          coconut_count: Number(row.coconut_count ?? 0),
          coconut_weight_kg: isWorker ? null : (row.coconut_weight_kg ?? null),
        })
      );
    } else {
      schemaNotice =
        "Unable to load incoming batches. Run the updated db/schema.sql in Supabase SQL Editor.";
    }
  } else if (lotsResult.data) {
    lots = (lotsResult.data as unknown as Array<Partial<OdaiyalLotView>>).map(
      (row) => ({
        id: Number(row.id),
        delivery_date: String(row.delivery_date ?? ""),
        supplier_name: String(row.supplier_name ?? ""),
        supplier_name_ta: row.supplier_name_ta ?? null,
        coconut_count: Number(row.coconut_count ?? 0),
        coconut_weight_kg: isWorker ? null : (row.coconut_weight_kg ?? null),
      })
    );
  }

  if (workersResult.error || entriesResult.error) {
    schemaNotice =
      schemaNotice ??
      "Odaiyal tables (vettal_workers / vettal_entries) need the updated db/schema.sql in Supabase SQL Editor.";
  } else {
    workers = (workersResult.data ?? []) as VettalWorker[];
    entries = (entriesResult.data ?? []) as VettalEntry[];
  }

  return (
    <OdaiyalWorkspace
      lots={lots}
      workers={workers}
      entries={entries}
      role={profile.role!}
      language={language}
      schemaNotice={schemaNotice}
    />
  );
}
