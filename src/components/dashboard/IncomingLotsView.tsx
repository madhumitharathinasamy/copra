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
import { CopraLotCardsGrid } from "@/components/dashboard/CopraLotCardsGrid";
import { VoiceLotEntry } from "@/components/dashboard/VoiceLotEntry";
import { tLabel } from "@/lib/i18n/copra-labels";
import { getLocalizedLotOwner, translateLotStatus } from "@/lib/i18n/localize";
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
  language,
}: {
  lotId: number;
  supplierName: string;
  deliveryDate: string;
  largeTouchTargets: boolean;
  language: PreferredLanguage;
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
        {isPending ? "..." : tLabel(language, "Delete", "நீக்கு")}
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
  const [supplierNameTa, setSupplierNameTa] = useState("");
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
    setSupplierNameTa("");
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
    setSupplierNameTa(lot.supplier_name_ta ?? "");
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

      {canOpenCopraMaking ? (
        <section aria-labelledby="copra-lot-cards-heading" className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="copra-lot-cards-heading"
                className="text-lg font-bold tracking-tight text-stone-950"
              >
                {tLabel(
                  preferredLanguage,
                  "Copra Making Lot Cards",
                  "கொப்பரை தயாரிப்பு தொகுப்பு அட்டைகள்"
                )}
              </h2>
              <p className="mt-1 text-xs text-stone-700">
                {tLabel(
                  preferredLanguage,
                  "Click any incoming lot card to open it directly in the Copra Making calculator.",
                  "கொப்பரை தயாரிப்பு கணக்கீட்டில் திறக்க எந்த தொகுப்பு அட்டையையும் கிளிக் செய்யவும்."
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/ice-cream-shell"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-600 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100"
              >
                {tLabel(
                  preferredLanguage,
                  "Ice Cream Shell Making →",
                  "ஐஸ்கிரீம் ஓடு தயாரிப்பு →"
                )}
              </Link>
              <Link
                href="/dashboard/copra-making"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-emerald-700 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              >
                {tLabel(
                  preferredLanguage,
                  "Open Copra Making →",
                  "கொப்பரை தயாரிப்பை திறக்க →"
                )}
              </Link>
            </div>
          </div>

          <CopraLotCardsGrid
            lots={activeCopraLots}
            batchesByLotId={batchesByLotId}
            section="copra"
            language={preferredLanguage}
            emptyMessage={tLabel(
              preferredLanguage,
              "No active incoming lots pending Copra Making. Completed or Ice Cream Shell lots are in their respective sections.",
              "கொப்பரை தயாரிப்பில் நிலுவையில் உள்ள தொகுப்புகள் இல்லை."
            )}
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
              {tLabel(
                preferredLanguage,
                "Incoming Lots",
                "உள்வரும் தொகுப்புகள்"
              )}
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              {isReadOnly
                ? tLabel(
                    preferredLanguage,
                    "Executive read-only view of incoming coconut and copra lots.",
                    "உள்வரும் தேங்காய் மற்றும் கொப்பரை தொகுப்புகளின் பார்வை மட்டுமே."
                  )
                : tLabel(
                    preferredLanguage,
                    "Track incoming coconut deliveries, optional coconut weight, and market price.",
                    "உள்வரும் தேங்காய் வரவு, எடை மற்றும் சந்தை விலையை பதிவு செய்யவும்."
                  )}
            </p>
          </div>
          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-800">
            {lots.length}{" "}
            {tLabel(
              preferredLanguage,
              lots.length === 1 ? "lot" : "lots",
              "தொகுப்புகள்"
            )}
          </span>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-stone-300">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-stone-100 text-xs uppercase tracking-wide text-stone-700">
              <tr>
                <th scope="col" className="px-4 py-3 font-bold">
                  {tLabel(preferredLanguage, "Date", "தேதி")}
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  {tLabel(
                    preferredLanguage,
                    "Owner / Supplier",
                    "உரிமையாளர் / வழங்குநர்"
                  )}
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  {tLabel(preferredLanguage, "Coconuts", "தேங்காய்கள்")}
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  {tLabel(preferredLanguage, "Weight of Coconut", "தேங்காய் எடை")}
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  {tLabel(preferredLanguage, "Market Price", "சந்தை விலை")}
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  {tLabel(preferredLanguage, "Status", "நிலை")}
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  {tLabel(preferredLanguage, "Notes", "குறிப்புகள்")}
                </th>
                {!isReadOnly ? (
                  <th scope="col" className="px-4 py-3 text-right font-bold">
                    {tLabel(preferredLanguage, "Actions", "செயல்கள்")}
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
                    {tLabel(
                      preferredLanguage,
                      "No incoming lots recorded yet.",
                      "தொகுப்புகள் இன்னும் பதிவு செய்யப்படவில்லை."
                    )}
                  </td>
                </tr>
              ) : (
                lots.map((lot) => {
                  const localizedOwner = getLocalizedLotOwner(
                    preferredLanguage,
                    lot
                  );
                  return (
                    <tr key={lot.id} className="border-t border-stone-200">
                      <td className="px-4 py-3 font-mono text-xs text-stone-800">
                        {lot.delivery_date}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-stone-900">
                        {localizedOwner}
                      </td>
                      <td className="px-4 py-3 text-sm text-stone-900">
                        {lot.coconut_count}
                      </td>
                      <td className="px-4 py-3 text-sm text-stone-900">
                        {lot.coconut_weight_kg !== null &&
                        lot.coconut_weight_kg !== undefined ? (
                          `${lot.coconut_weight_kg} kg`
                        ) : (
                          <span className="text-stone-500">
                            {tLabel(preferredLanguage, "Pending", "நிலுவை")}
                          </span>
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
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                          {translateLotStatus(
                            preferredLanguage,
                            lot.lot_status
                          )}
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
                              aria-label={`Edit lot for ${localizedOwner} on ${lot.delivery_date}`}
                              className={`rounded-lg border border-stone-400 bg-white px-3 text-xs font-bold text-stone-900 transition hover:bg-stone-100 ${
                                largeTouchTargets
                                  ? "min-h-[44px]"
                                  : "min-h-[36px]"
                              }`}
                            >
                              {tLabel(preferredLanguage, "Edit", "திருத்து")}
                            </button>
                            <DeleteLotButton
                              lotId={lot.id}
                              supplierName={localizedOwner}
                              deliveryDate={lot.delivery_date}
                              largeTouchTargets={largeTouchTargets}
                              language={preferredLanguage}
                            />
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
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
              {isEditing
                ? tLabel(
                    preferredLanguage,
                    "Edit Incoming Lot",
                    "உள்வரும் தொகுப்பை திருத்து"
                  )
                : tLabel(
                    preferredLanguage,
                    "Log Incoming Lot",
                    "புதிய தொகுப்பை பதிவு செய்"
                  )}
            </h2>
            {isEditing ? (
              <button
                type="button"
                onClick={clearForm}
                className="min-h-[44px] rounded-xl border border-stone-400 bg-white px-3.5 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
              >
                {tLabel(preferredLanguage, "Cancel Edit", "திருத்தத்தை ரத்து செய்")}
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

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label
                  htmlFor="delivery_date"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  {tLabel(preferredLanguage, "Delivery Date", "தேதி")}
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
                  {tLabel(
                    preferredLanguage,
                    "Owner Name (English)",
                    "உரிமையாளர் பெயர் (English)"
                  )}
                </label>
                <input
                  id="supplier_name"
                  name="supplier_name"
                  type="text"
                  required
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. Madhu"
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier_name_ta"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  {tLabel(
                    preferredLanguage,
                    "Owner Name (Tamil / தமிழ்)",
                    "உரிமையாளர் பெயர் (தமிழ்)"
                  )}
                </label>
                <input
                  id="supplier_name_ta"
                  name="supplier_name_ta"
                  type="text"
                  value={supplierNameTa}
                  onChange={(e) => setSupplierNameTa(e.target.value)}
                  placeholder="எ.கா. மது"
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="coconut_count"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  {tLabel(
                    preferredLanguage,
                    "Number of Coconuts",
                    "தேங்காய் எண்ணிக்கை"
                  )}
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
                  {tLabel(
                    preferredLanguage,
                    "Weight of Coconut (kg)",
                    "தேங்காய் எடை (kg)"
                  )}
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
                  {tLabel(
                    preferredLanguage,
                    "Optional — leave blank if not weighed yet.",
                    "விருப்பம் — எடை போடவில்லை எனில் காலியாக விடவும்."
                  )}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="coconut_market_price"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  {tLabel(
                    preferredLanguage,
                    "Coconut Market Price (₹ / kg)",
                    "தேங்காய் சந்தை விலை (₹ / kg)"
                  )}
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
                  {tLabel(preferredLanguage, "Lot Status", "தொகுப்பு நிலை")}
                </label>
                <select
                  id="lot_status"
                  name="lot_status"
                  value={lotStatus}
                  onChange={(e) => setLotStatus(e.target.value as LotStatus)}
                  className={`mt-1.5 w-full rounded-xl border border-stone-400 bg-white text-stone-950 ${inputTouchClass}`}
                >
                  <option value="received">
                    {translateLotStatus(preferredLanguage, "received")}
                  </option>
                  <option value="drying">
                    {translateLotStatus(preferredLanguage, "drying")}
                  </option>
                  <option value="processed">
                    {translateLotStatus(preferredLanguage, "processed")}
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="notes"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  {tLabel(preferredLanguage, "Notes", "குறிப்புகள்")}
                </label>
                <input
                  id="notes"
                  name="notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={tLabel(
                    preferredLanguage,
                    "Optional intake notes",
                    "விருப்ப குறிப்புகள்"
                  )}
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
                  ? tLabel(preferredLanguage, "Updating Lot...", "புதுப்பிக்கிறது...")
                  : tLabel(preferredLanguage, "Saving Lot...", "சேமிக்கிறது...")
                : voicePopulated
                  ? isEditing
                    ? tLabel(
                        preferredLanguage,
                        "Confirm & Update Lot",
                        "உறுதிப்படுத்தி புதுப்பி"
                      )
                    : tLabel(
                        preferredLanguage,
                        "Confirm & Save Lot",
                        "உறுதிப்படுத்தி சேமி"
                      )
                  : isEditing
                    ? tLabel(
                        preferredLanguage,
                        "Update Incoming Lot",
                        "தொகுப்பை புதுப்பி"
                      )
                    : tLabel(
                        preferredLanguage,
                        "Add Incoming Lot",
                        "தொகுப்பை சேர்"
                      )}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
