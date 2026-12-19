import { redirect } from "next/navigation";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { LoginForm } from "@/components/auth/LoginForm";

export default async function LoginPage() {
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
          Sign In
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-stone-600">
          Sign in with your username or email address and password.
        </p>

        <LoginForm />
      </div>
    </main>
  );
}
