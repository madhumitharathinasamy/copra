export const COPRA_NAVIGATE_EVENT = "cocoshell:navigate";

export const ALLOWED_NAV_ROUTE_ALIASES: Readonly<Record<string, string>> = {
  // Canonical paths
  "/dashboard": "/dashboard",
  "/dashboard/incoming-lots": "/dashboard/incoming-lots",
  "/dashboard/odaiyal": "/dashboard/odaiyal",
  "/dashboard/vettal": "/dashboard/odaiyal",
  "/dashboard/copra-making": "/dashboard/copra-making",
  "/dashboard/ice-cream-shell": "/dashboard/ice-cream-shell",
  "/dashboard/ice-cream-shells": "/dashboard/ice-cream-shell",
  "/dashboard/copra-making/history": "/dashboard/copra-making/history",
  "/dashboard/history": "/dashboard/copra-making/history",
  "/dashboard/vault": "/dashboard/vault",
  "/dashboard/management": "/dashboard/management",
  "/dashboard/admin": "/dashboard/admin",
  "/dashboard/settings": "/dashboard/settings",

  // Shorthand keys for assistant / voice / Gemini commands
  dashboard: "/dashboard",
  home: "/dashboard",
  "incoming-lots": "/dashboard/incoming-lots",
  "incoming lots": "/dashboard/incoming-lots",
  lots: "/dashboard/incoming-lots",
  odaiyal: "/dashboard/odaiyal",
  vettal: "/dashboard/odaiyal",
  "copra-making": "/dashboard/copra-making",
  "copra making": "/dashboard/copra-making",
  copra: "/dashboard/copra-making",
  "ice-cream-shell": "/dashboard/ice-cream-shell",
  "ice-cream-shells": "/dashboard/ice-cream-shell",
  "ice cream shells": "/dashboard/ice-cream-shell",
  shells: "/dashboard/ice-cream-shell",
  history: "/dashboard/copra-making/history",
  vault: "/dashboard/vault",
  management: "/dashboard/management",
  admin: "/dashboard/admin",
  settings: "/dashboard/settings",
};

declare global {
  interface Window {
    navigateToSection?: (route: string) => boolean;
  }
}

export function resolveSectionRoute(input: string): string | null {
  const raw = (input ?? "").trim().toLowerCase().replace(/\/+$/, "");
  if (!raw) return null;

  const direct = ALLOWED_NAV_ROUTE_ALIASES[raw];
  if (direct) return direct;

  // Support dynamic lot detail routes (e.g. /dashboard/copra-making/7 or /dashboard/ice-cream-shells/7)
  const copraLotMatch = raw.match(/^\/dashboard\/copra-making\/(\d+)$/);
  if (copraLotMatch) {
    return `/dashboard/copra-making/${copraLotMatch[1]}`;
  }

  const shellLotMatch = raw.match(/^\/dashboard\/ice-cream-shells?\/(\d+)$/);
  if (shellLotMatch) {
    return `/dashboard/ice-cream-shell/${shellLotMatch[1]}`;
  }

  return null;
}

/**
 * Client-side navigation bridge for in-app Gemini/assistant actions.
 * Dispatches a custom event handled by DashboardShell (which enforces RBAC).
 */
export function navigateToSection(route: string): boolean {
  const resolved = resolveSectionRoute(route);
  if (!resolved) return false;
  if (typeof window === "undefined") return false;

  window.dispatchEvent(
    new CustomEvent<{ route: string }>(COPRA_NAVIGATE_EVENT, {
      detail: { route: resolved },
    })
  );
  return true;
}
