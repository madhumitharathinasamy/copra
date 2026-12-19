"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { useSensitiveState } from "@/lib/security/sensitive-state";

interface SignOutButtonProps {
  className?: string;
  label?: string;
}

export function SignOutButton({
  className = "inline-flex min-h-[44px] items-center justify-center rounded-xl border border-stone-400 bg-white px-4 py-2.5 text-sm font-semibold text-stone-900 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60",
  label = "Sign Out",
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
      className={className}
    >
      {signingOut ? "Signing out..." : label}
    </button>
  );
}
