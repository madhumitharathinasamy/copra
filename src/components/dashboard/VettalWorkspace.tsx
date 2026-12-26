"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createVettalEntryAction,
  createVettalWorkerAction,
  deleteVettalEntryAction,
  deleteVettalWorkerAction,
  updateVettalWorkerAction,
  type ActionFeedbackState,
} from "@/app/dashboard/actions";
import { tLabel } from "@/lib/i18n/copra-labels";
import {
  calculateVettalRemaining,
  getLocalizedLotOwner,
  getLocalizedName,
  getLocalizedWorkerName,
  translateWorkType,
} from "@/lib/i18n/localize";
import { getTodayIsoDate } from "@/lib/lots/dates";
import type {
  IncomingLot,
  PreferredLanguage,
  VettalEntry,
  VettalWorker,
  VettalWorkType,
} from "@/types/database";

const initialFeedback: ActionFeedbackState = {};
const numFmt = new Intl.NumberFormat("en-IN");

function DeleteEntryButton({
  entryId,
  language,
  onDeleted,
}: {
  entryId: number;
  language: PreferredLanguage;
  onDeleted: () => void;
}) {
  const [state, formAction, isPending] = useActionState(
    deleteVettalEntryAction,
    initialFeedback
  );

  useEffect(() => {
    if (state.success) {
      onDeleted();
    }
  }, [state.success, onDeleted]);

  return (
    <form action={formAction} className="inline-flex">
      <input type="hidden" name="entry_id" value={entryId} />
      <button
        type="submit"
        disabled={isPending}
        className="min-h-[34px] rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800 transition hover:bg-red-100 disabled:opacity-60"
      >
        {isPending ? "..." : tLabel(language, "Delete", "நீக்கு")}
      </button>
    </form>
  );
}

function DeleteWorkerButton({
  workerId,
  language,
}: {
  workerId: number;
  language: PreferredLanguage;
}) {
  const [, formAction, isPending] = useActionState(
    deleteVettalWorkerAction,
    initialFeedback
  );

  return (
    <form action={formAction} className="inline-flex">
      <input type="hidden" name="worker_id" value={workerId} />
      <button
        type="submit"
        disabled={isPending}
        className="min-h-[34px] rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800 transition hover:bg-red-100 disabled:opacity-60"
      >
        {isPending ? "..." : tLabel(language, "Remove", "அகற்று")}
      </button>
    </form>
  );
}

export function VettalWorkspace({
  lots,
  workers,
  entries,
  language = "en",
  schemaNotice,
}: {
  lots: IncomingLot[];
  workers: VettalWorker[];
  entries: VettalEntry[];
  language?: PreferredLanguage;
  schemaNotice?: string | null;
}) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "done">(
    "all"
  );
  const [showWorkersPanel, setShowWorkersPanel] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<number | null>(null);
  const [workerNameEn, setWorkerNameEn] = useState("");
  const [workerNameTa, setWorkerNameTa] = useState("");

  // Done modal state
  const [activeLotId, setActiveLotId] = useState<number | null>(null);
  const [workDate, setWorkDate] = useState<string>(getTodayIsoDate);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>("");
  const [workType, setWorkType] = useState<VettalWorkType>("coconut_cutting");
  const [coconutsTaken, setCoconutsTaken] = useState<string>("");
  const [countAdjustment, setCountAdjustment] = useState<string>("0");
  const [entryNotes, setEntryNotes] = useState<string>("");

  const [createWorkerState, createWorkerAction, isCreatingWorker] =
    useActionState(createVettalWorkerAction, initialFeedback);
  const [updateWorkerState, updateWorkerAction, isUpdatingWorker] =
    useActionState(updateVettalWorkerAction, initialFeedback);
  const [entryState, createEntryAction, isSavingEntry] = useActionState(
    createVettalEntryAction,
    initialFeedback
  );

  const entriesByLotId = useMemo(() => {
    const map = new Map<number, VettalEntry[]>();
    for (const entry of entries) {
      const id = Number(entry.lot_id);
      const list = map.get(id) ?? [];
      list.push(entry);
      map.set(id, list);
    }
    return map;
  }, [entries]);

  const enrichedLots = useMemo(() => {
    return lots.map((lot) => {
      const lotEntries = entriesByLotId.get(Number(lot.id)) ?? [];
      const stats = calculateVettalRemaining(lot.coconut_count, lotEntries);
      return { lot, lotEntries, stats };
    });
  }, [lots, entriesByLotId]);

  const filteredLots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedLots.filter(({ lot, stats }) => {
      if (statusFilter === "pending" && stats.remainingCoconuts <= 0) {
        return false;
      }
      if (statusFilter === "done" && stats.remainingCoconuts > 0) {
        return false;
      }
      if (!q) return true;
      return (
        lot.supplier_name.toLowerCase().includes(q) ||
        (lot.supplier_name_ta ?? "").toLowerCase().includes(q)
      );
    });
  }, [enrichedLots, searchQuery, statusFilter]);

  const activeLotData = useMemo(() => {
    if (activeLotId === null) return null;
    return enrichedLots.find((item) => item.lot.id === activeLotId) ?? null;
  }, [enrichedLots, activeLotId]);

  const activeWorkerFeedback =
    editingWorkerId !== null ? updateWorkerState : createWorkerState;

  useEffect(() => {
    if (createWorkerState.success || updateWorkerState.success) {
      setEditingWorkerId(null);
      setWorkerNameEn("");
      setWorkerNameTa("");
      router.refresh();
    }
  }, [createWorkerState.success, updateWorkerState.success, router]);

  useEffect(() => {
    if (entryState.success) {
      setCoconutsTaken("");
      setCountAdjustment("0");
      setEntryNotes("");
      setWorkDate(getTodayIsoDate());
      router.refresh();
    }
  }, [entryState.success, router]);

  useEffect(() => {
    if (activeLotId === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveLotId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeLotId]);

  function openDoneModal(lotId: number) {
    setActiveLotId(lotId);
    setWorkDate(getTodayIsoDate());
    setSelectedWorkerId(workers[0] ? String(workers[0].id) : "");
    setWorkType("coconut_cutting");
    setCoconutsTaken("");
    setCountAdjustment("0");
    setEntryNotes("");
  }

  function startEditWorker(worker: VettalWorker) {
    setShowWorkersPanel(true);
    setEditingWorkerId(worker.id);
    setWorkerNameEn(worker.name_en);
    setWorkerNameTa(worker.name_ta ?? "");
  }

  const parsedTaken = Math.max(0, Math.floor(Number(coconutsTaken || 0)));
  const parsedAdjustment = Math.trunc(Number(countAdjustment || 0));
  const rawPreviewRemaining = activeLotData
    ? activeLotData.stats.remainingCoconuts + parsedAdjustment - parsedTaken
    : 0;
  const previewRemaining = Math.max(0, rawPreviewRemaining);

  return (
    <div className="space-y-6">
      {schemaNotice ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-950"
        >
          {schemaNotice}
        </div>
      ) : null}

      {/* Header & Controls */}
      <section className="rounded-2xl border border-stone-300 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-950">
              {tLabel(language, "Vettal", "வெட்டல்")}
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              {tLabel(
                language,
                "Track daily Coconut Cutting and Coconut Odaiyaal counts per lot until remaining coconuts reach 0.",
                "மீதமுள்ள தேங்காய்கள் 0 ஆகும் வரை ஒவ்வொரு தொகுப்பிற்கும் தினசரி தேங்காய் வெட்டுதல் மற்றும் உடையாள் கணக்கை பதிவு செய்யவும்."
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowWorkersPanel((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
          >
            {showWorkersPanel
              ? tLabel(language, "Hide Workers", "பணியாளர்களை மறை")
              : tLabel(
                  language,
                  `Manage Workers (${workers.length})`,
                  `பணியாளர்கள் (${workers.length})`
                )}
          </button>
        </div>

        {/* Worker Directory Panel (Bilingual EN / TA) */}
        {showWorkersPanel ? (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
            <h2 className="text-sm font-bold text-stone-950">
              {editingWorkerId !== null
                ? tLabel(language, "Edit Worker Name", "பணியாளர் பெயரை திருத்து")
                : tLabel(
                    language,
                    "Saved Workers (English & தமிழ்)",
                    "சேமிக்கப்பட்ட பணியாளர்கள் (English & தமிழ்)"
                  )}
            </h2>

            <form
              action={
                editingWorkerId !== null
                  ? updateWorkerAction
                  : createWorkerAction
              }
              className="mt-3 grid gap-3 sm:grid-cols-3"
            >
              {editingWorkerId !== null ? (
                <input
                  type="hidden"
                  name="worker_id"
                  value={editingWorkerId}
                />
              ) : null}

              <div>
                <label
                  htmlFor="worker_name_en"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-800"
                >
                  {tLabel(language, "Name (English)", "பெயர் (English)")}
                </label>
                <input
                  id="worker_name_en"
                  name="name_en"
                  type="text"
                  required
                  value={workerNameEn}
                  onChange={(e) => setWorkerNameEn(e.target.value)}
                  placeholder="e.g. Madhu"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950"
                />
              </div>

              <div>
                <label
                  htmlFor="worker_name_ta"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-800"
                >
                  {tLabel(language, "Name (Tamil / தமிழ்)", "பெயர் (தமிழ்)")}
                </label>
                <input
                  id="worker_name_ta"
                  name="name_ta"
                  type="text"
                  value={workerNameTa}
                  onChange={(e) => setWorkerNameTa(e.target.value)}
                  placeholder="எ.கா. மது"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950"
                />
              </div>

              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  disabled={isCreatingWorker || isUpdatingWorker}
                  className="min-h-[44px] flex-1 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
                >
                  {isCreatingWorker || isUpdatingWorker
                    ? tLabel(language, "Saving...", "சேமிக்கிறது...")
                    : editingWorkerId !== null
                      ? tLabel(language, "Update Worker", "புதுப்பி")
                      : tLabel(language, "Add Worker", "பணியாளரை சேர்")}
                </button>
                {editingWorkerId !== null ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWorkerId(null);
                      setWorkerNameEn("");
                      setWorkerNameTa("");
                    }}
                    className="min-h-[44px] rounded-lg border border-stone-400 bg-white px-3 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
                  >
                    {tLabel(language, "Cancel", "ரத்து")}
                  </button>
                ) : null}
              </div>
            </form>

            {activeWorkerFeedback.error ? (
              <p className="mt-2 text-xs font-medium text-red-800">
                {activeWorkerFeedback.error}
              </p>
            ) : null}
            {activeWorkerFeedback.success ? (
              <p className="mt-2 text-xs font-medium text-emerald-900">
                {activeWorkerFeedback.success}
              </p>
            ) : null}

            <div className="mt-4 overflow-x-auto rounded-lg border border-stone-200 bg-white">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-stone-100 uppercase tracking-wide text-stone-700">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-bold">
                      {tLabel(language, "English Name", "ஆங்கிலப் பெயர்")}
                    </th>
                    <th scope="col" className="px-3 py-2 font-bold">
                      {tLabel(language, "Tamil Name", "தமிழ்ப் பெயர்")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-bold">
                      {tLabel(language, "Actions", "செயல்கள்")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {workers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-3 py-4 text-center text-stone-600"
                      >
                        {tLabel(
                          language,
                          "No workers added yet. Add a worker above to use in the dropdown.",
                          "பணியாளர்கள் இன்னும் சேர்க்கப்படவில்லை."
                        )}
                      </td>
                    </tr>
                  ) : (
                    workers.map((worker) => (
                      <tr
                        key={worker.id}
                        className="border-t border-stone-200"
                      >
                        <td className="px-3 py-2 font-semibold text-stone-950">
                          {worker.name_en}
                        </td>
                        <td className="px-3 py-2 text-stone-800">
                          {worker.name_ta || "—"}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => startEditWorker(worker)}
                              className="min-h-[34px] rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs font-bold text-stone-900 hover:bg-stone-100"
                            >
                              {tLabel(language, "Edit", "திருத்து")}
                            </button>
                            <DeleteWorkerButton
                              workerId={worker.id}
                              language={language}
                            />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* Search & Filter Row */}
        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div className="w-full max-w-sm">
            <label
              htmlFor="vettal_owner_search"
              className="block text-xs font-bold uppercase tracking-wide text-stone-900"
            >
              {tLabel(
                language,
                "Search Owner Name",
                "உரிமையாளர் பெயரால் தேடு"
              )}
            </label>
            <input
              id="vettal_owner_search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tLabel(
                language,
                "Search in English or தமிழ்...",
                "English அல்லது தமிழில் தேடவும்..."
              )}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2 text-sm text-stone-950"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "all", en: "All Lots", ta: "அனைத்தும்" },
                { key: "pending", en: "Pending", ta: "மீதமுள்ளவை" },
                { key: "done", en: "Completed (0 Left)", ta: "முடிந்தவை (0)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={
                  statusFilter === opt.key
                    ? "min-h-[40px] rounded-xl bg-emerald-800 px-3.5 py-1.5 text-xs font-bold text-white"
                    : "min-h-[40px] rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                }
              >
                {tLabel(language, opt.en, opt.ta)}
              </button>
            ))}
          </div>
        </div>

        {/* Incoming Lot Cards */}
        {filteredLots.length === 0 ? (
          <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-sm text-stone-600">
            {tLabel(
              language,
              "No matching coconut lots found.",
              "பொருந்தக்கூடிய தேங்காய் தொகுப்புகள் இல்லை."
            )}
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLots.map(({ lot, lotEntries, stats }) => {
              const ownerDisplay = getLocalizedLotOwner(language, lot);
              const isCompleted = stats.remainingCoconuts === 0;
              const progressPct =
                stats.effectiveTotal > 0
                  ? Math.min(
                      100,
                      Math.round((stats.totalTaken / stats.effectiveTotal) * 100)
                    )
                  : 0;

              return (
                <article
                  key={lot.id}
                  className={
                    isCompleted
                      ? "flex flex-col justify-between rounded-xl border-2 border-emerald-600 bg-emerald-50/40 p-5"
                      : "flex flex-col justify-between rounded-xl border border-stone-300 bg-stone-50 p-5"
                  }
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-bold text-stone-950">
                          {ownerDisplay}
                        </h2>
                        <p className="mt-0.5 font-mono text-xs text-stone-600">
                          {lot.delivery_date}
                        </p>
                      </div>
                      <span
                        className={
                          isCompleted
                            ? "shrink-0 rounded-full bg-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-950"
                            : "shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950"
                        }
                      >
                        {isCompleted
                          ? tLabel(language, "Completed", "முடிந்தது")
                          : tLabel(language, "Active", "செயலில்")}
                      </span>
                    </div>

                    <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-lg border border-stone-200 bg-white p-2.5">
                        <dt className="text-[11px] text-stone-600">
                          {tLabel(language, "Total", "மொத்தம்")}
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-stone-950">
                          {numFmt.format(lot.coconut_count)}
                        </dd>
                      </div>

                      <div className="rounded-lg border border-stone-200 bg-white p-2.5">
                        <dt className="text-[11px] text-stone-600">
                          {tLabel(language, "Weight", "எடை")}
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-stone-950">
                          {lot.coconut_weight_kg !== null &&
                          lot.coconut_weight_kg !== undefined
                            ? `${numFmt.format(lot.coconut_weight_kg)} kg`
                            : "—"}
                        </dd>
                      </div>

                      <div
                        className={
                          isCompleted
                            ? "rounded-lg border border-emerald-300 bg-emerald-100/70 p-2.5"
                            : "rounded-lg border border-amber-300 bg-amber-50 p-2.5"
                        }
                      >
                        <dt className="text-[11px] text-stone-700">
                          {tLabel(language, "Left", "மீதம்")}
                        </dt>
                        <dd
                          className={
                            isCompleted
                              ? "mt-0.5 text-sm font-bold text-emerald-950"
                              : "mt-0.5 text-sm font-bold text-amber-950"
                          }
                        >
                          {numFmt.format(stats.remainingCoconuts)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-stone-600">
                        <span>
                          {tLabel(language, "Taken", "எடுத்தவை")}:{" "}
                          <strong>{numFmt.format(stats.totalTaken)}</strong>
                          {stats.totalAdjustment !== 0
                            ? ` (${tLabel(language, "Adj", "வேறுபாடு")}: ${stats.totalAdjustment > 0 ? "+" : ""}${stats.totalAdjustment})`
                            : ""}
                        </span>
                        <span>
                          {lotEntries.length}{" "}
                          {tLabel(language, "log(s)", "பதிவு")} · {progressPct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                        <div
                          className="h-full rounded-full bg-emerald-700 transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openDoneModal(lot.id)}
                    className="mt-4 min-h-[44px] w-full rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900"
                  >
                    {tLabel(language, "Done", "முடிந்தது")}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* "Done" Modal for Daily Entry + Count Difference + History */}
      {activeLotData ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vettal-modal-title"
        >
          <div
            className="fixed inset-0 bg-stone-950/50 backdrop-blur-[1px]"
            onClick={() => setActiveLotId(null)}
            aria-hidden="true"
          />

          <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-300 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-4">
              <div>
                <h2
                  id="vettal-modal-title"
                  className="text-lg font-bold text-stone-950"
                >
                  {tLabel(language, "Done", "முடிந்தது")} ·{" "}
                  {getLocalizedLotOwner(language, activeLotData.lot)}
                </h2>
                <p className="mt-1 text-xs text-stone-700">
                  {tLabel(language, "Date", "தேதி")}:{" "}
                  <span className="font-mono">
                    {activeLotData.lot.delivery_date}
                  </span>{" "}
                  · {tLabel(language, "Total", "மொத்தம்")}:{" "}
                  <strong>
                    {numFmt.format(activeLotData.lot.coconut_count)}
                  </strong>{" "}
                  · {tLabel(language, "Left Now", "தற்போதைய மீதம்")}:{" "}
                  <strong className="text-emerald-900">
                    {numFmt.format(activeLotData.stats.remainingCoconuts)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLotId(null)}
                aria-label={tLabel(language, "Close", "மூடு")}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-stone-300 bg-white text-sm font-bold text-stone-800 hover:bg-stone-100"
              >
                ✕
              </button>
            </div>

            <form action={createEntryAction} className="mt-4 space-y-4">
              <input type="hidden" name="lot_id" value={activeLotData.lot.id} />

              {entryState.error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-900"
                >
                  {entryState.error}
                </div>
              ) : null}
              {entryState.success ? (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-950"
                >
                  {entryState.success}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="vettal_work_date"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(language, "Date", "தேதி")}
                  </label>
                  <input
                    id="vettal_work_date"
                    name="work_date"
                    type="date"
                    required
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-sm text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vettal_worker_id"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Worker / Person Name",
                      "பணியாளர் / நபர் பெயர்"
                    )}
                  </label>
                  <select
                    id="vettal_worker_id"
                    name="worker_id"
                    required
                    value={selectedWorkerId}
                    onChange={(e) => setSelectedWorkerId(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-sm text-stone-950"
                  >
                    <option value="">
                      {tLabel(
                        language,
                        "Select worker...",
                        "பணியாளரைத் தேர்ந்தெடு..."
                      )}
                    </option>
                    {workers.map((worker) => (
                      <option key={worker.id} value={worker.id}>
                        {getLocalizedWorkerName(language, worker)}
                      </option>
                    ))}
                  </select>
                  {workers.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLotId(null);
                        setShowWorkersPanel(true);
                      }}
                      className="mt-1 text-xs font-bold text-emerald-800 underline"
                    >
                      {tLabel(
                        language,
                        "+ Add workers first",
                        "+ முதலில் பணியாளர்களைச் சேர்"
                      )}
                    </button>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="vettal_work_type"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(language, "Work Type", "வேலை வகை")}
                  </label>
                  <select
                    id="vettal_work_type"
                    name="work_type"
                    required
                    value={workType}
                    onChange={(e) =>
                      setWorkType(e.target.value as VettalWorkType)
                    }
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-sm text-stone-950"
                  >
                    <option value="coconut_cutting">
                      {tLabel(language, "Coconut Cutting", "தேங்காய் வெட்டுதல்")}
                    </option>
                    <option value="coconut_odaiyaal">
                      {tLabel(
                        language,
                        "Coconut Odaiyaal",
                        "தேங்காய் உடையாள்"
                      )}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="vettal_coconuts_taken"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Coconuts Taken for the Day",
                      "இன்று எடுத்த தேங்காய்கள்"
                    )}
                  </label>
                  <input
                    id="vettal_coconuts_taken"
                    name="coconuts_taken"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    required
                    value={coconutsTaken}
                    onChange={(e) => setCoconutsTaken(e.target.value)}
                    placeholder="e.g. 500"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-sm text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vettal_count_adjustment"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(
                      language,
                      "Count Difference / Adjustment",
                      "எண்ணிக்கை வேறுபாடு / சரிசெய்தல்"
                    )}
                  </label>
                  <input
                    id="vettal_count_adjustment"
                    name="count_adjustment"
                    type="number"
                    inputMode="numeric"
                    step="1"
                    value={countAdjustment}
                    onChange={(e) => setCountAdjustment(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-sm text-stone-950"
                  />
                  <p className="mt-1 text-[11px] text-stone-600">
                    {tLabel(
                      language,
                      "Use + for extra coconuts found, − for shortage.",
                      "கூடுதல் தேங்காய் எனில் +, குறைவு எனில் −."
                    )}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="vettal_entry_notes"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(language, "Note (Optional)", "குறிப்பு (விருப்பம்)")}
                  </label>
                  <input
                    id="vettal_entry_notes"
                    name="notes"
                    type="text"
                    value={entryNotes}
                    onChange={(e) => setEntryNotes(e.target.value)}
                    placeholder={tLabel(
                      language,
                      "Reason for adjustment or remark",
                      "வேறுபாட்டு காரணம் அல்லது குறிப்பு"
                    )}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-sm text-stone-950"
                  />
                </div>
              </div>

              {/* Live Coconuts Left Preview */}
              <div
                className={
                  rawPreviewRemaining < 0
                    ? "rounded-xl border-2 border-red-400 bg-red-50 p-4"
                    : "rounded-xl border-2 border-emerald-600 bg-emerald-50 p-4"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-stone-700">
                      {tLabel(
                        language,
                        "Coconuts Left (After This Entry)",
                        "மீதமுள்ள தேங்காய்கள் (இந்த பதிவுக்கு பின்)"
                      )}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-stone-700">
                      {numFmt.format(activeLotData.stats.remainingCoconuts)}
                      {parsedAdjustment !== 0
                        ? ` ${parsedAdjustment > 0 ? "+" : "−"} ${numFmt.format(Math.abs(parsedAdjustment))}`
                        : ""}{" "}
                      − {numFmt.format(parsedTaken)} ={" "}
                      <strong>{numFmt.format(previewRemaining)}</strong>
                    </p>
                  </div>
                  <span className="text-2xl font-bold text-emerald-950">
                    {numFmt.format(previewRemaining)}
                  </span>
                </div>
                {rawPreviewRemaining < 0 ? (
                  <p className="mt-1.5 text-xs font-medium text-red-800">
                    {tLabel(
                      language,
                      `Taken exceeds remaining by ${numFmt.format(Math.abs(rawPreviewRemaining))}. Enter +${Math.abs(rawPreviewRemaining)} in Count Difference if actual lot had extra coconuts.`,
                      `மீதமுள்ளதை விட ${numFmt.format(Math.abs(rawPreviewRemaining))} அதிகம். தொகுப்பில் கூடுதல் தேங்காய் இருந்தால் +${Math.abs(rawPreviewRemaining)} என பதிவு செய்யவும்.`
                    )}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveLotId(null)}
                  className="min-h-[44px] rounded-xl border border-stone-400 bg-white px-4 py-2 text-sm font-bold text-stone-900 hover:bg-stone-100"
                >
                  {tLabel(language, "Close", "மூடு")}
                </button>
                <button
                  type="submit"
                  disabled={isSavingEntry || Boolean(schemaNotice)}
                  className="min-h-[44px] rounded-xl bg-emerald-800 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
                >
                  {isSavingEntry
                    ? tLabel(language, "Saving...", "சேமிக்கிறது...")
                    : tLabel(language, "Save Entry", "பதிவை சேமி")}
                </button>
              </div>
            </form>

            {/* Daily Log / History for this lot */}
            <div className="mt-6 border-t border-stone-200 pt-4">
              <h3 className="text-sm font-bold text-stone-950">
                {tLabel(
                  language,
                  `Daily Log (${activeLotData.lotEntries.length})`,
                  `தினசரி பதிவுகள் (${activeLotData.lotEntries.length})`
                )}
              </h3>

              <div className="mt-3 overflow-x-auto rounded-xl border border-stone-300">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-stone-100 uppercase tracking-wide text-stone-700">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Date", "தேதி")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Worker", "பணியாளர்")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Work Type", "வேலை வகை")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Taken", "எடுத்தவை")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Diff", "வேறுபாடு")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Note", "குறிப்பு")}
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 text-right font-bold"
                      >
                        {tLabel(language, "Action", "செயல்")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeLotData.lotEntries.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-3 py-4 text-center text-stone-600"
                        >
                          {tLabel(
                            language,
                            "No daily entries logged for this lot yet.",
                            "இந்த தொகுப்பிற்கு தினசரி பதிவுகள் இன்னும் இல்லை."
                          )}
                        </td>
                      </tr>
                    ) : (
                      activeLotData.lotEntries.map((entry) => (
                        <tr
                          key={entry.id}
                          className="border-t border-stone-200"
                        >
                          <td className="px-3 py-2.5 font-mono text-stone-800">
                            {entry.work_date}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-stone-950">
                            {getLocalizedName(
                              language,
                              entry.worker_name_en,
                              entry.worker_name_ta
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-stone-800">
                            {translateWorkType(language, entry.work_type)}
                          </td>
                          <td className="px-3 py-2.5 font-bold text-stone-950">
                            {numFmt.format(entry.coconuts_taken)}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-stone-800">
                            {entry.count_adjustment > 0
                              ? `+${entry.count_adjustment}`
                              : entry.count_adjustment}
                          </td>
                          <td className="px-3 py-2.5 text-stone-700">
                            {entry.notes ?? "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <DeleteEntryButton
                              entryId={entry.id}
                              language={language}
                              onDeleted={() => router.refresh()}
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
