"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getNavItemsForRole } from "@/lib/auth/roles";
import type { PreferredLanguage, ProfileRole } from "@/types/database";

interface DashboardNavProps {
  role: ProfileRole;
  language?: PreferredLanguage;
}

export function DashboardNav({ role, language = "en" }: DashboardNavProps) {
  const pathname = usePathname();
  const items = getNavItemsForRole(role);

  return (
    <nav
      aria-label="Workspace Navigation"
      className="flex flex-wrap items-center gap-2 border-t border-stone-300 px-4 py-2.5 sm:px-6"
    >
      {items.map((item) => {
        const isActive =
          item.href === "/dashboard"
            ? pathname === "/dashboard"
            : item.href === "/dashboard/copra-making"
              ? pathname === "/dashboard/copra-making" ||
                (pathname.startsWith("/dashboard/copra-making/") &&
                  !pathname.startsWith("/dashboard/copra-making/history"))
              : item.href === "/dashboard/ice-cream-shell"
                ? pathname === "/dashboard/ice-cream-shell" ||
                  pathname.startsWith("/dashboard/ice-cream-shell/")
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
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
