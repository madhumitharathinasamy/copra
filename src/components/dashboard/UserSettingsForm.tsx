"use client";

import { useActionState, useState } from "react";
import {
  updateUserSettingsAction,
  type ActionFeedbackState,
} from "@/app/dashboard/actions";
import { useSensitiveState } from "@/lib/security/sensitive-state";
import { BiometricSettingsCard } from "@/components/dashboard/BiometricSettingsCard";
import type { PreferredLanguage, Profile, UserSettings } from "@/types/database";

const initialFeedback: ActionFeedbackState = {};

export function UserSettingsForm({
  profile,
  settings,
  schemaNotice,
}: {
  profile: Profile;
  settings: UserSettings;
  schemaNotice?: string | null;
}) {
  const { clearAllSensitiveState } = useSensitiveState();
  const [state, formAction, isPending] = useActionState(
    updateUserSettingsAction,
    initialFeedback
  );
  const [language, setLanguage] = useState<PreferredLanguage>(
    settings.preferred_language
  );
  const [wipedNotice, setWipedNotice] = useState<string | null>(null);

  const isTamil = language === "ta";

  function handleWipeMemoryKeys() {
    clearAllSensitiveState();
    setWipedNotice(
      isTamil
        ? "நினைவகத்தில் உள்ள பாதுகாப்பு விசைகள் அழிக்கப்பட்டன."
        : "In-memory decrypted keys and sensitive session caches wiped."
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold tracking-tight text-stone-900">
        {isTamil ? "பயனர் அமைப்புகள் · User Settings" : "User Settings"}
      </h1>
      <p className="mt-1 text-xs text-stone-600">
        {isTamil
          ? "உங்கள் சுயவிவரம், மொழி (English / தமிழ்), மற்றும் தனிப்பட்ட பாதுகாப்பு விருப்பங்களை நிர்வகிக்கவும்."
          : "Manage your own profile details, English / தமிழ் language toggle, and personal session/vault preferences."}
      </p>

      {schemaNotice ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {schemaNotice}
        </div>
      ) : null}

      <form action={formAction} className="mt-6 space-y-5">
        {state.error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
            {state.error}
          </div>
        ) : null}
        {state.success ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900">
            {state.success}
          </div>
        ) : null}

        <div className="grid gap-4 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-2">
          <div>
            <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Username
            </span>
            <p className="mt-1 font-mono text-stone-900">
              {profile.username ? `@${profile.username}` : "—"}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Email
            </span>
            <p className="mt-1 font-mono text-stone-900">{profile.email}</p>
          </div>
          <div>
            <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Assigned Role
            </span>
            <p className="mt-1 font-semibold uppercase text-stone-900">
              {profile.role ?? "—"}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Approval Status
            </span>
            <p className="mt-1 font-semibold capitalize text-emerald-700">
              {profile.status}
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="full_name"
            className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
          >
            {isTamil ? "முழு பெயர் (Full Name)" : "Full Name"}
          </label>
          <input
            id="full_name"
            name="full_name"
            type="text"
            defaultValue={profile.full_name ?? ""}
            placeholder="Your display name"
            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
          />
        </div>

        {/* Language Toggle: English / தமிழ் */}
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wide text-stone-700">
            {isTamil ? "மொழி (Language)" : "Preferred Language"}
          </span>
          <input type="hidden" name="preferred_language" value={language} />
          <div className="mt-2 inline-flex rounded-xl border border-stone-300 bg-stone-50 p-1">
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={
                language === "en"
                  ? "rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white"
                  : "rounded-lg px-4 py-1.5 text-xs font-medium text-stone-700 hover:bg-white"
              }
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage("ta")}
              className={
                language === "ta"
                  ? "rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white"
                  : "rounded-lg px-4 py-1.5 text-xs font-medium text-stone-700 hover:bg-white"
              }
            >
              தமிழ்
            </button>
          </div>
        </div>

        {/* Personal Session / Vault Preferences */}
        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            {isTamil
              ? "அமர்வு & பெட்டக விருப்பங்கள் (Session & Vault)"
              : "Personal Session & Vault Preferences"}
          </p>

          <div>
            <label
              htmlFor="auto_lock_minutes"
              className="block text-xs font-medium text-stone-700"
            >
              {isTamil
                ? "செயலற்ற நிலையில் பூட்டும் நேரம் (நிமிடங்கள்)"
                : "Auto-lock vault after idle (minutes)"}
            </label>
            <input
              id="auto_lock_minutes"
              name="auto_lock_minutes"
              type="number"
              min="1"
              max="240"
              required
              defaultValue={settings.auto_lock_minutes}
              className="mt-1 w-32 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900"
            />
          </div>

          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="wipe_keys_on_idle"
              defaultChecked={settings.wipe_keys_on_idle}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700"
            />
            <span className="text-stone-800">
              {isTamil
                ? "செயலற்ற நேரத்தில் அல்லது வெளியேறும்போது விசைகளை அழிக்கவும்"
                : "Wipe decrypted encryption keys from memory on idle or sign out"}
            </span>
          </label>

          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="compact_density"
              defaultChecked={settings.compact_density}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700"
            />
            <span className="text-stone-800">
              {isTamil
                ? "சுருக்கமான அட்டவணை காட்சி"
                : "Use compact table density in workspace views"}
            </span>
          </label>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleWipeMemoryKeys}
              className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-100"
            >
              {isTamil
                ? "நினைவக விசைகளை இப்போது அழி"
                : "Wipe In-Memory Keys Now"}
            </button>
            {wipedNotice ? (
              <p className="mt-1.5 text-xs text-emerald-700">{wipedNotice}</p>
            ) : null}
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
        >
          {isPending
            ? "Saving..."
            : isTamil
              ? "விருப்பங்களை சேமி"
              : "Save User Settings"}
        </button>
      </form>
    </section>

      <BiometricSettingsCard isTamil={isTamil} />
    </div>
  );
}
