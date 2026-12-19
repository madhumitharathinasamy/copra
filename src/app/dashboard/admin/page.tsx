import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { AdminConsole } from "@/components/dashboard/AdminConsole";
import type { AdminSettings, Profile } from "@/types/database";

const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  id: 1,
  default_labor_rate: 0,
  default_transport_rate: 0,
  default_copra_rate: 0,
  default_shell_rate: 0,
  vettal_rate_per_1000: 1.0,
  uri_aal_rate_per_1000: 1.02,
  driver_fee: 200,
  eathu_kooli_rate_per_1000: 0.27,
  odai_aal_rate_per_1000: 0.4,
  default_husk_rate: 0,
  default_ice_cream_shell_price: 8,
  default_reference_copra_rate: 144,
  default_settlement_copra_rate: 140,
  branch_name: "Main Yard",
  require_dual_approval: false,
  allow_manual_rate_override: true,
  system_notes: null,
  updated_by: null,
  updated_at: new Date(0).toISOString(),
};

export default async function AdminSettingsPage() {
  const currentAdmin = await requireDashboardRole(["admin"]);
  const supabase = await createClient();

  let users: Profile[] = [];
  let settings: AdminSettings = DEFAULT_ADMIN_SETTINGS;
  let schemaNotice: string | null = null;

  const [profilesResult, settingsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, username, email, full_name, role, status, created_at, updated_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("admin_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (!profilesResult.error && profilesResult.data) {
    const statusOrder: Record<string, number> = {
      pending: 0,
      approved: 1,
      rejected: 2,
    };
    users = [...(profilesResult.data as Profile[])].sort(
      (a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9)
    );
  }

  if (settingsResult.error) {
    schemaNotice =
      "Phase 3 tables (admin_settings) were not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor to persist Admin Settings and assign the 'management' role.";
  } else if (settingsResult.data) {
    settings = settingsResult.data as AdminSettings;
  }

  return (
    <AdminConsole
      users={users}
      currentAdminId={currentAdmin.id}
      settings={settings}
      schemaNotice={schemaNotice}
    />
  );
}
