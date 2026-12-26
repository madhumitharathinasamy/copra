import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { getDefaultRouteForRole } from "@/lib/auth/roles";
import type { Profile, ProfileRole } from "@/types/database";

/**
 * Fetches the authenticated user's profile.
 * Falls back cleanly if the Phase 2 `username` column has not been migrated yet
 * so approved Phase 1 users do not hit a redirect loop.
 */
export async function fetchProfileByUserId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<Profile | null> {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "id, username, email, full_name, role, status, created_at, updated_at"
      )
      .eq("id", userId)
      .maybeSingle();

    if (!error) {
      return (data as Profile | null) ?? null;
    }

    // Fallback for Phase 1 schemas where `profiles.username` does not exist yet
    if (error.code === "42703" || error.message.includes("username")) {
      const { data: legacyData } = await supabase
        .from("profiles")
        .select("id, email, full_name, role, status, created_at, updated_at")
        .eq("id", userId)
        .maybeSingle();

      if (!legacyData) {
        return null;
      }

      return {
        ...(legacyData as Omit<Profile, "username">),
        username: null,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export const getAuthProfile = cache(async (): Promise<{
  userId: string | null;
  profile: Profile | null;
}> => {
  if (!hasSupabasePublicEnv()) {
    return { userId: null, profile: null };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { userId: null, profile: null };
    }

    const profile = await fetchProfileByUserId(supabase, user.id);

    return {
      userId: user.id,
      profile,
    };
  } catch {
    return { userId: null, profile: null };
  }
});

export function isProfileApproved(profile: Profile | null): boolean {
  return Boolean(profile && profile.status === "approved" && profile.role !== null);
}

export async function requireDashboardRole(
  allowedRoles: readonly ProfileRole[]
): Promise<Profile> {
  const { userId, profile } = await getAuthProfile();

  if (!userId) {
    redirect("/login");
  }

  if (!isProfileApproved(profile) || !profile || !profile.role) {
    redirect("/pending-approval");
  }

  if (!allowedRoles.includes(profile.role)) {
    redirect(
      profile.role === "worker"
        ? getDefaultRouteForRole(profile.role)
        : "/dashboard?restricted=1"
    );
  }

  return profile;
}
