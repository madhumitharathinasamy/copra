"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSensitiveState } from "@/lib/security/sensitive-state";

interface VaultSessionState {
  dek: CryptoKey | null;
  keyVersion: number | null;
  unlockedAt: number | null;
}

interface VaultContextValue {
  dek: CryptoKey | null;
  keyVersion: number | null;
  isUnlocked: boolean;
  unlockedAt: number | null;
  setUnlockedSession: (dek: CryptoKey, keyVersion: number) => void;
  lockVault: () => void;
  configureIdlePolicy: (autoLockMinutes: number, wipeKeysOnIdle: boolean) => void;
}

const VAULT_CTX_KEY = Symbol.for("copra.VaultContext");

type VaultContextType = ReturnType<
  typeof createContext<VaultContextValue | null>
>;

const globalForVaultCtx = globalThis as typeof globalThis & {
  [VAULT_CTX_KEY]?: VaultContextType;
};

const VaultContext: VaultContextType =
  globalForVaultCtx[VAULT_CTX_KEY] ??
  (globalForVaultCtx[VAULT_CTX_KEY] = createContext<VaultContextValue | null>(
    null
  ));

export function VaultProvider({ children }: { children: ReactNode }) {
  const { registerCleanup, clearAllSensitiveState } = useSensitiveState();
  const [session, setSession] = useState<VaultSessionState>({
    dek: null,
    keyVersion: null,
    unlockedAt: null,
  });

  const [idleConfig, setIdleConfig] = useState({
    autoLockMinutes: 15,
    wipeKeysOnIdle: true,
  });

  const lastActivityRef = useRef<number>(Date.now());

  const lockVault = useCallback(() => {
    setSession({
      dek: null,
      keyVersion: null,
      unlockedAt: null,
    });
  }, []);

  const setUnlockedSession = useCallback(
    (dek: CryptoKey, keyVersion: number) => {
      lastActivityRef.current = Date.now();
      setSession({
        dek,
        keyVersion,
        unlockedAt: Date.now(),
      });
    },
    []
  );

  const configureIdlePolicy = useCallback(
    (autoLockMinutes: number, wipeKeysOnIdle: boolean) => {
      setIdleConfig((prev) => {
        if (
          prev.autoLockMinutes === autoLockMinutes &&
          prev.wipeKeysOnIdle === wipeKeysOnIdle
        ) {
          return prev;
        }
        return { autoLockMinutes, wipeKeysOnIdle };
      });
    },
    []
  );

  // Register with SensitiveStateProvider so Sign Out and User Settings wipe clear the unlocked DEK immediately.
  useEffect(() => {
    return registerCleanup(lockVault);
  }, [registerCleanup, lockVault]);

  // Enforce idle auto-lock when unlocked and wipeKeysOnIdle is active.
  useEffect(() => {
    if (!session.dek || !idleConfig.wipeKeysOnIdle) return;

    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };

    window.addEventListener("pointerdown", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity, { passive: true });

    const timeoutMs = Math.max(1, idleConfig.autoLockMinutes) * 60_000;
    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        clearAllSensitiveState();
      }
    }, 15_000);

    return () => {
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.clearInterval(interval);
    };
  }, [
    session.dek,
    idleConfig.autoLockMinutes,
    idleConfig.wipeKeysOnIdle,
    clearAllSensitiveState,
  ]);

  const value = useMemo<VaultContextValue>(
    () => ({
      dek: session.dek,
      keyVersion: session.keyVersion,
      isUnlocked: Boolean(session.dek),
      unlockedAt: session.unlockedAt,
      setUnlockedSession,
      lockVault,
      configureIdlePolicy,
    }),
    [session, setUnlockedSession, lockVault, configureIdlePolicy]
  );

  return (
    <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error("useVault must be used within a VaultProvider.");
  }
  return ctx;
}
