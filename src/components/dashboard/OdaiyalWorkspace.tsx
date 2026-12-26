"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createOdaiyalBatchEntriesAction,
  createVettalWorkerAction,
  deleteVettalEntryAction,
  deleteVettalWorkerAction,
  updateOdaiyalEntryAction,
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
import type { OdaiyalLotView } from "@/app/dashboard/odaiyal/page";
import type {
  PreferredLanguage,
  ProfileRole,
  VettalEntry,
  VettalWorker,
  VettalWorkType,
} from "@/types/database";

const initialFeedback: ActionFeedbackState = {};
const numFmt = new Intl.NumberFormat("en-IN");

interface EntryDraftRow {
  key: string;
  worker_id: string;
  work_type: VettalWorkType;
  coconuts_taken: string;
  count_adjustment: string;
  notes: string;
}

function makeDraftRow(workerId = ""): EntryDraftRow {
  return {
    key: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    worker_id: workerId,
    work_type: "coconut_cutting",
    coconuts_taken: "",
    count_adjustment: "0",
    notes: "",
  };
}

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
        className="min-h-[32px] rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800 transition hover:bg-red-100 disabled:opacity-60"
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

export function OdaiyalWorkspace({
  lots,
  workers,
  entries,
  role,
  language = "en",
  schemaNotice,
}: {
  lots: OdaiyalLotView[];
  workers: VettalWorker[];
  entries: VettalEntry[];
  role: ProfileRole;
  language?: PreferredLanguage;
  schemaNotice?: string | null;
}) {
  const router = useRouter();
  const isWorkerRole = role === "worker";
  const canManage = !isWorkerRole;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "done">(
    "all"
  );
  const [showWorkersPanel, setShowWorkersPanel] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<number | null>(null);
  const [workerNameEn, setWorkerNameEn] = useState("");
  const [workerNameTa, setWorkerNameTa] = useState("");

  // Done / Entry modal state
  const [activeLotId, setActiveLotId] = useState<number | null>(null);
  const [workDate, setWorkDate] = useState<string>(getTodayIsoDate);
  const [draftRows, setDraftRows] = useState<EntryDraftRow[]>(() => [
    makeDraftRow(workers[0] ? String(workers[0].id) : ""),
  ]);

  // Inline Edit entry state (Admin / Management / Staff only)
  const [editingEntry, setEditingEntry] = useState<VettalEntry | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editWorkerId, setEditWorkerId] = useState("");
  const [editWorkType, setEditWorkType] =
    useState<VettalWorkType>("coconut_cutting");
  const [editTaken, setEditTaken] = useState("");
  const [editAdjustment, setEditAdjustment] = useState("0");
  const [editNotes, setEditNotes] = useState("");

  const [createWorkerState, createWorkerAction, isCreatingWorker] =
    useActionState(createVettalWorkerAction, initialFeedback);
  const [updateWorkerState, updateWorkerAction, isUpdatingWorker] =
    useActionState(updateVettalWorkerAction, initialFeedback);
  const [batchEntryState, saveBatchEntriesAction, isSavingBatch] =
    useActionState(createOdaiyalBatchEntriesAction, initialFeedback);
  const [editEntryState, updateEntryAction, isUpdatingEntry] = useActionState(
    updateOdaiyalEntryAction,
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
      const localizedTa = getLocalizedLotOwner("ta", lot).toLowerCase();
      return (
        lot.supplier_name.toLowerCase().includes(q) ||
        (lot.supplier_name_ta ?? "").toLowerCase().includes(q) ||
        localizedTa.includes(q)
      );
    });
  }, [enrichedLots, searchQuery, statusFilter]);

  const activeLotData = useMemo(() => {
    if (activeLotId === null) return null;
    return enrichedLots.find((item) => item.lot.id === activeLotId) ?? null;
  }, [enrichedLots, activeLotId]);

  const personBreakdown = useMemo(() => {
    if (!activeLotData) return [];
    const map = new Map<
      string,
      {
        key: string;
        nameEn: string;
        nameTa: string | null;
        totalTaken: number;
        totalAdj: number;
        entryCount: number;
      }
    >();
    for (const e of activeLotData.lotEntries) {
      const key = e.worker_id
        ? `w-${e.worker_id}`
        : `n-${e.worker_name_en.toLowerCase()}`;
      const existing = map.get(key) ?? {
        key,
        nameEn: e.worker_name_en,
        nameTa: e.worker_name_ta ?? null,
        totalTaken: 0,
        totalAdj: 0,
        entryCount: 0,
      };
      existing.totalTaken += Math.max(0, Math.floor(Number(e.coconuts_taken || 0)));
      existing.totalAdj += Math.trunc(Number(e.count_adjustment || 0));
      existing.entryCount += 1;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.totalTaken - a.totalTaken);
  }, [activeLotData]);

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
    if (batchEntryState.success) {
      setWorkDate(getTodayIsoDate());
      setDraftRows([makeDraftRow(workers[0] ? String(workers[0].id) : "")]);
      router.refresh();
    }
  }, [batchEntryState.success, router, workers]);

  useEffect(() => {
    if (editEntryState.success) {
      setEditingEntry(null);
      router.refresh();
    }
  }, [editEntryState.success, router]);

  useEffect(() => {
    if (activeLotId === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveLotId(null);
        setEditingEntry(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeLotId]);

  function openDoneModal(lotId: number) {
    setActiveLotId(lotId);
    setEditingEntry(null);
    setWorkDate(getTodayIsoDate());
    setDraftRows([makeDraftRow(workers[0] ? String(workers[0].id) : "")]);
  }

  function startEditWorker(worker: VettalWorker) {
    setShowWorkersPanel(true);
    setEditingWorkerId(worker.id);
    setWorkerNameEn(worker.name_en);
    setWorkerNameTa(worker.name_ta ?? "");
  }

  function startEditEntry(entry: VettalEntry) {
    setEditingEntry(entry);
    setEditDate(entry.work_date || getTodayIsoDate());
    setEditWorkerId(entry.worker_id ? String(entry.worker_id) : "");
    setEditWorkType(entry.work_type);
    setEditTaken(String(entry.coconuts_taken));
    setEditAdjustment(String(entry.count_adjustment));
    setEditNotes(entry.notes ?? "");
  }

  function handleAddPersonRow(workerId = "") {
    setDraftRows((prev) => [...prev, makeDraftRow(workerId)]);
  }

  function handleQuickSelectWorker(worker: VettalWorker) {
    const idStr = String(worker.id);
    setDraftRows((prev) => {
      // If there's an unfilled single row, populate it; otherwise append a new row
      const emptyIdx = prev.findIndex(
        (r) => !r.worker_id || (r.coconuts_taken === "" && r.worker_id !== idStr)
      );
      if (prev.length === 1 && !prev[0].worker_id) {
        return [{ ...prev[0], worker_id: idStr }];
      }
      if (prev.some((r) => r.worker_id === idStr)) {
        return prev;
      }
      if (emptyIdx >= 0 && !prev[emptyIdx].worker_id) {
        return prev.map((r, i) =>
          i === emptyIdx ? { ...r, worker_id: idStr } : r
        );
      }
      return [...prev, makeDraftRow(idStr)];
    });
  }

  function handleUpdateDraftRow(
    key: string,
    field: keyof Omit<EntryDraftRow, "key">,
    value: string
  ) {
    setDraftRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  }

  function handleRemoveDraftRow(key: string) {
    setDraftRows((prev) =>
      prev.length <= 1 ? prev : prev.filter((row) => row.key !== key)
    );
  }

  const draftTotalTaken = draftRows.reduce(
    (sum, r) => sum + Math.max(0, Math.floor(Number(r.coconuts_taken || 0))),
    0
  );
  const draftTotalAdj = draftRows.reduce(
    (sum, r) => sum + Math.trunc(Number(r.count_adjustment || 0)),
    0
  );
  const rawPreviewRemaining = activeLotData
    ? activeLotData.stats.remainingCoconuts + draftTotalAdj - draftTotalTaken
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
              {tLabel(language, "Odaiyal", "உடையாள்")}
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              {isWorkerRole
                ? tLabel(
                    language,
                    "Select a batch to log daily Coconut Cutting or Coconut Odaiyal counts.",
                    "தினசரி தேங்காய் வெட்டுதல் அல்லது உடையாள் எண்ணிக்கையைப் பதிவு செய்ய ஒரு தொகுப்பைத் தேர்ந்தெடுக்கவும்."
                  )
                : tLabel(
                    language,
                    "Log multiple workers per batch each day, track per-person totals, and edit counts anytime.",
                    "ஒரு தொகுப்பில் பல பணியாளர்களின் தினசரி கணக்கைப் பதிவு செய்து, நபர் வாரியான மொத்தத்தையும் மீதமுள்ள தேங்காய்களையும் கண்காணிக்கவும்."
                  )}
            </p>
          </div>

          {canManage ? (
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
          ) : null}
        </div>

        {/* Worker Directory Panel (Admin / Management / Staff only) */}
        {canManage && showWorkersPanel ? (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
            <h2 className="text-sm font-bold text-stone-950">
              {editingWorkerId !== null
                ? tLabel(language, "Edit Worker Name", "பணியாளர் பெயரை திருத்து")
                : tLabel(
                    language,
                    "Saved Workers / Family Members (English & தமிழ்)",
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
                          "No workers added yet. Add names above to enable quick-select pills.",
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
                          {worker.name_ta?.trim()
                            ? worker.name_ta
                            : getLocalizedName("ta", worker.name_en, null) !==
                                worker.name_en
                              ? getLocalizedName("ta", worker.name_en, null)
                              : "—"}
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
              htmlFor="odaiyal_owner_search"
              className="block text-xs font-bold uppercase tracking-wide text-stone-900"
            >
              {tLabel(
                language,
                "Search Owner Name",
                "உரிமையாளர் பெயரால் தேடு"
              )}
            </label>
            <input
              id="odaiyal_owner_search"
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
                { key: "all", en: "All Batches", ta: "அனைத்தும்" },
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

        {/* Batch Cards */}
        {filteredLots.length === 0 ? (
          <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-sm text-stone-600">
            {tLabel(
              language,
              "No matching coconut batches found.",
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

                    <dl
                      className={`mt-4 grid gap-2 text-xs ${
                        isWorkerRole ? "grid-cols-2" : "grid-cols-3"
                      }`}
                    >
                      <div className="rounded-lg border border-stone-200 bg-white p-2.5">
                        <dt className="text-[11px] text-stone-600">
                          {tLabel(language, "Total", "மொத்தம்")}
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-stone-950">
                          {numFmt.format(lot.coconut_count)}
                        </dd>
                      </div>

                      {!isWorkerRole ? (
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
                      ) : null}

                      <div
                        className={
                          isCompleted
                            ? "rounded-lg border border-emerald-300 bg-emerald-100/70 p-2.5"
                            : "rounded-lg border border-amber-300 bg-amber-50 p-2.5"
                        }
                      >
                        <dt className="text-[11px] text-stone-700">
                          {tLabel(language, "Remaining", "மீதம்")}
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
                    {tLabel(language, "Done / Entry", "முடிந்தது / பதிவு")}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* "Done / Entry" Modal: Multi-Person Entry + Per-Person Breakdown + Edit/Delete Log */}
      {activeLotData ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="odaiyal-modal-title"
        >
          <div
            className="fixed inset-0 bg-stone-950/50 backdrop-blur-[1px]"
            onClick={() => {
              setActiveLotId(null);
              setEditingEntry(null);
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-stone-300 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-4">
              <div>
                <h2
                  id="odaiyal-modal-title"
                  className="text-lg font-bold text-stone-950"
                >
                  {tLabel(language, "Odaiyal Entry", "உடையாள் பதிவு")} ·{" "}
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
                  · {tLabel(language, "Remaining Now", "தற்போதைய மீதம்")}:{" "}
                  <strong className="text-emerald-900">
                    {numFmt.format(activeLotData.stats.remainingCoconuts)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveLotId(null);
                  setEditingEntry(null);
                }}
                aria-label={tLabel(language, "Close", "மூடு")}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-stone-300 bg-white text-sm font-bold text-stone-800 hover:bg-stone-100"
              >
                ✕
              </button>
            </div>

            {/* Multi-Person Same-Day Entry Form */}
            <form action={saveBatchEntriesAction} className="mt-4 space-y-4">
              <input type="hidden" name="lot_id" value={activeLotData.lot.id} />
              <input type="hidden" name="work_date" value={workDate} />
              <input
                type="hidden"
                name="entries_json"
                value={JSON.stringify(draftRows)}
              />

              {batchEntryState.error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-900"
                >
                  {batchEntryState.error}
                </div>
              ) : null}
              {batchEntryState.success ? (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-950"
                >
                  {batchEntryState.success}
                </div>
              ) : null}

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="w-full max-w-[220px]">
                  <label
                    htmlFor="odaiyal_work_date"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    {tLabel(language, "Date", "தேதி")}
                  </label>
                  <input
                    id="odaiyal_work_date"
                    type="date"
                    required
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-400 bg-white px-3 py-2 text-sm text-stone-950"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleAddPersonRow("")}
                  className="min-h-[44px] rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                >
                  {tLabel(
                    language,
                    "+ Add Another Person",
                    "+ மற்றொரு நபரை சேர்"
                  )}
                </button>
              </div>

              {/* Quick-Select Worker Pills */}
              {workers.length > 0 ? (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-stone-600">
                    {tLabel(
                      language,
                      "Quick-Select Worker (tap to add row):",
                      "விரைவு பணியாளர் தேர்வு (வரிசை சேர்க்க தட்டவும்):"
                    )}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {workers.map((w) => {
                      const alreadyAdded = draftRows.some(
                        (r) => r.worker_id === String(w.id)
                      );
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => handleQuickSelectWorker(w)}
                          className={
                            alreadyAdded
                              ? "rounded-full border border-emerald-700 bg-emerald-800 px-3 py-1 text-xs font-bold text-white"
                              : "rounded-full border border-stone-300 bg-stone-50 px-3 py-1 text-xs font-semibold text-stone-900 transition hover:border-emerald-700 hover:bg-emerald-50"
                          }
                        >
                          {getLocalizedWorkerName(language, w)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : canManage ? (
                <p className="text-xs text-amber-900">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveLotId(null);
                      setShowWorkersPanel(true);
                    }}
                    className="font-bold underline"
                  >
                    {tLabel(
                      language,
                      "+ Add worker names first",
                      "+ முதலில் பணியாளர் பெயர்களைச் சேர்க்கவும்"
                    )}
                  </button>
                </p>
              ) : null}

              {/* Multi-Row Entries List */}
              <div className="space-y-3">
                {draftRows.map((row, idx) => (
                  <div
                    key={row.key}
                    className="rounded-xl border border-stone-300 bg-stone-50 p-3.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                        {tLabel(language, `Person #${idx + 1}`, `நபர் #${idx + 1}`)}
                      </span>
                      {draftRows.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftRow(row.key)}
                          className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-800 hover:bg-red-100"
                        >
                          {tLabel(language, "Remove", "நீக்கு")}
                        </button>
                      ) : null}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      <div>
                        <label
                          htmlFor={`worker_${row.key}`}
                          className="block text-[11px] font-bold text-stone-800"
                        >
                          {tLabel(language, "Worker Name", "பணியாளர் பெயர்")}
                        </label>
                        <select
                          id={`worker_${row.key}`}
                          required
                          value={row.worker_id}
                          onChange={(e) =>
                            handleUpdateDraftRow(
                              row.key,
                              "worker_id",
                              e.target.value
                            )
                          }
                          className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1.5 text-sm text-stone-950"
                        >
                          <option value="">
                            {tLabel(language, "Select...", "தேர்ந்தெடு...")}
                          </option>
                          {workers.map((worker) => (
                            <option key={worker.id} value={worker.id}>
                              {getLocalizedWorkerName(language, worker)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`worktype_${row.key}`}
                          className="block text-[11px] font-bold text-stone-800"
                        >
                          {tLabel(language, "Work Type", "வேலை வகை")}
                        </label>
                        <select
                          id={`worktype_${row.key}`}
                          value={row.work_type}
                          onChange={(e) =>
                            handleUpdateDraftRow(
                              row.key,
                              "work_type",
                              e.target.value
                            )
                          }
                          className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1.5 text-sm text-stone-950"
                        >
                          <option value="coconut_cutting">
                            {tLabel(
                              language,
                              "Coconut Cutting",
                              "தேங்காய் வெட்டுதல்"
                            )}
                          </option>
                          <option value="coconut_odaiyaal">
                            {tLabel(
                              language,
                              "Coconut Odaiyal",
                              "தேங்காய் உடையாள்"
                            )}
                          </option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`taken_${row.key}`}
                          className="block text-[11px] font-bold text-stone-800"
                        >
                          {tLabel(language, "Count Taken", "எடுத்த எண்ணிக்கை")}
                        </label>
                        <input
                          id={`taken_${row.key}`}
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          required
                          value={row.coconuts_taken}
                          onChange={(e) =>
                            handleUpdateDraftRow(
                              row.key,
                              "coconuts_taken",
                              e.target.value
                            )
                          }
                          placeholder="e.g. 250"
                          className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1.5 text-sm text-stone-950"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`adj_${row.key}`}
                          className="block text-[11px] font-bold text-stone-800"
                        >
                          {tLabel(language, "Diff / Adj", "வேறுபாடு")}
                        </label>
                        <input
                          id={`adj_${row.key}`}
                          type="number"
                          inputMode="numeric"
                          step="1"
                          value={row.count_adjustment}
                          onChange={(e) =>
                            handleUpdateDraftRow(
                              row.key,
                              "count_adjustment",
                              e.target.value
                            )
                          }
                          className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1.5 text-sm text-stone-950"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`note_${row.key}`}
                          className="block text-[11px] font-bold text-stone-800"
                        >
                          {tLabel(language, "Note (Opt.)", "குறிப்பு")}
                        </label>
                        <input
                          id={`note_${row.key}`}
                          type="text"
                          value={row.notes}
                          onChange={(e) =>
                            handleUpdateDraftRow(
                              row.key,
                              "notes",
                              e.target.value
                            )
                          }
                          placeholder={tLabel(language, "Remark", "குறிப்பு")}
                          className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1.5 text-sm text-stone-950"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Live Remaining Preview */}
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
                        "Remaining Coconuts (After Saving)",
                        "மீதமுள்ள தேங்காய்கள் (சேமித்த பின்)"
                      )}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-stone-700">
                      {numFmt.format(activeLotData.stats.remainingCoconuts)}
                      {draftTotalAdj !== 0
                        ? ` ${draftTotalAdj > 0 ? "+" : "−"} ${numFmt.format(Math.abs(draftTotalAdj))}`
                        : ""}{" "}
                      − {numFmt.format(draftTotalTaken)} ={" "}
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
                      `Total taken exceeds remaining by ${numFmt.format(Math.abs(rawPreviewRemaining))}. Add +${Math.abs(rawPreviewRemaining)} in Diff/Adj if actual batch had extra coconuts.`,
                      `மீதமுள்ளதை விட ${numFmt.format(Math.abs(rawPreviewRemaining))} அதிகம். கூடுதல் தேங்காய் இருந்தால் +${Math.abs(rawPreviewRemaining)} என பதிவு செய்யவும்.`
                    )}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveLotId(null);
                    setEditingEntry(null);
                  }}
                  className="min-h-[44px] rounded-xl border border-stone-400 bg-white px-4 py-2 text-sm font-bold text-stone-900 hover:bg-stone-100"
                >
                  {tLabel(language, "Close", "மூடு")}
                </button>
                <button
                  type="submit"
                  disabled={isSavingBatch || Boolean(schemaNotice)}
                  className="min-h-[44px] rounded-xl bg-emerald-800 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
                >
                  {isSavingBatch
                    ? tLabel(language, "Saving...", "சேமிக்கிறது...")
                    : draftRows.length > 1
                      ? tLabel(
                          language,
                          `Save ${draftRows.length} Entries`,
                          `${draftRows.length} பதிவுகளை சேமி`
                        )
                      : tLabel(language, "Save Entry", "பதிவை சேமி")}
                </button>
              </div>
            </form>

            {/* Per-Person Running Total Breakdown */}
            <div className="mt-6 border-t border-stone-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-950">
                  {tLabel(
                    language,
                    "Person-wise Breakdown (Running Totals)",
                    "நபர் வாரியான மொத்த விவரம்"
                  )}
                </h3>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-950">
                  {tLabel(language, "Overall Remaining", "மொத்த மீதம்")}:{" "}
                  {numFmt.format(activeLotData.stats.remainingCoconuts)}
                </span>
              </div>

              <div className="mt-3 overflow-x-auto rounded-xl border border-stone-300">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-stone-100 uppercase tracking-wide text-stone-700">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Person Name", "நபர் பெயர்")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Entries", "பதிவுகள்")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Total Taken", "மொத்தம் எடுத்தவை")}
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-bold">
                        {tLabel(language, "Adjustments", "வேறுபாடுகள்")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {personBreakdown.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-stone-600"
                        >
                          {tLabel(
                            language,
                            "No person entries logged for this batch yet.",
                            "இந்த தொகுப்பில் இன்னும் பதிவுகள் இல்லை."
                          )}
                        </td>
                      </tr>
                    ) : (
                      personBreakdown.map((p) => (
                        <tr key={p.key} className="border-t border-stone-200">
                          <td className="px-3 py-2.5 font-bold text-stone-950">
                            {getLocalizedName(language, p.nameEn, p.nameTa)}
                          </td>
                          <td className="px-3 py-2.5 text-stone-700">
                            {p.entryCount}
                          </td>
                          <td className="px-3 py-2.5 font-bold text-emerald-900">
                            {numFmt.format(p.totalTaken)}
                          </td>
                          <td className="px-3 py-2.5 text-stone-700">
                            {p.totalAdj > 0 ? `+${p.totalAdj}` : p.totalAdj}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Inline Edit Form (Admin / Management / Staff only) */}
            {canManage && editingEntry ? (
              <form
                action={updateEntryAction}
                className="mt-5 space-y-3 rounded-xl border-2 border-amber-500 bg-amber-50 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-amber-950">
                    {tLabel(
                      language,
                      "Edit Saved Entry",
                      "சேமித்த பதிவை திருத்து"
                    )}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setEditingEntry(null)}
                    className="rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs font-bold text-stone-900"
                  >
                    {tLabel(language, "Cancel", "ரத்து")}
                  </button>
                </div>

                <input type="hidden" name="entry_id" value={editingEntry.id} />

                {editEntryState.error ? (
                  <p className="text-xs font-medium text-red-800">
                    {editEntryState.error}
                  </p>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-800">
                      {tLabel(language, "Date", "தேதி")}
                    </label>
                    <input
                      name="work_date"
                      type="date"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs text-stone-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-800">
                      {tLabel(language, "Worker", "பணியாளர்")}
                    </label>
                    <select
                      name="worker_id"
                      required
                      value={editWorkerId}
                      onChange={(e) => setEditWorkerId(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs text-stone-950"
                    >
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {getLocalizedWorkerName(language, w)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-800">
                      {tLabel(language, "Work Type", "வேலை வகை")}
                    </label>
                    <select
                      name="work_type"
                      value={editWorkType}
                      onChange={(e) =>
                        setEditWorkType(e.target.value as VettalWorkType)
                      }
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs text-stone-950"
                    >
                      <option value="coconut_cutting">
                        {tLabel(language, "Coconut Cutting", "தேங்காய் வெட்டுதல்")}
                      </option>
                      <option value="coconut_odaiyaal">
                        {tLabel(language, "Coconut Odaiyal", "தேங்காய் உடையாள்")}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-800">
                      {tLabel(language, "Count Taken", "எடுத்தவை")}
                    </label>
                    <input
                      name="coconuts_taken"
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={editTaken}
                      onChange={(e) => setEditTaken(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs text-stone-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-800">
                      {tLabel(language, "Diff / Adj", "வேறுபாடு")}
                    </label>
                    <input
                      name="count_adjustment"
                      type="number"
                      step="1"
                      value={editAdjustment}
                      onChange={(e) => setEditAdjustment(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs text-stone-950"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-[11px] font-bold text-stone-800">
                      {tLabel(language, "Note", "குறிப்பு")}
                    </label>
                    <input
                      name="notes"
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs text-stone-950"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isUpdatingEntry}
                    className="min-h-[40px] rounded-lg bg-emerald-800 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {isUpdatingEntry
                      ? tLabel(language, "Saving...", "சேமிக்கிறது...")
                      : tLabel(language, "Save Changes", "மாற்றங்களை சேமி")}
                  </button>
                </div>
              </form>
            ) : null}

            {/* Daily Log / Entry History Table */}
            <div className="mt-5 border-t border-stone-200 pt-4">
              <h3 className="text-sm font-bold text-stone-950">
                {tLabel(
                  language,
                  `Daily Entries Log (${activeLotData.lotEntries.length})`,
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
                        {tLabel(language, "Person Name", "நபர் பெயர்")}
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
                      {canManage ? (
                        <th
                          scope="col"
                          className="px-3 py-2.5 text-right font-bold"
                        >
                          {tLabel(language, "Actions", "செயல்கள்")}
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {activeLotData.lotEntries.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canManage ? 7 : 6}
                          className="px-3 py-4 text-center text-stone-600"
                        >
                          {tLabel(
                            language,
                            "No daily entries logged for this batch yet.",
                            "இந்த தொகுப்பில் தினசரி பதிவுகள் இன்னும் இல்லை."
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
                          {canManage ? (
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditEntry(entry)}
                                  className="min-h-[32px] rounded-lg border border-stone-400 bg-white px-2.5 py-1 text-xs font-bold text-stone-900 hover:bg-stone-100"
                                >
                                  {tLabel(language, "Edit", "திருத்து")}
                                </button>
                                <DeleteEntryButton
                                  entryId={entry.id}
                                  language={language}
                                  onDeleted={() => router.refresh()}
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
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
