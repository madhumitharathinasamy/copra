import { redirect } from "next/navigation";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { SignupForm } from "@/components/auth/SignupForm";

export default async function SignupPage() {
  const { userId, profile } = await getAuthProfile();

  if (userId) {
    redirect(isProfileApproved(profile) ? "/dashboard" : "/pending-approval");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
          Copra · CocoShell Pro
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
          Create User Account
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-stone-600">
          New accounts start with <code>status = &apos;pending&apos;</code> and
          no elevated role until an administrator approves access.
        </p>

        <SignupForm />
      </div>
    </main>
  );
}
