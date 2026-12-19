"use client";

import { useEffect, useState } from "react";
import {
  enrollDeviceBiometric,
  fetchBiometricChallenge,
  isPlatformBiometricSupported,
} from "@/lib/security/biometric-client";

interface CredentialRow {
  id: number;
  credential_id: string;
  device_label: string;
  last_used_at: string | null;
  created_at: string;
}

export function BiometricSettingsCard({ isTamil }: { isTamil: boolean }) {
  const [supported, setSupported] = useState(false);
  const [credentials, setCredentials] = useState<CredentialRow[]>([]);
  const [deviceLabel, setDeviceLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function refreshCredentials() {
    setLoading(true);
    try {
      const data = await fetchBiometricChallenge();
      setCredentials(data.credentials);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load biometric devices."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    isPlatformBiometricSupported().then(setSupported);
    void refreshCredentials();
  }, []);

  async function handleAddDevice() {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const result = await enrollDeviceBiometric(deviceLabel || undefined);
      setDeviceLabel("");
      setSuccessMsg(result.success);
      await refreshCredentials();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to register fingerprint on this device."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveDevice(id: number) {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(`/api/auth/biometric/register?id=${id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? "Failed to remove device.");
      }
      setSuccessMsg(
        isTamil ? "கைரேகை நீக்கப்பட்டது." : "Device fingerprint removed."
      );
      await refreshCredentials();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to remove device."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-stone-900">
        {isTamil
          ? "கைரேகை / பயோமெட்ரிக் பூட்டு"
          : "Fingerprint / Biometric App Lock"}
      </h2>
      <p className="mt-1 text-xs text-stone-600">
        {isTamil
          ? "மீண்டும் உள்நுழையாமல் கைரேகை மூலம் பயன்பாட்டைத் திறக்க உங்கள் மொபைல் கைரேகையைப் பதிவு செய்யவும்."
          : "Register your mobile or device fingerprint so reopening the app prompts you to scan your finger instead of re-entering your login credentials."}
      </p>

      {errorMsg ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          {errorMsg}
        </div>
      ) : null}
      {successMsg ? (
        <div
          role="status"
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800"
        >
          {successMsg}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label
            htmlFor="biometric_device_label"
            className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
          >
            {isTamil ? "சாதன பெயர் (விருப்பம்)" : "Device Name (Optional)"}
          </label>
          <input
            id="biometric_device_label"
            type="text"
            value={deviceLabel}
            onChange={(e) => setDeviceLabel(e.target.value)}
            placeholder="e.g. Redmi Note / Office Phone"
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
          />
        </div>
        <button
          type="button"
          disabled={!supported || busy}
          onClick={() => void handleAddDevice()}
          className="min-h-[44px] rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900 disabled:opacity-50"
        >
          {busy
            ? isTamil
              ? "பதிவு செய்கிறது..."
              : "Scanning..."
            : isTamil
              ? "இந்த சாதன கைரேகையைச் சேர்க்கவும்"
              : "Register This Device Fingerprint"}
        </button>
      </div>

      {!supported ? (
        <p className="mt-2 text-xs text-amber-800">
          {isTamil
            ? "இந்த உலாவியில் கைரேகை / பயோமெட்ரிக் ஆதரவு கிடைக்கவில்லை."
            : "Platform biometric hardware was not detected in this browser."}
        </p>
      ) : null}

      <div className="mt-4">
        <h3 className="text-xs font-bold uppercase tracking-wide text-stone-600">
          {isTamil ? "பதிவு செய்யப்பட்ட சாதனங்கள்" : "Registered Devices"} (
          {credentials.length})
        </h3>
        {loading ? (
          <p className="mt-2 text-xs text-stone-500">Loading...</p>
        ) : credentials.length === 0 ? (
          <p className="mt-2 text-xs text-stone-500">
            {isTamil
              ? "கைரேகை இன்னும் பதிவு செய்யப்படவில்லை."
              : "No fingerprint registered yet."}
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {credentials.map((cred) => (
              <li
                key={cred.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-stone-900">
                    {cred.device_label}
                  </p>
                  <p className="font-mono text-[11px] text-stone-600">
                    Added: {cred.created_at.slice(0, 10)}
                    {cred.last_used_at
                      ? ` · Last scan: ${cred.last_used_at.slice(0, 16).replace("T", " ")}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRemoveDevice(cred.id)}
                  className="min-h-[36px] rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-800 hover:bg-red-100 disabled:opacity-50"
                >
                  {isTamil ? "நீக்கு" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
