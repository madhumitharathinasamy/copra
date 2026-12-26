import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv, hasSupabasePublicEnv } from "./env";
import {
  canAccessDashboardPath,
  getDefaultRouteForRole,
} from "@/lib/auth/roles";
import type { ProfileRole } from "@/types/database";

function redirectWithCookies(
  request: NextRequest,
  pathname: string,
  supabaseResponse: NextResponse,
  search = ""
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = search;
  const redirectResponse = NextResponse.redirect(url);

  supabaseResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });

  return redirectResponse;
}

/**
 * Refreshes the user's Supabase auth session cookies and enforces
 * Phase 2 approval gating + Phase 3 role-based route access.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  if (!hasSupabasePublicEnv()) {
    return supabaseResponse;
  }

  const pathname = request.nextUrl.pathname;

  if (pathname.startsWith("/auth/signout")) {
    return supabaseResponse;
  }

  const isPrefetch =
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch";

  // Skip middleware Auth/DB lookups on background router prefetches; layout/page
  // React Server Components still verify auth & roles before returning any data.
  if (isPrefetch) {
    return supabaseResponse;
  }

  const isRscRequest = request.headers.get("rsc") === "1";
  const isAuthPage = pathname === "/login" || pathname === "/signup";
  const isPendingPage = pathname === "/pending-approval";
  const isBusinessPage = pathname.startsWith("/dashboard");

  try {
    const { supabaseUrl, supabaseKey } = getSupabasePublicEnv();

    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      if (isBusinessPage || isPendingPage) {
        return redirectWithCookies(request, "/login", supabaseResponse);
      }
      return supabaseResponse;
    }

    if (!isBusinessPage && !isAuthPage && !isPendingPage) {
      return supabaseResponse;
    }

    // On client-side RSC navigations inside /dashboard, layout.tsx and page.tsx
    // already verify profiles via React cache() getAuthProfile() + requireDashboardRole().
    if (isRscRequest && isBusinessPage) {
      return supabaseResponse;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("status, role")
      .eq("id", user.id)
      .maybeSingle();

    const role = (profile?.role as ProfileRole | null) ?? null;
    const isApproved = Boolean(profile && profile.status === "approved" && role);

    if (!isApproved) {
      if (isBusinessPage || isAuthPage) {
        return redirectWithCookies(
          request,
          "/pending-approval",
          supabaseResponse
        );
      }
      return supabaseResponse;
    }

    if (isAuthPage || isPendingPage) {
      return redirectWithCookies(
        request,
        getDefaultRouteForRole(role),
        supabaseResponse
      );
    }

    if (isBusinessPage && !canAccessDashboardPath(role, pathname)) {
      return redirectWithCookies(
        request,
        getDefaultRouteForRole(role),
        supabaseResponse,
        role === "worker" ? "" : "?restricted=1"
      );
    }

    return supabaseResponse;
  } catch {
    if (isBusinessPage || isPendingPage) {
      return redirectWithCookies(request, "/login", supabaseResponse);
    }
    return supabaseResponse;
  }
}
