"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import {
  createIncomingLotAction,
  deleteIncomingLotAction,
  updateIncomingLotAction,
  type ActionFeedbackState,
} from "@/app/dashboard/actions";
import { getTodayIsoDate } from "@/lib/lots/dates";
import type { ParsedVoiceLot } from "@/lib/lots/voice-parser";
import { IncomingCoconutSummaryTable } from "@/components/dashboard/IncomingCoconutSummaryTable";
import { CopraLotCardsGrid } from "@/components/dashboard/CopraLotCardsGrid";
import { VoiceLotEntry } from "@/components/dashboard/VoiceLotEntry";
import type {
  CopraMakingBatch,
  IncomingLot,
  LotStatus,
  PreferredLanguage,
  ProfileRole,
} from "@/types/database";

const initialFeedback: ActionFeedbackState = {};

function DeleteLotButton({
  lotId,
  supplierName,
  deliveryDate,
  largeTouchTargets,
}: {
  lotId: number;
  supplierName: string;
  deliveryDate: string;
  largeTouchTargets: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    deleteIncomingLotAction,
    initialFeedback
  );

  return (
    <form action={formAction} className="inline-flex flex-col items-end">
      <input type="hidden" name="lot_id" value={lotId} />
      <button
        type="submit"
        disabled={isPending}
        aria-label={`Delete lot for ${supplierName} on ${deliveryDate}`}
        className={`rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-800 transition hover:bg-red-100 disabled:opacity-60 ${
          largeTouchTargets ? "min-h-[44px]" : "min-h-[36px]"
        }`}
      >
        {isPending ? "..." : "Delete"}
      </button>
      {state.error ? (
        <span className="mt-1 text-[11px] text-red-700">{state.error}</span>
      ) : null}
    </form>
  );
}

export function IncomingLotsView({
  lots,
  role,
  schemaNotice,
  voiceEntryEnabled = false,
  highContrastMode = false,
  largeTouchTargets = true,
  preferredLanguage = "en",
  completedLotIds = [],
  copraBatches = [],
}: {
  lots: IncomingLot[];
  role: ProfileRole;
  schemaNotice?: string | null;
  voiceEntryEnabled?: boolean;
  highContrastMode?: boolean;
  largeTouchTargets?: boolean;
  preferredLanguage?: PreferredLanguage;
  completedLotIds?: number[];
  copraBatches?: CopraMakingBatch[];
}) {
  const [createState, createAction, isCreating] = useActionState(
    createIncomingLotAction,
    initialFeedback
  );
  const [updateState, updateAction, isUpdating] = useActionState(
    updateIncomingLotAction,
    initialFeedback
  );

  const [editingLotId, setEditingLotId] = useState<number | null>(null);
  const [deliveryDate, setDeliveryDate] = useState<string>(getTodayIsoDate);
  const [supplierName, setSupplierName] = useState("");
  const [coconutCount, setCoconutCount] = useState("0");
  const [coconutWeightKg, setCoconutWeightKg] = useState("");
  const [coconutMarketPrice, setCoconutMarketPrice] = useState("");
  const [lotStatus, setLotStatus] = useState<LotStatus>("received");
  const [notes, setNotes] = useState("");

  // Voice-entry confirmation workflow state
  const [voicePopulated, setVoicePopulated] = useState(false);
  const [voiceConfirmed, setVoiceConfirmed] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const isReadOnly = role === "father";
  const canOpenCopraMaking = role === "admin" || role === "management";
  const completedSet = new Set(completedLotIds);
  const activeCopraLots = lots.filter((l) => !completedSet.has(l.id));
  const batchesByLotId: Record<number, CopraMakingBatch> = {};
  for (const batch of copraBatches) {
    batchesByLotId[batch.lot_id] = batch;
  }
  const isEditing = editingLotId !== null;
  const activeState = isEditing ? updateState : createState;
  const activeAction = isEditing ? updateAction : createAction;
  const isSubmitting = isEditing ? isUpdating : isCreating;

  const inputTouchClass = largeTouchTargets
    ? "min-h-[48px] px-3.5 py-2.5 text-base"
    : "min-h-[44px] px-3 py-2 text-sm";
  const btnTouchClass = largeTouchTargets
    ? "min-h-[48px] px-5 py-3 text-sm"
    : "min-h-[44px] px-4 py-2.5 text-sm";
  const cardClass = highContrastMode
    ? "rounded-2xl border-2 border-stone-900 bg-white p-5 shadow-sm sm:p-6"
    : "rounded-2xl border border-stone-300 bg-white p-5 shadow-sm sm:p-6";

  function clearForm() {
    setEditingLotId(null);
    setDeliveryDate(getTodayIsoDate());
    setSupplierName("");
    setCoconutCount("0");
    setCoconutWeightKg("");
    setCoconutMarketPrice("");
    setLotStatus("received");
    setNotes("");
    setVoicePopulated(false);
    setVoiceConfirmed(false);
    setVoiceTranscript("");
  }

  function startEditing(lot: IncomingLot) {
    setEditingLotId(lot.id);
    setDeliveryDate(lot.delivery_date || getTodayIsoDate());
    setSupplierName(lot.supplier_name);
    setCoconutCount(String(lot.coconut_count));
    setCoconutWeightKg(
      lot.coconut_weight_kg !== null && lot.coconut_weight_kg !== undefined
        ? String(lot.coconut_weight_kg)
        : ""
    );
    setCoconutMarketPrice(
      lot.coconut_market_price !== null &&
        lot.coconut_market_price !== undefined
        ? String(lot.coconut_market_price)
        : ""
    );
    setLotStatus(lot.lot_status);
    setNotes(lot.notes ?? "");
    setVoicePopulated(false);
    setVoiceConfirmed(false);
    setLiveAnnouncement(
      `Editing incoming lot for ${lot.supplier_name} (${lot.delivery_date}).`
    );
  }

  function handleApplyParsedVoice(parsed: ParsedVoiceLot, transcript: string) {
    if (parsed.supplierName) {
      setSupplierName(parsed.supplierName);
    }
    if (parsed.coconutCount) {
      setCoconutCount(parsed.coconutCount);
    }
    setCoconutWeightKg(parsed.coconutWeightKg);
    setVoiceTranscript(transcript);
    setVoicePopulated(true);
    setVoiceConfirmed(false);
  }

  useEffect(() => {
    if (createState.success) {
      setLiveAnnouncement(createState.success);
      clearForm();
    }
  }, [createState.success]);

  useEffect(() => {
    if (updateState.success) {
      setLiveAnnouncement(updateState.success);
      clearForm();
    }
  }, [updateState.success]);

  return (
    <div className="space-y-6">
      {/* Assertive screen-reader announcement region for voice parsing & save status */}
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {schemaNotice ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-950"
        >
          {schemaNotice}
        </div>
      ) : null}

      {!isReadOnly ? (
        <VoiceLotEntry
          defaultEnabled={voiceEntryEnabled}
          highContrast={highContrastMode}
          largeTouchTargets={largeTouchTargets}
          preferredLanguage={preferredLanguage}
          onApplyParsed={handleApplyParsedVoice}
          onAnnouncement={setLiveAnnouncement}
        />
      ) : null}

      <IncomingCoconutSummaryTable
        records={lots}
        highContrastMode={highContrastMode}
      />

      {canOpenCopraMaking ? (
        <section aria-labelledby="copra-lot-cards-heading" className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="copra-lot-cards-heading"
                className="text-lg font-bold tracking-tight text-stone-950"
              >
                Copra Making Lot Cards
              </h2>
              <p className="mt-1 text-xs text-stone-700">
                Click any incoming lot card to open it directly in the Copra
                Making calculator.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/ice-cream-shell"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-600 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100"
              >
                Ice Cream Shell Making →
              </Link>
              <Link
                href="/dashboard/copra-making"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              >
                Open Copra Making →
              </Link>
            </div>
          </div>

          <CopraLotCardsGrid
            lots={activeCopraLots}
            batchesByLotId={batchesByLotId}
            section="copra"
            language={preferredLanguage}
            emptyMessage="No active incoming lots pending Copra Making. Completed or Ice Cream Shell lots are in their respective sections."
          />
        </section>
      ) : null}

      <section aria-labelledby="incoming-lots-heading" className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1
              id="incoming-lots-heading"
              className="text-xl font-bold tracking-tight text-stone-950"
            >
              Incoming Lots
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              {isReadOnly
                ? "Executive read-only view of incoming coconut and copra lots."
                : "Track incoming coconut deliveries, optional coconut weight, and market price."}
            </p>
          </div>
          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-800">
            {lots.length} {lots.length === 1 ? "lot" : "lots"}
          </span>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-stone-300">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-stone-100 text-xs uppercase tracking-wide text-stone-700">
              <tr>
                <th scope="col" className="px-4 py-3 font-bold">
                  Date
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  Owner / Supplier
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  Coconuts
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  Weight of Coconut
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  Market Price
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  Notes
                </th>
                {!isReadOnly ? (
                  <th scope="col" className="px-4 py-3 text-right font-bold">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {lots.length === 0 ? (
                <tr>
                  <td
                    colSpan={isReadOnly ? 7 : 8}
                    className="px-4 py-6 text-center text-sm text-stone-600"
                  >
                    No incoming lots recorded yet.
                  </td>
                </tr>
              ) : (
                lots.map((lot) => (
                  <tr key={lot.id} className="border-t border-stone-200">
                    <td className="px-4 py-3 font-mono text-xs text-stone-800">
                      {lot.delivery_date}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-stone-900">
                      {lot.supplier_name}
                    </td>
                    <td className="px-4 py-3 text-sm text-stone-900">
                      {lot.coconut_count}
                    </td>
                    <td className="px-4 py-3 text-sm text-stone-900">
                      {lot.coconut_weight_kg !== null &&
                      lot.coconut_weight_kg !== undefined ? (
                        `${lot.coconut_weight_kg} kg`
                      ) : (
                        <span className="text-stone-500">Pending</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-stone-900">
                      {lot.coconut_market_price !== null &&
                      lot.coconut_market_price !== undefined ? (
                        `₹${lot.coconut_market_price}/kg`
                      ) : (
                        <span className="text-stone-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold capitalize text-emerald-900">
                        {lot.lot_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-700">
                      {lot.notes ?? "—"}
                    </td>
                    {!isReadOnly ? (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditing(lot)}
                            aria-label={`Edit lot for ${lot.supplier_name} on ${lot.delivery_date}`}
                            className={`rounded-lg border border-stone-400 bg-white px-3 text-xs font-bold text-stone-900 transition hover:bg-stone-100 ${
                              largeTouchTargets
                                ? "min-h-[44px]"
                                : "min-h-[36px]"
                            }`}
                          >
                            Edit
                          </button>
                          <DeleteLotButton
                            lotId={lot.id}
                            supplierName={lot.supplier_name}
                            deliveryDate={lot.delivery_date}
                            largeTouchTargets={largeTouchTargets}
                          />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {!isReadOnly ? (
        <section aria-labelledby="lot-form-heading" className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="lot-form-heading"
              className="text-lg font-bold text-stone-950"
            >
              {isEditing ? "Edit Incoming Lot" : "Log Incoming Lot"}
            </h2>
            {isEditing ? (
              <button
                type="button"
                onClick={clearForm}
                className="min-h-[44px] rounded-xl border border-stone-400 bg-white px-3.5 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
              >
                Cancel Edit
              </button>
            ) : null}
          </div>

          <form action={activeAction} className="mt-4 space-y-5">
            {isEditing ? (
              <input type="hidden" name="lot_id" value={editingLotId} />
            ) : null}

            {activeState.error ? (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
              >
                {activeState.error}
              </div>
            ) : null}
            {activeState.success ? (
              <div
                role="status"
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
              >
                {activeState.success}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="delivery_date"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Delivery Date
                </label>
                <input
                  id="delivery_date"
                  name="delivery_date"
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier_name"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Coconut Owner Name
                </label>
                <input
                  id="supplier_name"
                  name="supplier_name"
                  type="text"
                  required
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Owner / supplier name"
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="coconut_count"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Number of Coconuts
                </label>
                <input
                  id="coconut_count"
                  name="coconut_count"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  required
                  value={coconutCount}
                  onChange={(e) => setCoconutCount(e.target.value)}
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="coconut_weight_kg"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Weight of Coconut (kg)
                </label>
                <input
                  id="coconut_weight_kg"
                  name="coconut_weight_kg"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={coconutWeightKg}
                  onChange={(e) => setCoconutWeightKg(e.target.value)}
                  placeholder="Optional (e.g. 4500)"
                  aria-describedby="weight-optional-hint"
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
                <p
                  id="weight-optional-hint"
                  className="mt-1 text-xs text-stone-700"
                >
                  Optional — leave blank if not weighed yet.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="coconut_market_price"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Coconut Market Price (₹ / kg)
                </label>
                <input
                  id="coconut_market_price"
                  name="coconut_market_price"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={coconutMarketPrice}
                  onChange={(e) => setCoconutMarketPrice(e.target.value)}
                  placeholder="Optional (e.g. 32)"
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="lot_status"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Lot Status
                </label>
                <select
                  id="lot_status"
                  name="lot_status"
                  value={lotStatus}
                  onChange={(e) => setLotStatus(e.target.value as LotStatus)}
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                >
                  <option value="received">received</option>
                  <option value="drying">drying</option>
                  <option value="processed">processed</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="notes"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Notes
                </label>
                <input
                  id="notes"
                  name="notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional intake notes"
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
              </div>
            </div>

            {/* Voice-populated Confirmation Step Before Saving */}
            {voicePopulated ? (
              <div
                role="region"
                aria-labelledby="voice-confirm-heading"
                className="space-y-3 rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-sm text-stone-950"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="voice-confirm-heading" className="font-bold">
                    Confirm Voice-Populated Details Before Saving
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setVoicePopulated(false);
                      setVoiceConfirmed(false);
                    }}
                    className="min-h-[40px] rounded-lg border border-stone-400 bg-white px-3 py-1.5 text-xs font-bold text-stone-900 hover:bg-stone-100"
                  >
                    Dismiss Voice Flag
                  </button>
                </div>

                {voiceTranscript ? (
                  <p className="text-xs text-stone-800">
                    Heard: <span className="italic">&ldquo;{voiceTranscript}&rdquo;</span>
                  </p>
                ) : null}

                <dl className="grid gap-2 rounded-lg border border-amber-300 bg-white p-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="font-bold text-stone-600">Owner</dt>
                    <dd className="font-semibold text-stone-950">
                      {supplierName || "Missing"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold text-stone-600">Coconuts</dt>
                    <dd className="font-semibold text-stone-950">
                      {coconutCount || "0"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold text-stone-600">Weight</dt>
                    <dd className="font-semibold text-stone-950">
                      {coconutWeightKg ? `${coconutWeightKg} kg` : "Optional / Pending"}
                    </dd>
                  </div>
                </dl>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={voiceConfirmed}
                    onChange={(e) => setVoiceConfirmed(e.target.checked)}
                    className="h-5 w-5 rounded border-stone-500 text-emerald-700"
                  />
                  <span className="font-semibold text-stone-950">
                    I confirm these spoken details are accurate.
                  </span>
                </label>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting || (voicePopulated && !voiceConfirmed)}
              className={`w-full rounded-xl bg-emerald-800 font-bold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto ${btnTouchClass}`}
            >
              {isSubmitting
                ? isEditing
                  ? "Updating Lot..."
                  : "Saving Lot..."
                : voicePopulated
                  ? isEditing
                    ? "Confirm & Update Lot"
                    : "Confirm & Save Lot"
                  : isEditing
                    ? "Update Incoming Lot"
                    : "Add Incoming Lot"}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
