"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

type SensitiveValue = Uint8Array | ArrayBuffer | CryptoKey | string | unknown;

interface SensitiveStateContextValue {
  setSensitiveValue: (key: string, value: SensitiveValue) => void;
  getSensitiveValue: <T = SensitiveValue>(key: string) => T | undefined;
  registerCleanup: (cleanup: () => void) => () => void;
  clearAllSensitiveState: () => void;
}

const SENSITIVE_STATE_CTX_KEY = Symbol.for("copra.SensitiveStateContext");

type SensitiveStateContextType = ReturnType<
  typeof createContext<SensitiveStateContextValue | null>
>;

const globalForSensitiveCtx = globalThis as typeof globalThis & {
  [SENSITIVE_STATE_CTX_KEY]?: SensitiveStateContextType;
};

const SensitiveStateContext: SensitiveStateContextType =
  globalForSensitiveCtx[SENSITIVE_STATE_CTX_KEY] ??
  (globalForSensitiveCtx[SENSITIVE_STATE_CTX_KEY] =
    createContext<SensitiveStateContextValue | null>(null));

function zeroBuffer(value: SensitiveValue) {
  if (value instanceof Uint8Array) {
    value.fill(0);
  } else if (value instanceof ArrayBuffer) {
    new Uint8Array(value).fill(0);
  }
}

export function SensitiveStateProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<Map<string, SensitiveValue>>(new Map());
  const cleanupsRef = useRef<Set<() => void>>(new Set());

  const setSensitiveValue = useCallback(
    (key: string, value: SensitiveValue) => {
      const existing = storeRef.current.get(key);
      if (existing && existing !== value) {
        zeroBuffer(existing);
      }
      storeRef.current.set(key, value);
    },
    []
  );

  const getSensitiveValue = useCallback(<T = SensitiveValue>(key: string) => {
    return storeRef.current.get(key) as T | undefined;
  }, []);

  const registerCleanup = useCallback((cleanup: () => void) => {
    cleanupsRef.current.add(cleanup);
    return () => {
      cleanupsRef.current.delete(cleanup);
    };
  }, []);

  const clearAllSensitiveState = useCallback(() => {
    for (const value of storeRef.current.values()) {
      zeroBuffer(value);
    }
    storeRef.current.clear();

    for (const cleanup of cleanupsRef.current) {
      try {
        cleanup();
      } catch {
        // Continue wiping remaining sensitive state even if one handler fails.
      }
    }

    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.clear();
      } catch {
        // Ignore storage errors in restricted browser contexts.
      }

      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const storageKey = window.localStorage.key(i);
          if (
            storageKey &&
            (storageKey.startsWith("sb-") ||
              storageKey.startsWith("copra-") ||
              storageKey.startsWith("cocoshell-"))
          ) {
            keysToRemove.push(storageKey);
          }
        }
        keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      } catch {
        // Ignore storage errors in restricted browser contexts.
      }
    }
  }, []);

  const value = useMemo(
    () => ({
      setSensitiveValue,
      getSensitiveValue,
      registerCleanup,
      clearAllSensitiveState,
    }),
    [
      setSensitiveValue,
      getSensitiveValue,
      registerCleanup,
      clearAllSensitiveState,
    ]
  );

  return (
    <SensitiveStateContext.Provider value={value}>
      {children}
    </SensitiveStateContext.Provider>
  );
}

export function useSensitiveState() {
  const ctx = useContext(SensitiveStateContext);
  if (!ctx) {
    throw new Error(
      "useSensitiveState must be used within a SensitiveStateProvider."
    );
  }
  return ctx;
}
