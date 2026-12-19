import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { UserSettingsForm } from "@/components/dashboard/UserSettingsForm";
import type { UserSettings } from "@/types/database";

export default async function UserSettingsPage() {
  const profile = await requireDashboardRole(["admin", "management", "staff"]);
  const supabase = await createClient();

  let settings: UserSettings = {
    user_id: profile.id,
    preferred_language: "en",
    auto_lock_minutes: 15,
    wipe_keys_on_idle: true,
    compact_density: false,
    updated_at: new Date(0).toISOString(),
  };
  let schemaNotice: string | null = null;

  const { data, error } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (error) {
    schemaNotice =
      "Phase 3 table (user_settings) was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor to persist language and vault settings.";
  } else if (data) {
    settings = data as UserSettings;
  }

  return (
    <UserSettingsForm
      profile={profile}
      settings={settings}
      schemaNotice={schemaNotice}
    />
  );
}
