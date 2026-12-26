import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getUserPreferredLanguage } from "@/lib/copra/queries";
import type { PreferredLanguage } from "@/types/database";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { userId, profile } = await getAuthProfile();

  if (!userId) {
    redirect("/login");
  }

  if (!isProfileApproved(profile) || !profile || !profile.role) {
    redirect("/pending-approval");
  }

  let preferredLanguage: PreferredLanguage = "en";
  let highContrastMode = false;

  try {
    const supabase = await createClient();
    const isOpsRole =
      profile.role === "admin" || profile.role === "management";

    const [langResult, mgmtResult] = await Promise.all([
      profile.role !== "father"
        ? getUserPreferredLanguage(profile.id)
        : Promise.resolve<PreferredLanguage>("en"),
      isOpsRole
        ? supabase
            .from("management_settings")
            .select("high_contrast_mode")
            .eq("id", 1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    preferredLanguage = langResult;

    if (mgmtResult.data?.high_contrast_mode) {
      highContrastMode = true;
    }
  } catch {
    // Default safely if settings tables have not been migrated yet.
  }

  return (
    <DashboardShell
      role={profile.role}
      username={profile.username}
      email={profile.email}
      language={preferredLanguage}
      highContrastMode={highContrastMode}
    >
      {children}
    </DashboardShell>
  );
}
