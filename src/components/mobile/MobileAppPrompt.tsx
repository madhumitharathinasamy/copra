"use client";

import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_SESSION_KEY = "copra_mobile_app_prompt_dismissed";

export function MobileAppPrompt() {
  const [visible, setVisible] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [apkUrl, setApkUrl] = useState<string | null>(null);
  const [apkAvailable, setApkAvailable] = useState(false);
  const [showManualSteps, setShowManualSteps] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore service worker registration errors in unsupported contexts
      });
    }

    const ua = navigator.userAgent || "";
    const androidDevice = /Android/i.test(ua);
    const iosDevice = /iPhone|iPad|iPod/i.test(ua);
    const mobileDevice =
      androidDevice || iosDevice || /Mobile|Silk|Kindle/i.test(ua);

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      Boolean(
        (navigator as Navigator & { standalone?: boolean }).standalone
      );

    const dismissed =
      window.sessionStorage.getItem(DISMISS_SESSION_KEY) === "1";

    setIsAndroid(androidDevice);
    setIsIos(iosDevice);

    if (mobileDevice && !standalone && !dismissed) {
      setVisible(true);
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (mobileDevice && !standalone && !dismissed) {
        setVisible(true);
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);

    fetch("/api/app/apk-status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { available?: boolean; url?: string | null } | null) => {
        if (data?.available && data.url) {
          setApkAvailable(true);
          setApkUrl(data.url);
        }
      })
      .catch(() => {
        // Ignore APK probe failures
      });

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    };
  }, []);

  async function handleInstallPwa() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setVisible(false);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowManualSteps((prev) => !prev);
  }

  function handleDismiss() {
    window.sessionStorage.setItem(DISMISS_SESSION_KEY, "1");
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <aside
      aria-label="Mobile App Download Prompt"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-lg rounded-2xl border-2 border-emerald-800 bg-white p-4 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <BrandLogo size="sm" />
          <h2 className="mt-2 text-base font-bold text-stone-950">
            {apkAvailable
              ? "Download Android APK or Install App"
              : "Install CocoShell Pro on Your Phone"}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-stone-700">
            {apkAvailable
              ? "Install the app directly for full-screen access and stay signed in on your phone."
              : "Install CocoShell Pro directly to your home screen for full-screen access and stay signed in on your phone."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close mobile app prompt"
          className="min-h-[36px] min-w-[36px] rounded-lg border border-stone-300 px-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
        >
          ✕
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {apkAvailable && apkUrl ? (
          <a
            href={apkUrl}
            download="cocoshell-pro.apk"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
          >
            Download Android APK
          </a>
        ) : null}

        <button
          type="button"
          onClick={() => void handleInstallPwa()}
          className={
            apkAvailable
              ? "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-emerald-800 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-950 transition hover:bg-emerald-100"
              : "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
          }
        >
          {deferredPrompt ? "Install App Now" : "How to Install App"}
        </button>
      </div>

      {!apkAvailable && isAndroid ? (
        <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
          Direct <code>.apk</code> file is not hosted yet (place compiled APK at{" "}
          <code>public/downloads/cocoshell-pro.apk</code> or set{" "}
          <code>NEXT_PUBLIC_APK_DOWNLOAD_URL</code>). You can install the
          standalone mobile app right now using{" "}
          <strong>Install App Now</strong> / Chrome{" "}
          <strong>⋮ → Install app</strong>.
        </p>
      ) : null}

      {showManualSteps ? (
        <p className="mt-2.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-[11px] text-stone-800">
          {isIos
            ? 'In Safari, tap the Share button (□↑) and choose "Add to Home Screen".'
            : 'In mobile Chrome, tap the ⋮ menu (top right) and select "Install app" or "Add to Home screen".'}
        </p>
      ) : null}
    </aside>
  );
}
