import {
  DEFAULT_COPRA_RATES,
  reconcileSavedBatchTotals,
} from "@/lib/copra/calculator";
import type {
  CopraMakingBatch,
  CopraOutputBatch,
  IncomingLot,
} from "@/types/database";

export interface CopraHistoryBatchEntry {
  id: number;
  batchDate: string;
  copraWeightKg: number;
  copraMarketPrice: number;
  copraValue: number;
  completedAt: string;
  note: string | null;
}

export interface CopraHistoryLotGroup {
  key: string;
  lotId: number;
  ownerName: string;
  ownerNameTa?: string | null;
  lotDate: string;
  coconutCount: number;
  batches: CopraHistoryBatchEntry[];
  totalCopraWeightKg: number;
  totalCopraValue: number;
  shellWeightKg: number;
  shellMarketPrice: number;
  shellValue: number;
  copraPercentage: number;
  totalSpend: number;
  totalReturn: number;
  netProfitLoss: number;
  lotCompleted: boolean;
  isIceCreamShell: boolean;
  iceCreamCoconutCount: number;
  remainingCopraCoconuts: number;
  selectedShellCount: number;
  iceCreamShellValue: number;
  amountToReturnToFather: number;
  fatherTotalReturn: number;
  fatherProfitLoss: number;
  iceCreamCuttingRate: number;
  iceCreamCuttingCost: number;
  iceCreamExtraExpense: number;
  yourTotalExtraExpense: number;
  yourSpend: number;
  yourReturn: number;
  yourProfitLoss: number;
  latestCompletedAt: string;
  sortId: number;
  note: string | null;
}

function toTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function compareDescByTimeAndId(
  aTime: string | null | undefined,
  aId: number,
  bTime: string | null | undefined,
  bId: number
): number {
  const diff = toTimestampMs(bTime) - toTimestampMs(aTime);
  if (diff !== 0) return diff;
  return bId - aId;
}

export function buildGroupedHistoryLots(params: {
  lots: Array<
    Pick<
      IncomingLot,
      "id" | "delivery_date" | "supplier_name" | "supplier_name_ta" | "coconut_count"
    >
  >;
  batches: CopraMakingBatch[];
  doneOutputs: CopraOutputBatch[];
  defaultCuttingRate?: number;
}): CopraHistoryLotGroup[] {
  const defaultCuttingRate =
    params.defaultCuttingRate ?? DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate;
  const lotMap = new Map(params.lots.map((l) => [Number(l.id), l]));
  const parentByLot = new Map(params.batches.map((b) => [Number(b.lot_id), b]));

  const outputsByLot = new Map<number, CopraHistoryBatchEntry[]>();
  for (const ob of params.doneOutputs) {
    const lotId = Number(ob.lot_id);
    if (!lotMap.has(lotId)) continue;
    const list = outputsByLot.get(lotId) ?? [];
    const w = Number(ob.copra_weight_kg ?? 0);
    const p = Number(ob.copra_market_price ?? 0);
    list.push({
      id: ob.id,
      batchDate: ob.batch_date,
      copraWeightKg: w,
      copraMarketPrice: p,
      copraValue: Math.round(w * p * 100) / 100,
      completedAt: ob.completed_at ?? ob.created_at,
      note: ob.notes ?? null,
    });
    outputsByLot.set(lotId, list);
  }

  const groups: CopraHistoryLotGroup[] = [];
  const handledLotIds = new Set<number>();

  function createGroup(
    lotId: number,
    lotBatches: CopraHistoryBatchEntry[],
    parent: CopraMakingBatch | undefined
  ): CopraHistoryLotGroup | null {
    const lot = lotMap.get(lotId);
    if (!lot) return null;

    lotBatches.sort((a, b) =>
      compareDescByTimeAndId(a.completedAt, a.id, b.completedAt, b.id)
    );

    const shellW = Number(parent?.shell_weight_kg ?? 0);
    const shellP = Number(parent?.shell_market_price ?? 0);
    const lotCompleted = Boolean(
      parent?.is_completed || parent?.ice_cream_completed
    );

    const batchCopraWeight =
      Math.round(
        lotBatches.reduce((sum, b) => sum + b.copraWeightKg, 0) * 100
      ) / 100;
    const batchCopraValue =
      Math.round(lotBatches.reduce((sum, b) => sum + b.copraValue, 0) * 100) /
      100;

    const fallbackWeight = Number(parent?.copra_weight_kg ?? 0);
    const fallbackPrice = Number(parent?.copra_market_price ?? 0);
    const totalCopraWeightKg =
      lotBatches.length > 0 ? batchCopraWeight : fallbackWeight;
    const totalCopraValue =
      lotBatches.length > 0
        ? batchCopraValue
        : Math.round(fallbackWeight * fallbackPrice * 100) / 100;

    const candidates: Array<{ time: string; id: number }> = [];
    for (const b of lotBatches) {
      candidates.push({ time: b.completedAt, id: b.id });
    }
    if (parent) {
      const parentTime =
        parent.ice_cream_completed_at ??
        parent.completed_at ??
        parent.updated_at;
      if (parentTime) {
        candidates.push({ time: parentTime, id: parent.id });
      }
    }
    candidates.sort((a, b) => compareDescByTimeAndId(a.time, a.id, b.time, b.id));
    const latest = candidates[0] ?? { time: "", id: parent?.id ?? lotId };

    const coconutCount = Number(lot.coconut_count ?? 0);
    const reconciled = parent
      ? reconcileSavedBatchTotals(parent, coconutCount, defaultCuttingRate)
      : null;

    return {
      key: `lot-group-${lotId}`,
      lotId,
      ownerName: lot.supplier_name,
      ownerNameTa: lot.supplier_name_ta ?? null,
      lotDate: lot.delivery_date,
      coconutCount,
      batches: lotBatches,
      totalCopraWeightKg,
      totalCopraValue,
      shellWeightKg: shellW,
      shellMarketPrice: shellP,
      shellValue: Math.round(shellW * shellP * 100) / 100,
      copraPercentage: Number(parent?.copra_percentage ?? 0),
      totalSpend: reconciled ? reconciled.totalSpend : 0,
      totalReturn: reconciled ? reconciled.totalReturn : 0,
      netProfitLoss: reconciled ? reconciled.netProfitLoss : 0,
      lotCompleted,
      isIceCreamShell: Boolean(parent?.ice_cream_shell_enabled),
      iceCreamCoconutCount: reconciled
        ? reconciled.iceCreamCoconutCount
        : Number(parent?.ice_cream_coconut_count ?? 0),
      remainingCopraCoconuts: reconciled
        ? reconciled.remainingCopraCoconuts
        : Number(parent?.remaining_copra_coconuts ?? 0),
      selectedShellCount: Number(parent?.selected_shell_count ?? 0),
      iceCreamShellValue: Number(parent?.ice_cream_shell_value ?? 0),
      amountToReturnToFather: reconciled
        ? reconciled.amountToReturnToFather
        : 0,
      fatherTotalReturn: reconciled ? reconciled.fatherTotalReturn : 0,
      fatherProfitLoss: reconciled ? reconciled.fatherProfitLoss : 0,
      iceCreamCuttingRate: reconciled
        ? reconciled.iceCreamCuttingRate
        : defaultCuttingRate,
      iceCreamCuttingCost: reconciled ? reconciled.iceCreamCuttingCost : 0,
      iceCreamExtraExpense: reconciled ? reconciled.iceCreamExtraExpense : 0,
      yourTotalExtraExpense: reconciled ? reconciled.yourTotalExtraExpense : 0,
      yourSpend: reconciled ? reconciled.yourSpend : 0,
      yourReturn: reconciled ? reconciled.yourReturn : 0,
      yourProfitLoss: reconciled ? reconciled.yourProfitLoss : 0,
      latestCompletedAt: latest.time,
      sortId: latest.id,
      note: parent?.notes ?? null,
    };
  }

  for (const [lotId, lotBatches] of outputsByLot.entries()) {
    handledLotIds.add(lotId);
    const group = createGroup(lotId, lotBatches, parentByLot.get(lotId));
    if (group) groups.push(group);
  }

  // Fallback for completed lots (including Ice Cream Shell lots) that had no copra_output_batches rows
  for (const parent of params.batches) {
    const lotId = Number(parent.lot_id);
    const isCompletedLot = Boolean(
      parent.is_completed || parent.ice_cream_completed
    );
    if (!isCompletedLot || handledLotIds.has(lotId)) continue;
    const group = createGroup(lotId, [], parent);
    if (group) groups.push(group);
  }

  groups.sort((a, b) =>
    compareDescByTimeAndId(
      a.latestCompletedAt,
      a.sortId,
      b.latestCompletedAt,
      b.sortId
    )
  );

  return groups;
}
