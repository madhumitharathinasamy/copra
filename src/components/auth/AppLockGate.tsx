"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  enrollDeviceBiometric,
  isPlatformBiometricSupported,
  verifyDeviceBiometric,
} from "@/lib/security/biometric-client";
import { useSensitiveState } from "@/lib/security/sensitive-state";
import { tLabel } from "@/lib/i18n/copra-labels";
import type { PreferredLanguage } from "@/types/database";

const BIOMETRIC_SESSION_KEY = "copra_biometric_unlocked_user";

interface AppLockGateProps {
  userId: string;
  usernameLabel: string;
  hasRegisteredBiometrics: boolean;
  justSignedInWithPassword: boolean;
  language?: PreferredLanguage;
  children: ReactNode;
}

export function AppLockGate({
  userId,
  usernameLabel,
  hasRegisteredBiometrics,
  justSignedInWithPassword,
  language = "en",
  children,
}: AppLockGateProps) {
  const router = useRouter();
  const { clearAllSensitiveState } = useSensitiveState();

  const [hasBiometric, setHasBiometric] = useState(hasRegisteredBiometrics);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [checkedStorage, setCheckedStorage] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(
    !hasRegisteredBiometrics || justSignedInWithPassword
  );
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [promptDismissed, setPromptDismissed] = useState(false);

  useEffect(() => {
    setHasBiometric(hasRegisteredBiometrics);
  }, [hasRegisteredBiometrics]);

  useEffect(() => {
    let active = true;
    isPlatformBiometricSupported().then((supported) => {
      if (active) setBiometricSupported(supported);
    });

    if (justSignedInWithPassword) {
      try {
        window.sessionStorage.setItem(BIOMETRIC_SESSION_KEY, userId);
      } catch {
        // ignore storage restrictions
      }
      setIsUnlocked(true);
      setCheckedStorage(true);
      return;
    }

    if (!hasRegisteredBiometrics) {
      setIsUnlocked(true);
      setCheckedStorage(true);
      return;
    }

    try {
      const unlockedFor = window.sessionStorage.getItem(BIOMETRIC_SESSION_KEY);
      if (unlockedFor === userId) {
        setIsUnlocked(true);
      } else {
        setIsUnlocked(false);
      }
    } catch {
      setIsUnlocked(false);
    }
    setCheckedStorage(true);

    return () => {
      active = false;
    };
  }, [userId, hasRegisteredBiometrics, justSignedInWithPassword]);

  async function handleScanFingerprint() {
    if (isBusy) return;
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      await verifyDeviceBiometric();
      try {
        window.sessionStorage.setItem(BIOMETRIC_SESSION_KEY, userId);
      } catch {
        // ignore storage restrictions
      }
      setIsUnlocked(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Fingerprint verification failed. Try again or login with password."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function handleEnrollFingerprint() {
    if (isBusy) return;
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const result = await enrollDeviceBiometric();
      setHasBiometric(true);
      try {
        window.sessionStorage.setItem(BIOMETRIC_SESSION_KEY, userId);
      } catch {
        // ignore storage restrictions
      }
      setStatusMsg(result.success);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not enable fingerprint unlock on this device."
      );
    } finally {
      setIsBusy(false);
    }
  }

  function handleLockNow() {
    try {
      window.sessionStorage.removeItem(BIOMETRIC_SESSION_KEY);
    } catch {
      // ignore storage restrictions
    }
    setIsUnlocked(false);
    setErrorMsg(null);
    setStatusMsg(null);
  }

  async function handleUsePasswordLogin() {
    if (isBusy) return;
    setIsBusy(true);
    try {
      clearAllSensitiveState();
      await fetch("/auth/signout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      window.location.assign("/login");
    }
  }

  // Wait briefly on client storage check when biometrics are enrolled so protected content never flashes
  if (hasBiometric && !checkedStorage) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="rounded-2xl border border-stone-300 bg-white p-6 text-center text-sm font-semibold text-stone-700 shadow-sm">
          {tLabel(
            language,
            "Checking App Lock...",
            "பயன்பாட்டு பூட்டு சரிபார்க்கப்படுகிறது..."
          )}
        </div>
      </div>
    );
  }

  if (hasBiometric && !isUnlocked) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
        <section
          aria-labelledby="biometric-lock-heading"
          className="w-full max-w-md rounded-2xl border-2 border-emerald-800 bg-white p-6 shadow-lg sm:p-8"
        >
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">
            CocoShell Pro · App Lock
          </p>
          <h1
            id="biometric-lock-heading"
            className="mt-2 text-2xl font-bold tracking-tight text-stone-950"
          >
            {tLabel(
              language,
              "Scan Fingerprint or Login",
              "கைரேகை அல்லது உள்நுழைவு"
            )}
          </h1>
          <p className="mt-2 text-sm text-stone-700">
            {tLabel(
              language,
              `Signed in as @${usernameLabel}. Scan your fingerprint to enter without re-entering your login credentials.`,
              `@${usernameLabel} ஆக உள்நுழைந்துள்ளீர்கள். மீண்டும் கடவுச்சொல் இடாமல் நுழைய கைரேகையை ஸ்கேன் செய்யவும்.`
            )}
          </p>

          {errorMsg ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
            >
              {errorMsg}
            </div>
          ) : null}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleScanFingerprint()}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-base font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
            >
              {isBusy
                ? tLabel(
                    language,
                    "Waiting for Fingerprint...",
                    "கைரேகைக்காக காத்திருக்கிறது..."
                  )
                : tLabel(
                    language,
                    "Scan Fingerprint to Enter",
                    "உள்ளே செல்ல கைரேகை ஸ்கேன் செய்யவும்"
                  )}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleUsePasswordLogin()}
              className="min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-4 py-2.5 text-sm font-bold text-stone-900 transition hover:bg-stone-100 disabled:opacity-60"
            >
              {tLabel(
                language,
                "Login with Username / Password",
                "பயனர் பெயர் / கடவுச்சொல்லுடன் உள்நுழைக"
              )}
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!hasBiometric && biometricSupported && !promptDismissed ? (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-emerald-950">
                {tLabel(
                  language,
                  "Enable Fingerprint Unlock on This Device",
                  "இந்த சாதனத்தில் கைரேகை பூட்டை இயக்கவும்"
                )}
              </p>
              <p className="mt-0.5 text-xs text-emerald-900">
                {tLabel(
                  language,
                  "Next time you open the app, scan your finger to enter quickly without re-typing your password.",
                  "அடுத்த முறை பயன்பாட்டைத் திறக்கும்போது கடவுச்சொல் இல்லாமல் கைரேகையால் உள்ளே செல்லலாம்."
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleEnrollFingerprint()}
                className="min-h-[44px] rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
              >
                {isBusy
                  ? tLabel(language, "Setting up...", "அமைக்கிறது...")
                  : tLabel(
                      language,
                      "Enable Fingerprint Lock",
                      "கைரேகை பூட்டை இயக்கு"
                    )}
              </button>
              <button
                type="button"
                onClick={() => setPromptDismissed(true)}
                className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                {tLabel(language, "Later", "பின்னர்")}
              </button>
            </div>
          </div>
          {errorMsg ? (
            <p className="mt-2 text-xs font-medium text-red-800">{errorMsg}</p>
          ) : null}
        </div>
      ) : null}

      {hasBiometric ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs">
          <span className="font-semibold text-emerald-900">
            {tLabel(
              language,
              "Fingerprint App Lock Active",
              "கைரேகை பயன்பாட்டு பூட்டு இயக்கத்தில் உள்ளது"
            )}
            {statusMsg ? ` · ${statusMsg}` : ""}
          </span>
          <button
            type="button"
            onClick={handleLockNow}
            className="min-h-[36px] rounded-lg border border-stone-300 bg-stone-50 px-3 py-1 font-bold text-stone-900 hover:bg-stone-100"
          >
            {tLabel(language, "Lock App Now", "இப்போது பூட்டு")}
          </button>
        </div>
      ) : statusMsg ? (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-950">
          {statusMsg}
        </div>
      ) : null}

      {children}
    </div>
  );
}
