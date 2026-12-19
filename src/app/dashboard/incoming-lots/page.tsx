import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { getUserPreferredLanguage } from "@/lib/copra/queries";
import { IncomingLotsView } from "@/components/dashboard/IncomingLotsView";
import type {
  CopraMakingBatch,
  IncomingLot,
  PreferredLanguage,
} from "@/types/database";

export default async function IncomingLotsPage() {
  const profile = await requireDashboardRole([
    "admin",
    "father",
    "management",
    "staff",
  ]);
  const supabase = await createClient();

  let lots: IncomingLot[] = [];
  let schemaNotice: string | null = null;

  const isOpsRole = profile.role === "admin" || profile.role === "management";

  const [lotsResult, mgmtResult, batchesResult, language] = await Promise.all([
    supabase
      .from("incoming_lots")
      .select(
        "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg, coconut_market_price, lot_status, notes, created_by, created_at"
      )
      .order("delivery_date", { ascending: false })
      .order("created_at", { ascending: false }),
    isOpsRole
      ? supabase
          .from("management_settings")
          .select("voice_entry_enabled, high_contrast_mode, large_touch_targets")
          .eq("id", 1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    isOpsRole
      ? supabase.from("copra_making_batches").select("*")
      : Promise.resolve({ data: null }),
    profile.role !== "father"
      ? getUserPreferredLanguage(profile.id)
      : Promise.resolve<PreferredLanguage>("en"),
  ]);

  const { data, error } = lotsResult;

  if (error) {
    // Fallback if coconut_market_price column has not been applied yet
    if (error.code === "42703" || error.message.includes("coconut_market_price")) {
      const { data: legacyLots } = await supabase
        .from("incoming_lots")
        .select(
          "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg, lot_status, notes, created_by, created_at"
        )
        .order("delivery_date", { ascending: false })
        .order("created_at", { ascending: false });

      if (legacyLots) {
        lots = (legacyLots as Omit<IncomingLot, "coconut_market_price">[]).map(
          (l) => ({ ...l, coconut_market_price: null })
        );
      }
      schemaNotice =
        "Column coconut_market_price is not in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
    } else {
      schemaNotice =
        "Incoming Lots schema needs updating in Supabase. Run the updated db/schema.sql in Supabase SQL Editor.";
    }
  } else if (data) {
    lots = data as IncomingLot[];
  }

  let voiceEntryEnabled =
    profile.role === "management" || profile.role === "admin";
  let highContrastMode = false;
  let largeTouchTargets = true;
  const preferredLanguage: PreferredLanguage = language;
  let completedLotIds: number[] = [];
  let copraBatches: CopraMakingBatch[] = [];

  if (isOpsRole) {
    if (mgmtResult.data) {
      voiceEntryEnabled = Boolean(mgmtResult.data.voice_entry_enabled);
      highContrastMode = Boolean(mgmtResult.data.high_contrast_mode);
      largeTouchTargets = Boolean(mgmtResult.data.large_touch_targets);
    }

    if (batchesResult.data) {
      copraBatches = batchesResult.data as CopraMakingBatch[];
      completedLotIds = copraBatches
        .filter((r) => r.is_completed || r.ice_cream_shell_enabled)
        .map((r) => Number(r.lot_id));
    }
  }

  return (
    <IncomingLotsView
      lots={lots}
      role={profile.role!}
      schemaNotice={schemaNotice}
      voiceEntryEnabled={voiceEntryEnabled}
      highContrastMode={highContrastMode}
      largeTouchTargets={largeTouchTargets}
      preferredLanguage={preferredLanguage}
      completedLotIds={completedLotIds}
      copraBatches={copraBatches}
    />
  );
}
