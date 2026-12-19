import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { DashboardNav } from "@/components/dashboard/DashboardNav";
import { SignOutButton } from "@/components/auth/SignOutButton";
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

    if (profile.role === "admin" || profile.role === "management") {
      const { data: mgmtSettings } = await supabase
        .from("management_settings")
        .select("high_contrast_mode")
        .eq("id", 1)
        .maybeSingle();

      if (mgmtSettings?.high_contrast_mode) {
        highContrastMode = true;
      }
    }
  } catch {
    // Default safely if settings tables have not been migrated yet.
  }

  return (
    <div
      data-high-contrast={highContrastMode ? "true" : "false"}
      className={
        highContrastMode
          ? "min-h-screen bg-white text-stone-950"
          : "min-h-screen bg-stone-50 text-stone-900"
      }
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-800 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="border-b border-stone-300 bg-white">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">
                Copra · CocoShell Pro
              </p>
              <p className="text-sm font-semibold text-stone-950">
                @{profile.username ?? profile.email}
                <span className="ml-2 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-900">
                  {profile.role}
                </span>
              </p>
            </div>

            <SignOutButton />
          </div>

          <DashboardNav role={profile.role} language={preferredLanguage} />
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8"
      >
        {children}
      </main>
    </div>
  );
}
