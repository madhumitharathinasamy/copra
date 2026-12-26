import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import {
  calculateCopraMaking,
  calculateIceCreamShellSplit,
} from "@/lib/copra/calculator";
import { getIceCreamCuttingRate } from "@/lib/copra/queries";
import { FALLBACK_COPRA_RATES, mapRpcCopraRates } from "@/lib/copra/rates";
import type { CopraMakingBatch } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    const { userId, profile } = await getAuthProfile();
    if (
      !userId ||
      !isProfileApproved(profile) ||
      !profile?.role ||
      !["admin", "management"].includes(profile.role)
    ) {
      return NextResponse.json(
        {
          error:
            "Unauthorized: Ice Cream Shell Making is strictly restricted to admin and management roles.",
        },
        { status: 403 }
      );
    }

    const payload = (await request.json()) as Record<string, unknown>;
    const lotId = Number(payload.lot_id ?? 0);
    const enabled = payload.enabled === true;

    if (!Number.isInteger(lotId) || lotId <= 0) {
      return NextResponse.json(
        { error: "Select a valid incoming lot." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: lotRow, error: lotError } = await supabase
      .from("incoming_lots")
      .select(
        "id, supplier_name, delivery_date, coconut_count, coconut_weight_kg, coconut_market_price"
      )
      .eq("id", lotId)
      .maybeSingle();

    if (lotError || !lotRow) {
      return NextResponse.json(
        { error: "Incoming lot was not found." },
        { status: 404 }
      );
    }

    const { data: existingBatchData, error: existingBatchError } =
      await supabase
        .from("copra_making_batches")
        .select("*")
        .eq("lot_id", lotId)
        .maybeSingle();

    if (existingBatchError) {
      return NextResponse.json(
        {
          error: `Database error (${existingBatchError.message}). Run the updated db/schema.sql in Supabase SQL Editor.`,
        },
        { status: 500 }
      );
    }

    let defaultRates = FALLBACK_COPRA_RATES;
    const { data: ratesData } = await supabase.rpc(
      "get_copra_making_default_rates"
    );
    if (ratesData) {
      defaultRates = mapRpcCopraRates(ratesData);
      const rpcRow = (Array.isArray(ratesData) ? ratesData[0] : ratesData) as
        | Record<string, unknown>
        | null
        | undefined;
      if (
        !rpcRow ||
        rpcRow.ice_cream_cutting_rate === undefined ||
        rpcRow.ice_cream_cutting_rate === null
      ) {
        defaultRates = {
          ...defaultRates,
          ice_cream_cutting_rate: await getIceCreamCuttingRate(),
        };
      }
    } else {
      defaultRates = {
        ...defaultRates,
        ice_cream_cutting_rate: await getIceCreamCuttingRate(),
      };
    }

    const existing = existingBatchData as CopraMakingBatch | null;
    const totalCoconuts = Number(lotRow.coconut_count ?? 0);

    const coconutWeightKg = Number(
      existing?.coconut_weight_kg ?? lotRow.coconut_weight_kg ?? 0
    );
    const coconutMarketPrice = Number(
      existing?.coconut_market_price ?? lotRow.coconut_market_price ?? 0
    );
    const vettalRate = Number(
      existing?.vettal_rate_per_1000 ?? defaultRates.vettal_rate_per_1000
    );
    const uriAalRate = Number(
      existing?.uri_aal_rate_per_1000 ?? defaultRates.uri_aal_rate_per_1000
    );
    const driverFee = Number(
      existing?.driver_fee ?? defaultRates.driver_fee
    );
    const eathuKooliRate = Number(
      existing?.eathu_kooli_rate_per_1000 ??
        defaultRates.eathu_kooli_rate_per_1000
    );
    const odaiAalRate = Number(
      existing?.odai_aal_rate_per_1000 ?? defaultRates.odai_aal_rate_per_1000
    );
    const otherExpenses = Number(existing?.other_expenses ?? 0);
    const huskCount = Number(existing?.husk_count ?? totalCoconuts);
    const huskMarketPrice = Number(
      existing?.husk_market_price ?? defaultRates.default_husk_rate
    );
    const shellWeightKg = Number(existing?.shell_weight_kg ?? 0);
    const shellMarketPrice = Number(
      existing?.shell_market_price ?? defaultRates.default_shell_rate
    );
    const copraWeightKg = Number(existing?.copra_weight_kg ?? 0);
    const copraMarketPrice = Number(
      existing?.copra_market_price ?? defaultRates.default_copra_rate
    );

    const iceCreamCoconuts = enabled
      ? Number(existing?.ice_cream_coconut_count || totalCoconuts)
      : Number(existing?.ice_cream_coconut_count ?? 0);
    const iceCreamCuttingRate = Number(
      existing?.ice_cream_cutting_rate ?? defaultRates.ice_cream_cutting_rate
    );

    const baseCalc = calculateCopraMaking({
      coconutCount: totalCoconuts,
      coconutWeightKg,
      coconutMarketPrice,
      vettalRatePer1000: vettalRate,
      uriAalRatePer1000: uriAalRate,
      driverFee,
      eathuKooliRatePer1000: eathuKooliRate,
      odaiAalRatePer1000: odaiAalRate,
      iceCreamShellEnabled: enabled,
      iceCreamCoconutCount: enabled ? iceCreamCoconuts : 0,
      otherExpenses,
      huskCount,
      huskMarketPrice,
      shellWeightKg,
      shellMarketPrice,
      copraWeightKg,
      copraMarketPrice,
    });
    const selectedShells = enabled
      ? Number(existing?.selected_shell_count || iceCreamCoconuts)
      : Number(existing?.selected_shell_count ?? 0);
    const shellPricePerShell = Number(
      existing?.shell_price_per_shell ??
        defaultRates.default_ice_cream_shell_price
    );
    const fatherCopraWeight = Number(existing?.father_copra_weight_kg ?? 0);
    const referenceCopraRate = Number(
      existing?.reference_copra_rate ??
        defaultRates.default_reference_copra_rate
    );
    const settlementCopraRate = Number(
      existing?.settlement_copra_rate ??
        defaultRates.default_settlement_copra_rate
    );
    const fatherNormalShellWeight =
      existing?.father_normal_shell_weight_kg !== undefined &&
      existing?.father_normal_shell_weight_kg !== null
        ? Number(existing.father_normal_shell_weight_kg)
        : fatherCopraWeight;
    const fatherNormalShellRate = Number(
      existing?.father_normal_shell_rate ??
        existing?.shell_market_price ??
        defaultRates.default_shell_rate
    );
    const fatherDeductions = Number(existing?.father_deductions ?? 0);
    const extraExpense = Number(existing?.ice_cream_extra_expense ?? 0);

    const icCalc = calculateIceCreamShellSplit(baseCalc, totalCoconuts, {
      iceCreamCoconutCount: iceCreamCoconuts,
      selectedShellCount: selectedShells,
      shellPricePerShell,
      fatherCopraWeightKg: fatherCopraWeight,
      referenceCopraRate,
      settlementCopraRate,
      fatherNormalShellWeightKg: fatherNormalShellWeight,
      fatherNormalShellRate,
      fatherDeductions,
      iceCreamExtraExpense: extraExpense,
      iceCreamCuttingRate,
      iceCreamShellEnabled: enabled,
    });

    const upsertPayload: Record<string, unknown> = {
      lot_id: lotId,
      coconut_weight_kg: coconutWeightKg,
      coconut_market_price: coconutMarketPrice,
      vettal_rate_per_1000: vettalRate,
      uri_aal_rate_per_1000: uriAalRate,
      driver_fee: driverFee,
      eathu_kooli_rate_per_1000: eathuKooliRate,
      odai_aal_rate_per_1000: odaiAalRate,
      other_expenses: baseCalc.otherExpenses,
      husk_count: huskCount,
      husk_market_price: huskMarketPrice,
      shell_weight_kg: shellWeightKg,
      shell_market_price: shellMarketPrice,
      normal_shell_count: existing?.normal_shell_count ?? null,
      copra_weight_kg: baseCalc.totalCopraWeightKg,
      copra_market_price: baseCalc.weightedCopraPrice,
      total_spend: baseCalc.totalSpend,
      total_return: baseCalc.totalReturn,
      copra_percentage: baseCalc.copraPercentage,
      net_profit_loss: baseCalc.netProfitLoss,
      ice_cream_shell_enabled: enabled,
      ice_cream_coconut_count: icCalc.iceCreamCoconutCount,
      remaining_copra_coconuts: icCalc.remainingCopraCoconuts,
      selected_shell_count: icCalc.selectedShellCount,
      shell_price_per_shell: icCalc.shellPricePerShell,
      ice_cream_shell_value: icCalc.iceCreamShellValue,
      father_copra_weight_kg: icCalc.fatherCopraWeightKg,
      reference_copra_rate: icCalc.referenceCopraRate,
      settlement_copra_rate: icCalc.settlementCopraRate,
      copra_difference_value: icCalc.copraDifferenceValue,
      father_normal_shell_weight_kg: icCalc.fatherNormalShellWeightKg,
      father_normal_shell_rate: icCalc.fatherNormalShellRate,
      father_normal_shell_value: icCalc.fatherNormalShellValue,
      father_deductions: icCalc.fatherDeductions,
      amount_to_return_to_father: icCalc.amountToReturnToFather,
      father_profit_loss: icCalc.fatherProfitLoss,
      ice_cream_extra_expense: icCalc.iceCreamExtraExpense,
      ice_cream_cutting_rate: icCalc.iceCreamCuttingRate,
      ice_cream_cutting_cost: icCalc.iceCreamCuttingCost,
      ice_cream_copra_return: icCalc.iceCreamCopraReturn,
      your_spend: icCalc.yourSpend,
      your_return: icCalc.yourReturn,
      your_profit_loss: icCalc.yourProfitLoss,
      updated_by: profile.id,
    };

    let { error: upsertError } = await supabase
      .from("copra_making_batches")
      .upsert(upsertPayload, { onConflict: "lot_id" });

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
      return NextResponse.json(
        {
          error: `Failed to toggle Ice Cream Shell Produce: ${upsertError.message}`,
        },
        { status: 500 }
      );
    }

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/copra-making");
    revalidatePath(`/dashboard/copra-making/${lotId}`);
    revalidatePath("/dashboard/ice-cream-shell");
    revalidatePath(`/dashboard/ice-cream-shell/${lotId}`);
    revalidatePath("/dashboard/incoming-lots");

    return NextResponse.json({
      success: enabled
        ? `Moved ${lotRow.supplier_name} to Ice Cream Shell Making.`
        : `Moved ${lotRow.supplier_name} back to Copra Making.`,
      enabled,
      redirectTo: enabled
        ? `/dashboard/ice-cream-shell/${lotId}`
        : "/dashboard/copra-making",
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload for Ice Cream Shell toggle." },
      { status: 400 }
    );
  }
}
