"use client";

import { useActionState } from "react";
import {
  updateManagementSettingsAction,
  type ActionFeedbackState,
} from "@/app/dashboard/actions";
import type { ManagementSettings } from "@/types/database";

const initialFeedback: ActionFeedbackState = {};

export function ManagementSettingsForm({
  settings,
  schemaNotice,
}: {
  settings: ManagementSettings;
  schemaNotice?: string | null;
}) {
  const [state, formAction, isPending] = useActionState(
    updateManagementSettingsAction,
    initialFeedback
  );

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold tracking-tight text-stone-900">
        Management Settings
      </h1>
      <p className="mt-1 text-xs text-stone-600">
        Operational workflows, lot/batch preferences, voice-entry &amp;
        accessibility preferences, and processing rules for{" "}
        <code>management</code> and <code>admin</code> users.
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="lot_prefix"
              className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
            >
              Lot / Batch Prefix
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
              Default Drying Cycle (Hours)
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
          {isPending ? "Saving Preferences..." : "Save Management Settings"}
        </button>
      </form>
    </section>
  );
}
