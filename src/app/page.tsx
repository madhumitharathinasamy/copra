import Link from "next/link";
import { redirect } from "next/navigation";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { getDefaultRouteForRole } from "@/lib/auth/roles";
import { BrandLogo } from "@/components/BrandLogo";

export default async function HomePage() {
  const isConfigured = hasSupabasePublicEnv();
  const { userId, profile } = await getAuthProfile();

  if (userId) {
    redirect(
      isProfileApproved(profile)
        ? getDefaultRouteForRole(profile?.role ?? null)
        : "/pending-approval"
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <BrandLogo size="lg" />
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-stone-900">
          Copra Workspace
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">
          Sign in with your username or email, or create a new user account.
          New signups default to <code>status = &apos;pending&apos;</code> and{" "}
          <code>role = NULL</code> until approved by an administrator.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Sign In
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center justify-center rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-100"
          >
            Create User Account
          </Link>
        </div>

        <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-stone-700">
              Supabase Public Env
            </span>
            <span
              className={
                isConfigured
                  ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
                  : "rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"
              }
            >
              {isConfigured ? "Configured" : "Pending .env.local"}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
