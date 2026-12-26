import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { getUserPreferredLanguage } from "@/lib/copra/queries";
import { ManagementSettingsForm } from "@/components/dashboard/ManagementSettingsForm";
import { DEFAULT_COPRA_RATES } from "@/lib/copra/calculator";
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
  ice_cream_cutting_rate: DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate,
  processing_rules: null,
  updated_by: null,
  updated_at: new Date(0).toISOString(),
};

export default async function ManagementSettingsPage() {
  const profile = await requireDashboardRole(["admin", "management"]);
  const supabase = await createClient();

  let settings: ManagementSettings = DEFAULT_MANAGEMENT_SETTINGS;
  let schemaNotice: string | null = null;

  const [language, { data, error }] = await Promise.all([
    getUserPreferredLanguage(profile.id),
    supabase
      .from("management_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (error) {
    schemaNotice =
      "Phase 3 table (management_settings) was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor before saving.";
  } else if (data) {
    settings = {
      ...DEFAULT_MANAGEMENT_SETTINGS,
      ...(data as Partial<ManagementSettings>),
      ice_cream_cutting_rate: Number(
        (data as Partial<ManagementSettings>).ice_cream_cutting_rate ??
          DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate
      ),
    };
  }

  return (
    <ManagementSettingsForm
      settings={settings}
      schemaNotice={schemaNotice}
      language={language}
    />
  );
}
