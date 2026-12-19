"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getNavItemsForRole } from "@/lib/auth/roles";
import type { PreferredLanguage, ProfileRole } from "@/types/database";

interface DashboardNavProps {
  role: ProfileRole;
  language?: PreferredLanguage;
}

export function DashboardNav({ role, language = "en" }: DashboardNavProps) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const items = getNavItemsForRole(role);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const effectivePath = pendingHref ?? pathname;

  return (
    <nav
      aria-label="Workspace Navigation"
      className="flex flex-wrap items-center gap-2 border-t border-stone-300 px-4 py-2.5 sm:px-6"
    >
      {items.map((item) => {
        const isActive =
          item.href === "/dashboard"
            ? effectivePath === "/dashboard"
            : item.href === "/dashboard/copra-making"
              ? effectivePath === "/dashboard/copra-making" ||
                (effectivePath.startsWith("/dashboard/copra-making/") &&
                  !effectivePath.startsWith("/dashboard/copra-making/history"))
              : item.href === "/dashboard/ice-cream-shell"
                ? effectivePath === "/dashboard/ice-cream-shell" ||
                  effectivePath.startsWith("/dashboard/ice-cream-shell/")
                : effectivePath === item.href ||
                  effectivePath.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={true}
            onClick={() => {
              if (item.href !== pathname) {
                setPendingHref(item.href);
              }
            }}
            aria-current={isActive ? "page" : undefined}
            className={
              isActive
                ? "inline-flex min-h-[44px] items-center rounded-xl bg-emerald-800 px-3.5 py-2 text-sm font-bold text-white"
                : "inline-flex min-h-[44px] items-center rounded-xl px-3.5 py-2 text-sm font-semibold text-stone-800 transition hover:bg-stone-100 hover:text-stone-950"
            }
          >
            {language === "ta" ? item.labelTa : item.label}
          </Link>
        );
      })}
    </nav>
  );
}
