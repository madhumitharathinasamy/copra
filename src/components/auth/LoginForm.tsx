"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { loginAction, type AuthFormState } from "@/app/(auth)/actions";
import { useSensitiveState } from "@/lib/security/sensitive-state";

const initialState: AuthFormState = {};

export function LoginForm() {
  const { clearAllSensitiveState } = useSensitiveState();
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState
  );

  useEffect(() => {
    // Ensure no residual decrypted keys or sensitive state remain on the login screen.
    clearAllSensitiveState();
  }, [clearAllSensitiveState]);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {state.error}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="identifier"
          className="block text-sm font-medium text-stone-800"
        >
          Username or Email
        </label>
        <input
          id="identifier"
          name="identifier"
          type="text"
          required
          autoComplete="username"
          defaultValue={state.fields?.identifier ?? ""}
          placeholder="username or you@example.com"
          className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-sm font-medium text-stone-800"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="Enter your password"
          className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="min-h-[48px] w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Signing In..." : "Sign In"}
      </button>

      <p className="text-center text-xs text-stone-600">
        Need an account?{" "}
        <Link
          href="/signup"
          className="font-semibold text-emerald-700 hover:underline"
        >
          Create user account
        </Link>
      </p>
    </form>
  );
}
