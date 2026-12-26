"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { setPreferredLanguageAction } from "@/app/dashboard/actions";
import {
  canAccessDashboardPath,
  getDefaultRouteForRole,
  getNavItemsForRole,
  type DashboardNavItem,
} from "@/lib/auth/roles";
import {
  COPRA_NAVIGATE_EVENT,
  navigateToSection,
  resolveSectionRoute,
} from "@/lib/navigation/gemini-nav";
import { translateRole } from "@/lib/i18n/localize";
import { BrandLogo } from "@/components/BrandLogo";
import { SignOutButton } from "@/components/auth/SignOutButton";
import type { PreferredLanguage, ProfileRole } from "@/types/database";

const SIDEBAR_COLLAPSE_KEY = "sidebar_collapsed_v1";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface DashboardShellProps {
  role: ProfileRole;
  username: string | null;
  email: string;
  language?: PreferredLanguage;
  highContrastMode?: boolean;
  children: ReactNode;
}

function isNavItemActive(item: DashboardNavItem, effectivePath: string): boolean {
  if (item.href === "/dashboard") {
    return effectivePath === "/dashboard";
  }
  if (item.href === "/dashboard/copra-making") {
    return (
      effectivePath === "/dashboard/copra-making" ||
      (effectivePath.startsWith("/dashboard/copra-making/") &&
        !effectivePath.startsWith("/dashboard/copra-making/history"))
    );
  }
  if (item.href === "/dashboard/ice-cream-shell") {
    return (
      effectivePath === "/dashboard/ice-cream-shell" ||
      effectivePath.startsWith("/dashboard/ice-cream-shell/")
    );
  }
  return (
    effectivePath === item.href || effectivePath.startsWith(`${item.href}/`)
  );
}

function NavIcon({ href }: { href: string }) {
  const cls = "h-5 w-5 shrink-0";
  const common = {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className: cls,
  };

  switch (href) {
    case "/dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "/dashboard/incoming-lots":
      return (
        <svg {...common}>
          <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </svg>
      );
    case "/dashboard/odaiyal":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <line x1="20" y1="4" x2="8.12" y2="15.88" />
          <line x1="14.47" y1="14.48" x2="20" y2="20" />
          <line x1="8.12" y1="8.12" x2="12" y2="12" />
        </svg>
      );
    case "/dashboard/copra-making":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>
      );
    case "/dashboard/ice-cream-shell":
      return (
        <svg {...common}>
          <path d="M4 11h16a8 8 0 0 1-16 0z" />
          <path d="M12 11a4 4 0 0 1 0-8" />
          <path d="M12 19v2" />
          <path d="M9 21h6" />
        </svg>
      );
    case "/dashboard/copra-making/history":
      return (
        <svg {...common}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "/dashboard/vault":
      return (
        <svg {...common}>
          <rect x="3" y="11" width="18" height="10" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          <circle cx="12" cy="16" r="1" />
        </svg>
      );
    case "/dashboard/management":
      return (
        <svg {...common}>
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="18" x2="20" y2="18" />
          <circle cx="9" cy="6" r="2" fill="currentColor" />
          <circle cx="15" cy="12" r="2" fill="currentColor" />
          <circle cx="11" cy="18" r="2" fill="currentColor" />
        </svg>
      );
    case "/dashboard/admin":
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "/dashboard/settings":
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
  }
}

export function DashboardShell({
  role,
  username,
  email,
  language = "en",
  highContrastMode = false,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeLanguage, setActiveLanguage] =
    useState<PreferredLanguage>(language);
  const [isSwitchingLang, startLangTransition] = useTransition();
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Subtle PWA Install prompt capture (desktop & mobile)
  useEffect(() => {
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (isStandalone) return;

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    }

    function onAppInstalled() {
      setInstallPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  async function handleInstallApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  }

  // Gemini / assistant navigation bridge (RBAC-enforced)
  useEffect(() => {
    window.navigateToSection = (route: string) => navigateToSection(route);

    function handleAssistantNavigate(e: Event) {
      const detail = (e as CustomEvent<{ route?: string }>).detail;
      const target = resolveSectionRoute(detail?.route ?? "");
      if (!target) return;
      if (!canAccessDashboardPath(role, target)) return;

      setDrawerOpen(false);
      if (target !== pathname) {
        setPendingHref(target);
      }
      router.push(target);
    }

    window.addEventListener(COPRA_NAVIGATE_EVENT, handleAssistantNavigate);
    return () => {
      window.removeEventListener(COPRA_NAVIGATE_EVENT, handleAssistantNavigate);
      delete window.navigateToSection;
    };
  }, [role, pathname, router]);

  useEffect(() => {
    setActiveLanguage(language);
  }, [language]);

  function handleLanguageSwitch(nextLang: PreferredLanguage) {
    if (nextLang === activeLanguage || isSwitchingLang) return;
    setActiveLanguage(nextLang);
    startLangTransition(async () => {
      await setPreferredLanguageAction(nextLang);
      router.refresh();
    });
  }

  const items = getNavItemsForRole(role);
  const mainItems = items.filter((item) => item.group === "main");
  const systemItems = items.filter((item) => item.group === "system");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY);
      if (stored === "1") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  useEffect(() => {
    setPendingHref(null);
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage access errors.
      }
      return next;
    });
  }

  const effectivePath = pendingHref ?? pathname;
  const activeItem = items.find((item) =>
    isNavItemActive(item, effectivePath)
  );
  const currentPageTitle = activeItem
    ? activeLanguage === "ta"
      ? activeItem.labelTa
      : activeItem.label
    : activeLanguage === "ta"
      ? "முகப்பு"
      : "Dashboard";

  const displayHandle = username ? `@${username}` : email;
  const avatarInitial = (username || email || "U").charAt(0).toUpperCase();
  const signOutLabel = activeLanguage === "ta" ? "வெளியேறு" : "Sign Out";
  const roleBadgeLabel = translateRole(activeLanguage, role);

  function renderNavGroup(
    groupItems: DashboardNavItem[],
    groupLabelEn: string,
    groupLabelTa: string,
    isMobileDrawer: boolean
  ) {
    if (groupItems.length === 0) return null;
    const iconMode = collapsed && !isMobileDrawer;

    return (
      <div>
        {!iconMode ? (
          <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-stone-500">
            {activeLanguage === "ta" ? groupLabelTa : groupLabelEn}
          </p>
        ) : (
          <div className="mx-3 mb-2 border-t border-stone-200" />
        )}

        <ul className="space-y-1">
          {groupItems.map((item) => {
            const isActive = isNavItemActive(item, effectivePath);
            const label = activeLanguage === "ta" ? item.labelTa : item.label;

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch={true}
                  title={iconMode ? label : undefined}
                  aria-label={iconMode ? label : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    if (item.href !== pathname) {
                      setPendingHref(item.href);
                    }
                    if (isMobileDrawer) {
                      setDrawerOpen(false);
                    }
                  }}
                  className={
                    isActive
                      ? `flex min-h-[42px] items-center rounded-xl bg-[#0B4D36] text-[13.5px] font-semibold text-white shadow-[0_1px_2px_rgba(11,77,54,0.2)] transition ${
                          iconMode ? "justify-center px-2" : "gap-3 px-3.5"
                        }`
                      : `flex min-h-[42px] items-center rounded-xl text-[13.5px] font-medium text-stone-700 transition hover:bg-[#F1F5F3] hover:text-stone-950 ${
                          iconMode ? "justify-center px-2" : "gap-3 px-3.5"
                        }`
                  }
                >
                  <NavIcon href={item.href} />
                  {!iconMode ? (
                    <span className="leading-tight whitespace-nowrap">
                      {label}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  function renderSidebarContents(isMobileDrawer: boolean) {
    const iconMode = collapsed && !isMobileDrawer;

    return (
      <div className="flex h-full flex-col bg-white">
        {/* Top Brand Header */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-stone-200 ${
            iconMode ? "justify-center px-2" : "justify-between gap-2 px-4"
          }`}
        >
          <Link
            href={getDefaultRouteForRole(role)}
            prefetch={true}
            aria-label="Copra · CocoShell Pro"
            title={iconMode ? "Copra · CocoShell Pro" : undefined}
            className="inline-flex min-w-0 items-center rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
          >
            <BrandLogo size="sm" hideText={iconMode} />
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-800 transition hover:bg-stone-100"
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
                className="h-5 w-5"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          ) : !iconMode ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100 hover:text-stone-950"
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
                className="h-4 w-4"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          ) : null}
        </div>

        {/* Expand button shown cleanly under logo when collapsed on desktop */}
        {iconMode ? (
          <div className="flex justify-center border-b border-stone-200 py-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100 hover:text-stone-950"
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
                className="h-4 w-4"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        ) : null}

        {/* Scrollable Grouped Nav Links */}
        <nav
          aria-label="Workspace Navigation"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {renderNavGroup(mainItems, "Main", "முக்கியம்", isMobileDrawer)}
          {renderNavGroup(systemItems, "System", "அமைப்பு", isMobileDrawer)}
        </nav>

        {/* Bottom Language Toggle, User Profile & Sign Out */}
        <div
          className={`shrink-0 border-t border-[#E6ECE9] bg-[#FAFBFB] ${
            iconMode ? "flex flex-col items-center gap-2 p-2.5" : "space-y-3 p-4"
          }`}
        >
          {iconMode ? (
            <>
              {installPrompt ? (
                <button
                  type="button"
                  onClick={() => void handleInstallApp()}
                  title={
                    activeLanguage === "ta" ? "ஆப் நிறுவு" : "Install App"
                  }
                  aria-label="Install CocoShell Pro"
                  className="inline-flex h-9 w-10 items-center justify-center rounded-lg border border-[#0B4D36]/30 bg-emerald-50 text-[#0B4D36] transition hover:bg-emerald-100"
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
                    className="h-4 w-4"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </button>
              ) : null}
              <button
                type="button"
                disabled={isSwitchingLang}
                onClick={() =>
                  handleLanguageSwitch(activeLanguage === "en" ? "ta" : "en")
                }
                title={
                  activeLanguage === "en"
                    ? "Switch to தமிழ்"
                    : "Switch to English"
                }
                aria-label="Toggle language"
                className="inline-flex h-9 w-10 items-center justify-center rounded-lg border border-stone-300 bg-white text-[11px] font-bold text-emerald-900 transition hover:bg-emerald-50 disabled:opacity-60"
              >
                {activeLanguage === "en" ? "த" : "EN"}
              </button>
              <div
                title={`${displayHandle} (${roleBadgeLabel})`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-800 text-xs font-bold text-white"
              >
                {avatarInitial}
              </div>
              <SignOutButton
                iconOnly={true}
                label={signOutLabel}
                title={`${signOutLabel} (${displayHandle})`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-800 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </>
          ) : (
            <>
              {installPrompt ? (
                <button
                  type="button"
                  onClick={() => void handleInstallApp()}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-[#0B4D36]/25 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#0B4D36] transition hover:bg-emerald-100"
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
                    className="h-3.5 w-3.5 shrink-0"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>
                    {activeLanguage === "ta" ? "ஆப் நிறுவு" : "Install App"}
                  </span>
                </button>
              ) : null}
              <div
                role="group"
                aria-label="Language toggle"
                className="grid grid-cols-2 rounded-xl border border-stone-300 bg-white p-0.5"
              >
                <button
                  type="button"
                  disabled={isSwitchingLang}
                  onClick={() => handleLanguageSwitch("en")}
                  className={
                    activeLanguage === "en"
                      ? "rounded-lg bg-emerald-800 px-2 py-1.5 text-xs font-bold text-white transition"
                      : "rounded-lg px-2 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
                  }
                >
                  EN
                </button>
                <button
                  type="button"
                  disabled={isSwitchingLang}
                  onClick={() => handleLanguageSwitch("ta")}
                  className={
                    activeLanguage === "ta"
                      ? "rounded-lg bg-emerald-800 px-2 py-1.5 text-xs font-bold text-white transition"
                      : "rounded-lg px-2 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
                  }
                >
                  தமிழ்
                </button>
              </div>

              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-bold text-stone-950">
                    {displayHandle}
                  </p>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-900">
                    {roleBadgeLabel}
                  </span>
                </div>
                {username ? (
                  <p className="mt-0.5 truncate text-[11px] text-stone-600">
                    {email}
                  </p>
                ) : null}
              </div>

              <SignOutButton
                label={signOutLabel}
                title={signOutLabel}
                className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-900 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-high-contrast={highContrastMode ? "true" : "false"}
      className={
        highContrastMode
          ? "min-h-screen bg-white text-stone-950"
          : "min-h-screen bg-[#F5F7F6] text-stone-900"
      }
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0B4D36] focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Fixed Desktop Sidebar (260px expanded so labels never clip / 72px collapsed) */}
      <aside
        aria-label="Sidebar navigation"
        className={`hidden border-r border-[#E2E8E5] lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:transition-[width] lg:duration-200 ${
          collapsed ? "lg:w-[72px]" : "lg:w-[264px]"
        }`}
      >
        {renderSidebarContents(false)}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-stone-950/40 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[272px] max-w-[85vw] border-r border-[#E2E8E5] shadow-2xl">
            {renderSidebarContents(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div
        className={`flex min-h-screen flex-col lg:transition-[padding] lg:duration-200 ${
          collapsed ? "lg:pl-[72px]" : "lg:pl-[264px]"
        }`}
      >
        {/* Mobile / Tablet Slim Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#E2E8E5] bg-white/95 px-4 backdrop-blur-xs lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-900 transition hover:bg-stone-100"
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
                className="h-5 w-5"
              >
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>

            <span className="truncate text-sm font-bold text-stone-950">
              {currentPageTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {installPrompt ? (
              <button
                type="button"
                onClick={() => void handleInstallApp()}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#0B4D36] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#083A28]"
              >
                {activeLanguage === "ta" ? "நிறுவு" : "Install"}
              </button>
            ) : null}
            <button
              type="button"
              disabled={isSwitchingLang}
              onClick={() =>
                handleLanguageSwitch(activeLanguage === "en" ? "ta" : "en")
              }
              aria-label="Toggle language"
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60"
            >
              {activeLanguage === "en" ? "தமிழ்" : "EN"}
            </button>
            <SignOutButton
              label={signOutLabel}
              title={signOutLabel}
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-900 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-6 sm:px-7 sm:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
