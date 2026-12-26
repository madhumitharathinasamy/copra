import { redirect } from "next/navigation";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { getDefaultRouteForRole } from "@/lib/auth/roles";
import { RefreshStatusButton } from "@/components/auth/RefreshStatusButton";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BrandLogo } from "@/components/BrandLogo";

export default async function PendingApprovalPage() {
  const { userId, profile } = await getAuthProfile();

  if (!userId) {
    redirect("/login");
  }

  if (isProfileApproved(profile)) {
    redirect(getDefaultRouteForRole(profile?.role ?? null));
  }

  const isRejected = profile?.status === "rejected";

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="mb-4">
          <BrandLogo size="md" />
        </div>
        <span
          className={
            isRejected
              ? "inline-flex rounded-full bg-red-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-red-800"
              : "inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-800"
          }
        >
          {isRejected ? "Access Rejected" : "Pending Approval"}
        </span>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-stone-900">
          {isRejected ? "Account Access Rejected" : "Awaiting Admin Approval"}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          {isRejected
            ? "Your account request was rejected by an administrator. Access to Copra business pages remains blocked."
            : "Your account is active in authentication, but access to Copra business pages is blocked until an administrator approves your profile and assigns a role."}
        </p>

        <dl className="mt-6 space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-stone-500">Username</dt>
            <dd className="font-mono text-stone-900">
              {profile?.username ?? "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-stone-500">Email</dt>
            <dd className="font-mono text-stone-900">
              {profile?.email ?? "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-stone-500">Status</dt>
            <dd className="font-semibold capitalize text-stone-900">
              {profile?.status ?? "pending"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-stone-500">Role</dt>
            <dd className="text-stone-700">
              {profile?.role ?? "Unassigned (None)"}
            </dd>
          </div>
        </dl>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <RefreshStatusButton />
          <SignOutButton className="w-full rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60" />
        </div>
      </div>
    </main>
  );
}
