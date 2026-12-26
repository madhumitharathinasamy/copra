"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { useSensitiveState } from "@/lib/security/sensitive-state";

interface SignOutButtonProps {
  className?: string;
  label?: string;
  iconOnly?: boolean;
  title?: string;
}

export function SignOutButton({
  className = "inline-flex min-h-[44px] items-center justify-center rounded-xl border border-stone-400 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60",
  label = "Sign Out",
  iconOnly = false,
  title = "Sign Out",
}: SignOutButtonProps) {
  const router = useRouter();
  const { clearAllSensitiveState } = useSensitiveState();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);

    try {
      // Wipe any decrypted encryption keys and sensitive in-memory/browser state first.
      clearAllSensitiveState();

      if (hasSupabasePublicEnv()) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }

      await fetch("/auth/signout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      clearAllSensitiveState();
      router.replace("/login");
      router.refresh();
      setSigningOut(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={signingOut}
      aria-label="Sign out of Copra"
      title={title}
      className={className}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-4 w-4 shrink-0"
      >
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
      {!iconOnly ? (
        <span className="ml-2">{signingOut ? "Signing out..." : label}</span>
      ) : null}
    </button>
  );
}
