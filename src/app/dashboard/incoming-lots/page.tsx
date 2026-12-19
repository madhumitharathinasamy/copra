import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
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

  const { data, error } = await supabase
    .from("incoming_lots")
    .select(
      "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg, coconut_market_price, lot_status, notes, created_by, created_at"
    )
    .order("delivery_date", { ascending: false })
    .order("created_at", { ascending: false });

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
  let preferredLanguage: PreferredLanguage = "en";
  let completedLotIds: number[] = [];
  let copraBatches: CopraMakingBatch[] = [];

  if (profile.role === "admin" || profile.role === "management") {
    const { data: mgmtSettings } = await supabase
      .from("management_settings")
      .select("voice_entry_enabled, high_contrast_mode, large_touch_targets")
      .eq("id", 1)
      .maybeSingle();

    if (mgmtSettings) {
      voiceEntryEnabled = Boolean(mgmtSettings.voice_entry_enabled);
      highContrastMode = Boolean(mgmtSettings.high_contrast_mode);
      largeTouchTargets = Boolean(mgmtSettings.large_touch_targets);
    }

    const { data: batchRows } = await supabase
      .from("copra_making_batches")
      .select("*");

    if (batchRows) {
      copraBatches = batchRows as CopraMakingBatch[];
      completedLotIds = copraBatches
        .filter((r) => r.is_completed || r.ice_cream_shell_enabled)
        .map((r) => Number(r.lot_id));
    }
  }

  if (profile.role !== "father") {
    const { data: userSettings } = await supabase
      .from("user_settings")
      .select("preferred_language")
      .eq("user_id", profile.id)
      .maybeSingle();

    if (
      userSettings?.preferred_language === "ta" ||
      userSettings?.preferred_language === "en"
    ) {
      preferredLanguage = userSettings.preferred_language;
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
