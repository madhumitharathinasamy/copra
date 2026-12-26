import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import {
  calculateCopraMaking,
  calculateIceCreamShellSplit,
  DEFAULT_COPRA_RATES,
} from "@/lib/copra/calculator";
import { getIceCreamCuttingRate } from "@/lib/copra/queries";
import { getTodayIsoDate } from "@/lib/lots/dates";
import type { CopraOutputBatch } from "@/types/database";

export interface SaveCopraBatchResult {
  error?: string;
  success?: string;
  lotCompleted?: boolean;
  outputBatches?: CopraOutputBatch[];
}

interface ParsedCopraOutputBatch {
  id: number | null;
  batch_date: string;
  copra_weight_kg: number;
  copra_market_price: number;
  notes: string | null;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseNonNegative(raw: unknown, label: string): {
  value?: number;
  error?: string;
} {
  const parsed = Number(raw ?? 0);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { error: `${label} must be a valid non-negative number.` };
  }
  return { value: Math.round(parsed * 100) / 100 };
}

function parseNonNegativeInt(
  raw: unknown,
  label: string
): { value?: number; error?: string } {
  const parsed = Number(raw ?? 0);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return { error: `${label} must be a non-negative whole number.` };
  }
  return { value: parsed };
}

function parseFiniteSigned(
  raw: unknown,
  label: string
): { value?: number; error?: string } {
  const parsed = Number(raw ?? 0);
  if (!Number.isFinite(parsed)) {
    return { error: `${label} must be a valid number.` };
  }
  return { value: Math.round(parsed * 100) / 100 };
}
function parseCopraBatches(values: Record<string, unknown>): {
  batches?: ParsedCopraOutputBatch[];
  error?: string;
} {
  const rawBatches = values.copra_batches;

  if (Array.isArray(rawBatches)) {
    const parsedList: ParsedCopraOutputBatch[] = [];
    for (let i = 0; i < rawBatches.length; i += 1) {
      const item = (rawBatches[i] ?? {}) as Record<string, unknown>;
      const batchDate = String(item.batch_date ?? "").trim();
      if (!ISO_DATE_PATTERN.test(batchDate)) {
        return {
          error: `Copra Batch #${i + 1} date must be a valid YYYY-MM-DD date.`,
        };
      }

      const w = parseNonNegative(
        item.copra_weight_kg,
        `Copra Batch #${i + 1} weight`
      );
      if (w.error) return { error: w.error };

      const p = parseNonNegative(
        item.copra_market_price,
        `Copra Batch #${i + 1} market price`
      );
      if (p.error) return { error: p.error };

      const rawId = Number(item.id ?? 0);
      const batchId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;
      const batchNotes = String(item.notes ?? "").trim() || null;

      parsedList.push({
        id: batchId,
        batch_date: batchDate,
        copra_weight_kg: w.value!,
        copra_market_price: p.value!,
        notes: batchNotes,
      });
    }

    return { batches: parsedList };
  }

  const w = parseNonNegative(values.copra_weight_kg, "Copra weight");
  if (w.error) return { error: w.error };

  const p = parseNonNegative(values.copra_market_price, "Copra market price");
  if (p.error) return { error: p.error };

  const fallbackDate = String(values.batch_date ?? getTodayIsoDate()).trim();
  if (!ISO_DATE_PATTERN.test(fallbackDate)) {
    return { error: "Batch date must be a valid YYYY-MM-DD date." };
  }

  return {
    batches: [
      {
        id: null,
        batch_date: fallbackDate,
        copra_weight_kg: w.value!,
        copra_market_price: p.value!,
        notes: null,
      },
    ],
  };
}

export async function saveCopraBatchFromValues(
  values: Record<string, unknown>
): Promise<{ status: number; body: SaveCopraBatchResult }> {
  const { userId, profile } = await getAuthProfile();
  if (
    !userId ||
    !isProfileApproved(profile) ||
    !profile?.role ||
    !["admin", "management"].includes(profile.role)
  ) {
    return {
      status: 403,
      body: {
        error:
          "Unauthorized: Copra Making is strictly restricted to admin and management roles.",
      },
    };
  }

  const lotId = Number(values.lot_id ?? 0);
  if (!Number.isInteger(lotId) || lotId <= 0) {
    return { status: 400, body: { error: "Select a valid incoming lot." } };
  }

  const coconutWeight = parseNonNegative(
    values.coconut_weight_kg,
    "Weight of coconuts"
  );
  if (coconutWeight.error) return { status: 400, body: { error: coconutWeight.error } };

  const coconutPrice = parseNonNegative(
    values.coconut_market_price,
    "Coconut market price"
  );
  if (coconutPrice.error) return { status: 400, body: { error: coconutPrice.error } };

  const vettalRate = parseNonNegative(values.vettal_rate_per_1000, "Vettal rate");
  if (vettalRate.error) return { status: 400, body: { error: vettalRate.error } };

  const uriAalRate = parseNonNegative(values.uri_aal_rate_per_1000, "Uri aal rate");
  if (uriAalRate.error) return { status: 400, body: { error: uriAalRate.error } };

  const driverFee = parseNonNegative(values.driver_fee, "Driver fee");
  if (driverFee.error) return { status: 400, body: { error: driverFee.error } };

  const eathuKooliRate = parseNonNegative(
    values.eathu_kooli_rate_per_1000,
    "Eathu kooli rate"
  );
  if (eathuKooliRate.error) return { status: 400, body: { error: eathuKooliRate.error } };

  const odaiAalRate = parseNonNegative(
    values.odai_aal_rate_per_1000,
    "Odai aal rate"
  );
  if (odaiAalRate.error) return { status: 400, body: { error: odaiAalRate.error } };

  const otherExpenses = parseNonNegative(
    values.other_expenses ?? 0,
    "Other expenses (actual amount)"
  );
  if (otherExpenses.error) {
    return { status: 400, body: { error: otherExpenses.error } };
  }

  const huskCountRaw = Number(values.husk_count ?? 0);
  if (!Number.isInteger(huskCountRaw) || huskCountRaw < 0) {
    return {
      status: 400,
      body: { error: "Husk count must be a non-negative integer." },
    };
  }

  const huskPrice = parseNonNegative(
    values.husk_market_price,
    "Husk market price"
  );
  if (huskPrice.error) return { status: 400, body: { error: huskPrice.error } };

  const shellWeight = parseNonNegative(values.shell_weight_kg, "Shell weight");
  if (shellWeight.error) return { status: 400, body: { error: shellWeight.error } };

  const shellPrice = parseNonNegative(
    values.shell_market_price,
    "Shell market price"
  );
  if (shellPrice.error) return { status: 400, body: { error: shellPrice.error } };

  let normalShellCount: number | null = null;
  if (
    values.normal_shell_count !== undefined &&
    values.normal_shell_count !== null &&
    String(values.normal_shell_count).trim() !== ""
  ) {
    const parsedNormalShellCount = parseNonNegativeInt(
      values.normal_shell_count,
      "Normal shell count"
    );
    if (parsedNormalShellCount.error) {
      return { status: 400, body: { error: parsedNormalShellCount.error } };
    }
    normalShellCount = parsedNormalShellCount.value!;
  }

  const parsedActiveBatches = parseCopraBatches(values);
  if (parsedActiveBatches.error || !parsedActiveBatches.batches) {
    return {
      status: 400,
      body: { error: parsedActiveBatches.error ?? "Invalid copra batches." },
    };
  }

  const completeLot = values.complete_lot === true;
  const completeIceCream = values.complete_ice_cream === true;
  const iceCreamEnabled = values.ice_cream_shell_enabled === true;
  const markBatchIndex =
    typeof values.mark_batch_index === "number" &&
    Number.isInteger(values.mark_batch_index)
      ? values.mark_batch_index
      : null;

  const icCoconuts = parseNonNegativeInt(
    values.ice_cream_coconut_count,
    "Selected coconuts for ice cream shell"
  );
  if (icCoconuts.error) return { status: 400, body: { error: icCoconuts.error } };

  const icShellCount = parseNonNegativeInt(
    values.selected_shell_count,
    "Selected ice cream shell count"
  );
  if (icShellCount.error) {
    return { status: 400, body: { error: icShellCount.error } };
  }

  const icShellPrice = parseNonNegative(
    values.shell_price_per_shell ?? 8,
    "Ice cream shell price per shell"
  );
  if (icShellPrice.error) {
    return { status: 400, body: { error: icShellPrice.error } };
  }

  const fatherCopraWeight = parseNonNegative(
    values.father_copra_weight_kg,
    "Father copra tally weight"
  );
  if (fatherCopraWeight.error) {
    return { status: 400, body: { error: fatherCopraWeight.error } };
  }

  const refCopraRate = parseNonNegative(
    values.reference_copra_rate ?? 144,
    "Reference market copra rate"
  );
  if (refCopraRate.error) {
    return { status: 400, body: { error: refCopraRate.error } };
  }

  const settleCopraRate = parseNonNegative(
    values.settlement_copra_rate ?? 140,
    "Discounted settlement copra rate"
  );
  if (settleCopraRate.error) {
    return { status: 400, body: { error: settleCopraRate.error } };
  }

  const fatherNormalShellWeight =
    values.father_normal_shell_weight_kg !== undefined &&
    values.father_normal_shell_weight_kg !== null &&
    String(values.father_normal_shell_weight_kg).trim() !== ""
      ? parseNonNegative(
          values.father_normal_shell_weight_kg,
          "Normal shell weight"
        )
      : { value: fatherCopraWeight.value! };
  if (fatherNormalShellWeight.error) {
    return { status: 400, body: { error: fatherNormalShellWeight.error } };
  }

  const fatherNormalShellRate = parseNonNegative(
    values.father_normal_shell_rate ?? values.shell_market_price ?? 0,
    "Normal shell market rate"
  );
  if (fatherNormalShellRate.error) {
    return { status: 400, body: { error: fatherNormalShellRate.error } };
  }

  const fatherDeductions = parseFiniteSigned(
    values.father_deductions,
    "Father deductions / weight adjustment"
  );
  if (fatherDeductions.error) {
    return { status: 400, body: { error: fatherDeductions.error } };
  }

  const icExtraExpense = parseNonNegative(
    values.ice_cream_extra_expense,
    "Your extra shell making expense"
  );
  if (icExtraExpense.error) {
    return { status: 400, body: { error: icExtraExpense.error } };
  }

  const defaultCuttingRate = await getIceCreamCuttingRate();
  const icCuttingRate =
    values.ice_cream_cutting_rate !== undefined &&
    values.ice_cream_cutting_rate !== null &&
    String(values.ice_cream_cutting_rate).trim() !== ""
      ? parseNonNegative(
          values.ice_cream_cutting_rate,
          "Ice cream shell cutting rate (₹ / coconut)"
        )
      : { value: defaultCuttingRate };
  if (icCuttingRate.error) {
    return { status: 400, body: { error: icCuttingRate.error } };
  }

  const notes = String(values.notes ?? "").trim() || null;

  const supabase = await createClient();
  const { data: lotRow, error: lotError } = await supabase
    .from("incoming_lots")
    .select("id, supplier_name, delivery_date, coconut_count")
    .eq("id", lotId)
    .maybeSingle();

  if (lotError || !lotRow) {
    return {
      status: 404,
      body: { error: "Selected incoming lot was not found." },
    };
  }

  const lotCoconutCount = Number(lotRow.coconut_count ?? 0);
  if (iceCreamEnabled && icCoconuts.value! > lotCoconutCount) {
    return {
      status: 400,
      body: {
        error: `Selected ice cream coconuts (${icCoconuts.value}) cannot exceed total lot coconuts (${lotCoconutCount}).`,
      },
    };
  }

  const { data: existingOutputRows, error: existingOutputError } =
    await supabase
      .from("copra_output_batches")
      .select("*")
      .eq("lot_id", lotId)
      .order("batch_date", { ascending: true })
      .order("id", { ascending: true });

  if (existingOutputError) {
    return {
      status: 500,
      body: {
        error: `Copra batches table error (${existingOutputError.message}). Run the updated db/schema.sql in Supabase SQL Editor.`,
      },
    };
  }

  const allExisting = (existingOutputRows ?? []) as CopraOutputBatch[];
  const existingDoneBatches = allExisting.filter((b) => b.is_done);
  const oldActiveIds = allExisting.filter((b) => !b.is_done).map((b) => b.id);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (
    !iceCreamEnabled &&
    parsedActiveBatches.batches.length === 0 &&
    existingDoneBatches.length === 0
  ) {
    return {
      status: 400,
      body: { error: "Add at least one Copra batch before saving." },
    };
  }

  const existingById = new Map(allExisting.map((r) => [r.id, r]));
  const claimedExistingIds = new Set<number>();
  const remainingActiveToDeleteIds = new Set<number>(oldActiveIds);
  const rowsToInsert: Array<{
    lot_id: number;
    batch_date: string;
    copra_weight_kg: number;
    copra_market_price: number;
    is_done: boolean;
    completed_at: string | null;
    notes: string | null;
    created_by: string;
  }> = [];

  for (let idx = 0; idx < parsedActiveBatches.batches.length; idx += 1) {
    const b = parsedActiveBatches.batches[idx];
    const markThisDone = completeLot || markBatchIndex === idx;

    // Skip empty 0kg placeholder drafts when completed batches already exist
    if (
      b.id === null &&
      existingDoneBatches.length > 0 &&
      b.copra_weight_kg === 0 &&
      b.notes === null
    ) {
      continue;
    }

    // 1. Update existing batch row in-place if ID is known
    if (b.id !== null && existingById.has(b.id)) {
      const existingRow = existingById.get(b.id)!;
      claimedExistingIds.add(b.id);
      remainingActiveToDeleteIds.delete(b.id);

      // Idempotent guard: already done -> do not create duplicates or re-complete
      if (existingRow.is_done) {
        continue;
      }

      const { error: updateBatchError } = await supabase
        .from("copra_output_batches")
        .update({
          batch_date: b.batch_date,
          copra_weight_kg: b.copra_weight_kg,
          copra_market_price: b.copra_market_price,
          is_done: markThisDone,
          completed_at: markThisDone ? nowIso : null,
          notes: b.notes,
        })
        .eq("id", b.id)
        .eq("lot_id", lotId);

      if (updateBatchError) {
        return {
          status: 500,
          body: {
            error: `Failed to update Copra batch: ${updateBatchError.message}`,
          },
        };
      }
      continue;
    }

    // 2. Idempotency guard for un-ID'd payloads (e.g., double clicks / stale retry):
    // Reuse unclaimed identical active row, or skip identical done row completed within 60s.
    const matchingActive = allExisting.find(
      (r) =>
        !r.is_done &&
        !claimedExistingIds.has(r.id) &&
        r.batch_date === b.batch_date &&
        Number(r.copra_weight_kg) === b.copra_weight_kg &&
        Number(r.copra_market_price) === b.copra_market_price &&
        (r.notes ?? null) === b.notes
    );

    if (matchingActive) {
      claimedExistingIds.add(matchingActive.id);
      remainingActiveToDeleteIds.delete(matchingActive.id);
      if (markThisDone) {
        const { error: markError } = await supabase
          .from("copra_output_batches")
          .update({
            is_done: true,
            completed_at: nowIso,
          })
          .eq("id", matchingActive.id)
          .eq("lot_id", lotId);

        if (markError) {
          return {
            status: 500,
            body: {
              error: `Failed to complete Copra batch: ${markError.message}`,
            },
          };
        }
      }
      continue;
    }

    const recentMatchingDone = allExisting.find((r) => {
      if (!r.is_done) return false;
      const doneAtMs = Date.parse(r.completed_at ?? r.created_at);
      const isRecent = Number.isFinite(doneAtMs) && nowMs - doneAtMs <= 60_000;
      return (
        isRecent &&
        r.batch_date === b.batch_date &&
        Number(r.copra_weight_kg) === b.copra_weight_kg &&
        Number(r.copra_market_price) === b.copra_market_price &&
        (r.notes ?? null) === b.notes
      );
    });

    if (recentMatchingDone) {
      continue;
    }

    rowsToInsert.push({
      lot_id: lotId,
      batch_date: b.batch_date,
      copra_weight_kg: b.copra_weight_kg,
      copra_market_price: b.copra_market_price,
      is_done: markThisDone,
      completed_at: markThisDone ? nowIso : null,
      notes: b.notes,
      created_by: profile.id,
    });
  }

  if (rowsToInsert.length > 0) {
    const { error: insertOutputsError } = await supabase
      .from("copra_output_batches")
      .insert(rowsToInsert);

    if (insertOutputsError) {
      return {
        status: 500,
        body: {
          error: `Failed to save Copra batches: ${insertOutputsError.message}`,
        },
      };
    }
  }

  const idsToDelete = Array.from(remainingActiveToDeleteIds);
  if (idsToDelete.length > 0) {
    await supabase
      .from("copra_output_batches")
      .delete()
      .in("id", idsToDelete);
  }

  const { data: latestOutputsData } = await supabase
    .from("copra_output_batches")
    .select("*")
    .eq("lot_id", lotId)
    .order("batch_date", { ascending: true })
    .order("id", { ascending: true });

  const latestOutputs = (latestOutputsData ?? []) as CopraOutputBatch[];
  const activeOutputsRemaining = latestOutputs.filter((b) => !b.is_done);
  const lotIsCompleted =
    completeLot ||
    (!iceCreamEnabled &&
      latestOutputs.length > 0 &&
      activeOutputsRemaining.length === 0);
  const iceCreamIsCompleted = Boolean(
    iceCreamEnabled && (completeLot || completeIceCream)
  );

  const { data: existingBatchState } = await supabase
    .from("copra_making_batches")
    .select("*")
    .eq("lot_id", lotId)
    .maybeSingle();

  const shouldPersistIceCreamFields =
    iceCreamEnabled || values.ice_cream_shell_enabled === false;
  const effectiveIceCreamEnabled = shouldPersistIceCreamFields
    ? iceCreamEnabled
    : Boolean(existingBatchState?.ice_cream_shell_enabled ?? false);
  const effectiveIceCreamCoconuts = effectiveIceCreamEnabled
    ? shouldPersistIceCreamFields
      ? icCoconuts.value!
      : Number(existingBatchState?.ice_cream_coconut_count ?? 0)
    : 0;
  const effectiveCuttingRate =
    shouldPersistIceCreamFields && values.ice_cream_cutting_rate !== undefined
      ? icCuttingRate.value!
      : Number(
          existingBatchState?.ice_cream_cutting_rate ??
            icCuttingRate.value ??
            DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate
        );

  const calc = calculateCopraMaking({
    coconutCount: lotCoconutCount,
    coconutWeightKg: coconutWeight.value!,
    coconutMarketPrice: coconutPrice.value!,
    vettalRatePer1000: vettalRate.value!,
    uriAalRatePer1000: uriAalRate.value!,
    driverFee: driverFee.value!,
    eathuKooliRatePer1000: eathuKooliRate.value!,
    odaiAalRatePer1000: odaiAalRate.value!,
    iceCreamShellEnabled: effectiveIceCreamEnabled,
    iceCreamCoconutCount: effectiveIceCreamCoconuts,
    otherExpenses: otherExpenses.value!,
    huskCount: huskCountRaw,
    huskMarketPrice: huskPrice.value!,
    shellWeightKg: shellWeight.value!,
    shellMarketPrice: shellPrice.value!,
    copraBatches: latestOutputs.map((b) => ({
      copraWeightKg: Number(b.copra_weight_kg),
      copraMarketPrice: Number(b.copra_market_price),
    })),
  });

  const icCalc = calculateIceCreamShellSplit(calc, lotCoconutCount, {
    iceCreamCoconutCount: icCoconuts.value!,
    selectedShellCount: icShellCount.value!,
    shellPricePerShell: icShellPrice.value!,
    fatherCopraWeightKg: fatherCopraWeight.value!,
    referenceCopraRate: refCopraRate.value!,
    settlementCopraRate: settleCopraRate.value!,
    fatherNormalShellWeightKg: fatherNormalShellWeight.value!,
    fatherNormalShellRate: fatherNormalShellRate.value!,
    fatherDeductions: fatherDeductions.value!,
    iceCreamExtraExpense: icExtraExpense.value!,
    iceCreamCuttingRate: effectiveCuttingRate,
    iceCreamShellEnabled: effectiveIceCreamEnabled,
  });

  const upsertPayload: Record<string, unknown> = {
    lot_id: lotId,
    coconut_weight_kg: coconutWeight.value!,
    coconut_market_price: coconutPrice.value!,
    vettal_rate_per_1000: vettalRate.value!,
    uri_aal_rate_per_1000: uriAalRate.value!,
    driver_fee: driverFee.value!,
    eathu_kooli_rate_per_1000: eathuKooliRate.value!,
    odai_aal_rate_per_1000: odaiAalRate.value!,
    other_expenses: calc.otherExpenses,
    husk_count: huskCountRaw,
    husk_market_price: huskPrice.value!,
    shell_weight_kg: shellWeight.value!,
    shell_market_price: shellPrice.value!,
    normal_shell_count: normalShellCount,
    copra_weight_kg: calc.totalCopraWeightKg,
    copra_market_price: calc.weightedCopraPrice,
    total_spend: calc.totalSpend,
    total_return: calc.totalReturn,
    copra_percentage: calc.copraPercentage,
    net_profit_loss: calc.netProfitLoss,
    is_completed: lotIsCompleted,
    completed_at: lotIsCompleted ? nowIso : null,
    ice_cream_shell_enabled: shouldPersistIceCreamFields
      ? iceCreamEnabled
      : Boolean(existingBatchState?.ice_cream_shell_enabled ?? false),
    ice_cream_coconut_count: shouldPersistIceCreamFields
      ? icCalc.iceCreamCoconutCount
      : Number(existingBatchState?.ice_cream_coconut_count ?? 0),
    remaining_copra_coconuts: shouldPersistIceCreamFields
      ? icCalc.remainingCopraCoconuts
      : Number(
          existingBatchState?.remaining_copra_coconuts ?? lotCoconutCount
        ),
    selected_shell_count: shouldPersistIceCreamFields
      ? icCalc.selectedShellCount
      : Number(existingBatchState?.selected_shell_count ?? 0),
    shell_price_per_shell: shouldPersistIceCreamFields
      ? icCalc.shellPricePerShell
      : Number(existingBatchState?.shell_price_per_shell ?? 8),
    ice_cream_shell_value: shouldPersistIceCreamFields
      ? icCalc.iceCreamShellValue
      : Number(existingBatchState?.ice_cream_shell_value ?? 0),
    father_copra_weight_kg: shouldPersistIceCreamFields
      ? icCalc.fatherCopraWeightKg
      : Number(existingBatchState?.father_copra_weight_kg ?? 0),
    reference_copra_rate: shouldPersistIceCreamFields
      ? icCalc.referenceCopraRate
      : Number(existingBatchState?.reference_copra_rate ?? 144),
    settlement_copra_rate: shouldPersistIceCreamFields
      ? icCalc.settlementCopraRate
      : Number(existingBatchState?.settlement_copra_rate ?? 140),
    copra_difference_value: shouldPersistIceCreamFields
      ? icCalc.copraDifferenceValue
      : Number(existingBatchState?.copra_difference_value ?? 0),
    father_normal_shell_weight_kg: shouldPersistIceCreamFields
      ? icCalc.fatherNormalShellWeightKg
      : Number(existingBatchState?.father_normal_shell_weight_kg ?? 0),
    father_normal_shell_rate: shouldPersistIceCreamFields
      ? icCalc.fatherNormalShellRate
      : Number(existingBatchState?.father_normal_shell_rate ?? 0),
    father_normal_shell_value: shouldPersistIceCreamFields
      ? icCalc.fatherNormalShellValue
      : Number(existingBatchState?.father_normal_shell_value ?? 0),
    father_deductions: shouldPersistIceCreamFields
      ? icCalc.fatherDeductions
      : Number(existingBatchState?.father_deductions ?? 0),
    amount_to_return_to_father: shouldPersistIceCreamFields
      ? icCalc.amountToReturnToFather
      : Number(existingBatchState?.amount_to_return_to_father ?? 0),
    father_profit_loss: shouldPersistIceCreamFields
      ? icCalc.fatherProfitLoss
      : Number(existingBatchState?.father_profit_loss ?? 0),
    ice_cream_extra_expense: shouldPersistIceCreamFields
      ? icCalc.iceCreamExtraExpense
      : Number(existingBatchState?.ice_cream_extra_expense ?? 0),
    ice_cream_cutting_rate: effectiveCuttingRate,
    ice_cream_cutting_cost: shouldPersistIceCreamFields
      ? icCalc.iceCreamCuttingCost
      : Number(existingBatchState?.ice_cream_cutting_cost ?? 0),
    ice_cream_copra_return: shouldPersistIceCreamFields
      ? icCalc.iceCreamCopraReturn
      : Number(existingBatchState?.ice_cream_copra_return ?? 0),
    your_spend: shouldPersistIceCreamFields
      ? icCalc.yourSpend
      : Number(existingBatchState?.your_spend ?? 0),
    your_return: shouldPersistIceCreamFields
      ? icCalc.yourReturn
      : Number(existingBatchState?.your_return ?? 0),
    your_profit_loss: shouldPersistIceCreamFields
      ? icCalc.yourProfitLoss
      : Number(existingBatchState?.your_profit_loss ?? 0),
    ice_cream_completed: iceCreamIsCompleted,
    ice_cream_completed_at: iceCreamIsCompleted ? nowIso : null,
    notes,
    updated_by: profile.id,
  };

  let { error: upsertError } = await supabase
    .from("copra_making_batches")
    .upsert(upsertPayload, { onConflict: "lot_id" });

  // Graceful fallback if ice_cream_cutting_rate / ice_cream_cutting_cost columns
  // have not been added in Supabase yet; calculated totals are still saved accurately.
  if (
    upsertError &&
    (upsertError.code === "42703" ||
      upsertError.code === "PGRST204" ||
      upsertError.message.includes("ice_cream_cutting_"))
  ) {
    const legacyPayload = { ...upsertPayload };
    delete legacyPayload.ice_cream_cutting_rate;
    delete legacyPayload.ice_cream_cutting_cost;
    const retry = await supabase
      .from("copra_making_batches")
      .upsert(legacyPayload, { onConflict: "lot_id" });
    upsertError = retry.error;
  }

  if (upsertError) {
    return {
      status: 500,
      body: {
        error: `Failed to save Copra Making summary: ${upsertError.message}`,
      },
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/copra-making");
  revalidatePath(`/dashboard/copra-making/${lotId}`);
  revalidatePath("/dashboard/ice-cream-shell");
  revalidatePath(`/dashboard/ice-cream-shell/${lotId}`);
  revalidatePath("/dashboard/copra-making/history");
  revalidatePath("/dashboard/incoming-lots");

  const actionLabel =
    lotIsCompleted || iceCreamIsCompleted
      ? "Marked Done and moved to History"
      : markBatchIndex !== null
        ? `Marked Batch #${markBatchIndex + 1} Done (moved to History)`
        : "Saved calculation";

  const summaryBanner = iceCreamEnabled
    ? `Your Net: ₹${icCalc.yourProfitLoss.toLocaleString("en-IN")} | Father Net: ₹${icCalc.fatherProfitLoss.toLocaleString("en-IN")}`
    : `Father Net: ₹${calc.netProfitLoss.toLocaleString("en-IN")}`;

  return {
    status: 200,
    body: {
      success: `${actionLabel} for ${lotRow.supplier_name} (${lotRow.delivery_date}) — ${summaryBanner}.`,
      lotCompleted: lotIsCompleted || iceCreamIsCompleted,
      outputBatches: latestOutputs,
    },
  };
}
