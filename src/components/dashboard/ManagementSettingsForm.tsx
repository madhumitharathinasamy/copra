"use client";

import { useActionState } from "react";
import {
  updateManagementSettingsAction,
  type ActionFeedbackState,
} from "@/app/dashboard/actions";
import { tLabel } from "@/lib/i18n/copra-labels";
import type { ManagementSettings, PreferredLanguage } from "@/types/database";

const initialFeedback: ActionFeedbackState = {};

export function ManagementSettingsForm({
  settings,
  schemaNotice,
  language = "en",
}: {
  settings: ManagementSettings;
  schemaNotice?: string | null;
  language?: PreferredLanguage;
}) {
  const [state, formAction, isPending] = useActionState(
    updateManagementSettingsAction,
    initialFeedback
  );

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold tracking-tight text-stone-900">
        {tLabel(language, "Management Settings", "மேலாண்மை அமைப்புகள்")}
      </h1>
      <p className="mt-1 text-xs text-stone-600">
        {tLabel(
          language,
          "Operational workflows, lot/batch preferences, voice-entry & accessibility preferences, and processing rules for management and admin users.",
          "மேலாண்மை மற்றும் நிர்வாகப் பயனர்களுக்கான செயல்பாட்டு விதிகள், தொகுப்பு விருப்பங்கள் மற்றும் வெட்டுக் கூலி அமைப்புகள்."
        )}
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

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="lot_prefix"
              className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
            >
              {tLabel(language, "Lot / Batch Prefix", "தொகுப்பு முன்னொட்டு")}
            </label>
            <input
              id="lot_prefix"
              name="lot_prefix"
              type="text"
              required
              maxLength={16}
              defaultValue={settings.lot_prefix}
              className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
            />
          </div>

          <div>
            <label
              htmlFor="default_drying_hours"
              className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
            >
              {tLabel(
                language,
                "Default Drying Cycle (Hours)",
                "இயல்பு காய்ச்சல் நேரம் (மணி)"
              )}
            </label>
            <input
              id="default_drying_hours"
              name="default_drying_hours"
              type="number"
              min="0"
              max="720"
              required
              defaultValue={settings.default_drying_hours}
              className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
            />
          </div>

          <div>
            <label
              htmlFor="ice_cream_cutting_rate"
              className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
            >
              {tLabel(
                language,
                "Ice Cream Shell Cutting Rate (₹ / coconut)",
                "ஐஸ்கிரீம் ஓடு வெட்டும் கூலி (₹ / தேங்காய்)"
              )}
            </label>
            <input
              id="ice_cream_cutting_rate"
              name="ice_cream_cutting_rate"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              required
              defaultValue={settings.ice_cream_cutting_rate}
              className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
            />
            <p className="mt-1 text-[11px] text-stone-600">
              {tLabel(
                language,
                "Charged to Your Total Spend for coconuts chosen for Ice Cream Shell Making (default ₹1.05).",
                "ஐஸ்கிரீம் ஓடு தயாரிப்புக்கு தேர்ந்தெடுக்கப்பட்ட தேங்காய்களுக்கான வெட்டுக் கூலி (இயல்பு ₹1.05)."
              )}
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Lot &amp; Workflow Controls
          </p>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="auto_batch_numbering"
              defaultChecked={settings.auto_batch_numbering}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700"
            />
            <span className="text-stone-800">
              Auto-generate sequential batch numbers for incoming lots
            </span>
          </label>

          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="require_moisture_check"
              defaultChecked={settings.require_moisture_check}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700"
            />
            <span className="text-stone-800">
              Require moisture % reading before moving lots to processed
            </span>
          </label>
        </div>

        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Voice-Entry &amp; Accessibility Preferences
          </p>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="voice_entry_enabled"
              defaultChecked={settings.voice_entry_enabled}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700"
            />
            <span className="text-stone-800">
              Enable hands-free voice-entry prompts on yard intake forms
            </span>
          </label>

          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="high_contrast_mode"
              defaultChecked={settings.high_contrast_mode}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700"
            />
            <span className="text-stone-800">
              High-contrast outdoor yard display mode
            </span>
          </label>

          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="large_touch_targets"
              defaultChecked={settings.large_touch_targets}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700"
            />
            <span className="text-stone-800">
              Large touch targets for tablet / mobile floor entry
            </span>
          </label>
        </div>

        <div>
          <label
            htmlFor="processing_rules"
            className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
          >
            Processing &amp; Grading Rules
          </label>
          <textarea
            id="processing_rules"
            name="processing_rules"
            rows={4}
            defaultValue={settings.processing_rules ?? ""}
            placeholder="Kiln temperature thresholds, grade sorting steps, shell separation rules..."
            className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
        >
          {isPending
            ? tLabel(language, "Saving Preferences...", "சேமிக்கிறது...")
            : tLabel(
                language,
                "Save Management Settings",
                "மேலாண்மை அமைப்புகளை சேமி"
              )}
        </button>
      </form>
    </section>
  );
}
