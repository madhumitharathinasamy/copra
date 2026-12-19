import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { DashboardNav } from "@/components/dashboard/DashboardNav";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { AppLockGate } from "@/components/auth/AppLockGate";
import { BrandLogo } from "@/components/BrandLogo";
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
  let hasRegisteredBiometrics = false;

  const cookieStore = await cookies();
  const justSignedInWithPassword =
    cookieStore.get("copra_pw_entered")?.value === "1";

  try {
    const supabase = await createClient();
    const isOpsRole =
      profile.role === "admin" || profile.role === "management";

    const [langResult, mgmtResult, bioResult] = await Promise.all([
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
      supabase
        .from("user_biometrics")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.id),
    ]);

    preferredLanguage = langResult;

    if (mgmtResult.data?.high_contrast_mode) {
      highContrastMode = true;
    }

    if ((bioResult.count ?? 0) > 0) {
      hasRegisteredBiometrics = true;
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
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                prefetch={true}
                className="inline-flex items-center rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                <BrandLogo size="md" />
              </Link>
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
        <AppLockGate
          userId={profile.id}
          usernameLabel={profile.username ?? profile.email}
          hasRegisteredBiometrics={hasRegisteredBiometrics}
          justSignedInWithPassword={justSignedInWithPassword}
          language={preferredLanguage}
        >
          {children}
        </AppLockGate>
      </main>
    </div>
  );
}
