import type { ProfileRole } from "@/types/database";

export type DashboardNavGroup = "main" | "system";

export interface DashboardNavItem {
  href: string;
  label: string;
  labelTa: string;
  group: DashboardNavGroup;
  roles: readonly ProfileRole[];
}

export const DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    labelTa: "முகப்பு",
    group: "main",
    roles: ["admin", "father", "management", "staff"],
  },
  {
    href: "/dashboard/incoming-lots",
    label: "Incoming Lots",
    labelTa: "உள்வரும் தொகுப்புகள்",
    group: "main",
    roles: ["admin", "father", "management", "staff"],
  },
  {
    href: "/dashboard/odaiyal",
    label: "Odaiyal",
    labelTa: "உடையாள்",
    group: "main",
    roles: ["admin", "management", "staff", "worker"],
  },
  {
    href: "/dashboard/copra-making",
    label: "Copra Making",
    labelTa: "கொப்பரை தயாரிப்பு",
    group: "main",
    roles: ["admin", "management"],
  },
  {
    href: "/dashboard/ice-cream-shell",
    label: "Ice Cream Shell Making",
    labelTa: "ஐஸ்கிரீம் ஓடு தயாரிப்பு",
    group: "main",
    roles: ["admin", "management"],
  },
  {
    href: "/dashboard/copra-making/history",
    label: "History",
    labelTa: "வரலாறு",
    group: "main",
    roles: ["admin", "management"],
  },
  {
    href: "/dashboard/vault",
    label: "Encrypted Vault",
    labelTa: "மறைகுறியாக்கப்பட்ட பெட்டகம்",
    group: "system",
    roles: ["admin", "management", "staff"],
  },
  {
    href: "/dashboard/management",
    label: "Management Settings",
    labelTa: "மேலாண்மை அமைப்புகள்",
    group: "system",
    roles: ["admin", "management"],
  },
  {
    href: "/dashboard/admin",
    label: "Admin Settings",
    labelTa: "நிர்வாக அமைப்புகள்",
    group: "system",
    roles: ["admin"],
  },
  {
    href: "/dashboard/settings",
    label: "User Settings",
    labelTa: "பயனர் அமைப்புகள்",
    group: "system",
    roles: ["admin", "management", "staff"],
  },
] as const;

export function getNavItemsForRole(role: ProfileRole | null): DashboardNavItem[] {
  if (!role) return [];
  return DASHBOARD_NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function getDefaultRouteForRole(role: ProfileRole | null): string {
  if (role === "worker") return "/dashboard/odaiyal";
  return "/dashboard";
}

export function canAccessDashboardPath(
  role: ProfileRole | null,
  pathname: string
): boolean {
  if (!role) return false;

  if (role === "worker") {
    return (
      pathname === "/dashboard/odaiyal" ||
      pathname.startsWith("/dashboard/odaiyal/")
    );
  }

  if (pathname === "/dashboard") {
    return true;
  }

  if (
    pathname === "/dashboard/incoming-lots" ||
    pathname.startsWith("/dashboard/incoming-lots/")
  ) {
    return ["admin", "father", "management", "staff"].includes(role);
  }

  if (
    pathname === "/dashboard/odaiyal" ||
    pathname.startsWith("/dashboard/odaiyal/") ||
    pathname === "/dashboard/vettal" ||
    pathname.startsWith("/dashboard/vettal/")
  ) {
    return ["admin", "management", "staff"].includes(role);
  }

  if (
    pathname === "/dashboard/management" ||
    pathname.startsWith("/dashboard/management/")
  ) {
    return role === "admin" || role === "management";
  }

  if (
    pathname === "/dashboard/admin" ||
    pathname.startsWith("/dashboard/admin/")
  ) {
    return role === "admin";
  }

  if (
    pathname === "/dashboard/settings" ||
    pathname.startsWith("/dashboard/settings/")
  ) {
    // Father is strictly restricted to Dashboard and Incoming Lots only.
    return role === "admin" || role === "management" || role === "staff";
  }

  if (
    pathname === "/dashboard/vault" ||
    pathname.startsWith("/dashboard/vault/")
  ) {
    return role === "admin" || role === "management" || role === "staff";
  }

  if (
    pathname === "/dashboard/copra-making" ||
    pathname.startsWith("/dashboard/copra-making/")
  ) {
    return role === "admin" || role === "management";
  }

  if (
    pathname === "/dashboard/ice-cream-shell" ||
    pathname.startsWith("/dashboard/ice-cream-shell/") ||
    pathname === "/dashboard/ice-cream-shells" ||
    pathname.startsWith("/dashboard/ice-cream-shells/") ||
    pathname === "/dashboard/history" ||
    pathname.startsWith("/dashboard/history/")
  ) {
    return role === "admin" || role === "management";
  }

  // Unknown subroutes under /dashboard are restricted to admin by default
  return role === "admin";
}
