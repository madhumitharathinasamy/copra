"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export function RefreshStatusButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={isPending}
      className="w-full rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isPending ? "Checking Status..." : "Refresh Approval Status"}
    </button>
  );
}
