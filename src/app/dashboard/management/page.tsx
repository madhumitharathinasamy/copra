import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { ManagementSettingsForm } from "@/components/dashboard/ManagementSettingsForm";
import type { ManagementSettings } from "@/types/database";

const DEFAULT_MANAGEMENT_SETTINGS: ManagementSettings = {
  id: 1,
  lot_prefix: "LOT",
  auto_batch_numbering: true,
  default_drying_hours: 48,
  require_moisture_check: true,
  voice_entry_enabled: false,
  high_contrast_mode: false,
  large_touch_targets: true,
  processing_rules: null,
  updated_by: null,
  updated_at: new Date(0).toISOString(),
};

export default async function ManagementSettingsPage() {
  await requireDashboardRole(["admin", "management"]);
  const supabase = await createClient();

  let settings: ManagementSettings = DEFAULT_MANAGEMENT_SETTINGS;
  let schemaNotice: string | null = null;

  const { data, error } = await supabase
    .from("management_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    schemaNotice =
      "Phase 3 table (management_settings) was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor before saving.";
  } else if (data) {
    settings = data as ManagementSettings;
  }

  return (
    <ManagementSettingsForm settings={settings} schemaNotice={schemaNotice} />
  );
}
