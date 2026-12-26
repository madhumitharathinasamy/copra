export interface CopraBatchEntryInput {
  copraWeightKg: number;
  copraMarketPrice: number;
}

export interface CopraCalculationInput {
  coconutCount: number;
  coconutWeightKg: number;
  coconutMarketPrice: number;
  vettalRatePer1000: number;
  uriAalRatePer1000: number;
  driverFee: number;
  eathuKooliRatePer1000: number;
  odaiAalRatePer1000: number;
  iceCreamShellEnabled?: boolean;
  iceCreamCoconutCount?: number;
  otherExpenses?: number;
  huskCount: number;
  huskMarketPrice: number;
  shellWeightKg: number;
  shellMarketPrice: number;
  copraBatches?: readonly CopraBatchEntryInput[];
  copraWeightKg?: number;
  copraMarketPrice?: number;
}

export interface CopraCalculationResult {
  coconutValue: number;
  vettalCost: number;
  uriAalCost: number;
  driverFee: number;
  eathuKooliCost: number;
  odaiAalCoconuts: number;
  odaiAalCost: number;
  totalLaborAndTransport: number;
  otherExpenses: number;
  totalSpend: number;
  huskValue: number;
  shellValue: number;
  totalCopraWeightKg: number;
  weightedCopraPrice: number;
  copraValue: number;
  copraPercentage: number;
  totalReturn: number;
  netProfitLoss: number;
}

export const DEFAULT_COPRA_RATES = {
  vettalRatePer1000: 1.0,
  uriAalRatePer1000: 1.02,
  driverFee: 200,
  eathuKooliRatePer1000: 0.27,
  odaiAalRatePer1000: 0.4,
  defaultCopraRate: 0,
  defaultHuskRate: 0,
  defaultShellRate: 0,
  defaultIceCreamShellPrice: 8,
  defaultReferenceCopraRate: 144,
  defaultSettlementCopraRate: 140,
  defaultIceCreamCuttingRate: 1.05,
} as const;

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function clampNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function calculateCopraMaking(
  input: CopraCalculationInput
): CopraCalculationResult {
  const coconutCount = clampNonNegative(input.coconutCount);
  const coconutWeightKg = clampNonNegative(input.coconutWeightKg);
  const coconutMarketPrice = clampNonNegative(input.coconutMarketPrice);
  const vettalRate = clampNonNegative(input.vettalRatePer1000);
  const uriAalRate = clampNonNegative(input.uriAalRatePer1000);
  const driverFee = round2(clampNonNegative(input.driverFee));
  const eathuKooliRate = clampNonNegative(input.eathuKooliRatePer1000);
  const odaiAalRate = clampNonNegative(input.odaiAalRatePer1000);
  const otherExpenses = round2(clampNonNegative(input.otherExpenses ?? 0));
  const huskCount = clampNonNegative(input.huskCount);
  const huskMarketPrice = clampNonNegative(input.huskMarketPrice);
  const shellWeightKg = clampNonNegative(input.shellWeightKg);
  const shellMarketPrice = clampNonNegative(input.shellMarketPrice);

  const coconutValue = round2(coconutWeightKg * coconutMarketPrice);
  const vettalCost = round2(coconutCount * vettalRate);
  const uriAalCost = round2(coconutCount * uriAalRate);
  const eathuKooliCost = round2(coconutCount * eathuKooliRate);
  const safeTotalCoconuts = Math.max(0, Math.floor(coconutCount));
  const splitIceCreamCoconuts = input.iceCreamShellEnabled
    ? Math.min(
        Math.floor(clampNonNegative(input.iceCreamCoconutCount ?? 0)),
        safeTotalCoconuts
      )
    : 0;
  const odaiAalCoconuts = Math.max(0, safeTotalCoconuts - splitIceCreamCoconuts);
  const odaiAalCost = round2(odaiAalCoconuts * odaiAalRate);

  const totalLaborAndTransport = round2(
    vettalCost + uriAalCost + driverFee + eathuKooliCost + odaiAalCost
  );
  const totalSpend = round2(
    coconutValue + totalLaborAndTransport + otherExpenses
  );

  const huskValue = round2(huskCount * huskMarketPrice);
  const shellValue = round2(shellWeightKg * shellMarketPrice);

  let rawCopraWeightSum = 0;
  let rawCopraValueSum = 0;

  if (input.copraBatches && input.copraBatches.length > 0) {
    for (const batch of input.copraBatches) {
      const w = clampNonNegative(batch.copraWeightKg);
      const p = clampNonNegative(batch.copraMarketPrice);
      rawCopraWeightSum += w;
      rawCopraValueSum += round2(w * p);
    }
  } else {
    const w = clampNonNegative(input.copraWeightKg ?? 0);
    const p = clampNonNegative(input.copraMarketPrice ?? 0);
    rawCopraWeightSum = w;
    rawCopraValueSum = round2(w * p);
  }

  const totalCopraWeightKg = round2(rawCopraWeightSum);
  const copraValue = round2(rawCopraValueSum);
  const weightedCopraPrice =
    totalCopraWeightKg > 0 ? round2(copraValue / totalCopraWeightKg) : 0;

  const copraPercentage =
    coconutWeightKg > 0
      ? round2((totalCopraWeightKg / coconutWeightKg) * 100)
      : 0;
  const totalReturn = round2(copraValue + huskValue + shellValue);
  const netProfitLoss = round2(totalReturn - totalSpend);

  return {
    coconutValue,
    vettalCost,
    uriAalCost,
    driverFee,
    eathuKooliCost,
    odaiAalCoconuts,
    odaiAalCost,
    totalLaborAndTransport,
    otherExpenses,
    totalSpend,
    huskValue,
    shellValue,
    totalCopraWeightKg,
    weightedCopraPrice,
    copraValue,
    copraPercentage,
    totalReturn,
    netProfitLoss,
  };
}

export interface IceCreamShellInput {
  iceCreamCoconutCount: number;
  selectedShellCount: number;
  shellPricePerShell: number;
  fatherCopraWeightKg: number;
  referenceCopraRate: number;
  settlementCopraRate: number;
  fatherNormalShellWeightKg?: number | null;
  fatherNormalShellRate: number;
  fatherDeductions: number;
  iceCreamExtraExpense: number;
  iceCreamCuttingRate?: number;
  iceCreamShellEnabled?: boolean;
}

export interface IceCreamShellResult {
  iceCreamCoconutCount: number;
  remainingCopraCoconuts: number;
  selectedShellCount: number;
  shellPricePerShell: number;
  iceCreamShellValue: number;
  fatherCopraWeightKg: number;
  referenceCopraRate: number;
  settlementCopraRate: number;
  fatherNormalShellWeightKg: number;
  fatherNormalShellRate: number;
  fatherNormalShellValue: number;
  fatherDeductions: number;
  copraTallyValue: number;
  copraReferenceValue: number;
  copraDifferenceValue: number;
  amountToReturnToFather: number;
  fatherNormalReturn: number;
  fatherTotalReturn: number;
  fatherTotalSpend: number;
  fatherProfitLoss: number;
  iceCreamCuttingRate: number;
  iceCreamCuttingCost: number;
  iceCreamExtraExpense: number;
  yourTotalExtraExpense: number;
  iceCreamCopraReturn: number;
  yourSpend: number;
  yourReturn: number;
  yourProfitLoss: number;
}

export function calculateIceCreamShellSplit(
  baseCalc: CopraCalculationResult,
  lotCoconutCount: number,
  input: IceCreamShellInput
): IceCreamShellResult {
  const safeTotalCoconuts = Math.max(0, Math.floor(clampNonNegative(lotCoconutCount)));
  const rawIceCreamCount = Math.floor(clampNonNegative(input.iceCreamCoconutCount));
  const iceCreamCoconutCount = Math.min(rawIceCreamCount, safeTotalCoconuts);
  const remainingCopraCoconuts = Math.max(
    0,
    safeTotalCoconuts - iceCreamCoconutCount
  );

  const selectedShellCount = Math.floor(clampNonNegative(input.selectedShellCount));
  const shellPricePerShell = clampNonNegative(input.shellPricePerShell);
  const iceCreamShellValue = round2(selectedShellCount * shellPricePerShell);

  const fatherCopraWeightKg = clampNonNegative(input.fatherCopraWeightKg);
  const referenceCopraRate = clampNonNegative(input.referenceCopraRate);
  const settlementCopraRate = clampNonNegative(input.settlementCopraRate);
  const fatherNormalShellWeightKg =
    input.fatherNormalShellWeightKg !== undefined &&
    input.fatherNormalShellWeightKg !== null
      ? clampNonNegative(input.fatherNormalShellWeightKg)
      : fatherCopraWeightKg;
  const fatherNormalShellRate = clampNonNegative(input.fatherNormalShellRate);
  const fatherNormalShellValue = round2(
    fatherNormalShellWeightKg * fatherNormalShellRate
  );
  const fatherDeductions = round2(
    Number.isFinite(input.fatherDeductions) ? input.fatherDeductions : 0
  );

  const copraTallyValue = round2(fatherCopraWeightKg * settlementCopraRate);
  const copraReferenceValue = round2(fatherCopraWeightKg * referenceCopraRate);
  // Difference-only copra compensation: (market rate - discounted settlement rate) * copra tally weight
  const copraDifferenceValue = round2(
    (referenceCopraRate - settlementCopraRate) * fatherCopraWeightKg
  );

  const amountToReturnToFather = round2(
    copraDifferenceValue + fatherNormalShellValue - fatherDeductions
  );

  const fatherNormalReturn = round2(baseCalc.totalReturn);
  const fatherTotalReturn = round2(fatherNormalReturn + amountToReturnToFather);
  const fatherTotalSpend = round2(baseCalc.totalSpend);
  const fatherProfitLoss = round2(fatherTotalReturn - fatherTotalSpend);

  const iceCreamCuttingRate = clampNonNegative(
    input.iceCreamCuttingRate ?? DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate
  );
  const cuttingEnabled = input.iceCreamShellEnabled ?? true;
  const iceCreamCuttingCost = cuttingEnabled
    ? round2(iceCreamCoconutCount * iceCreamCuttingRate)
    : 0;
  const iceCreamExtraExpense = round2(
    clampNonNegative(input.iceCreamExtraExpense)
  );
  const yourTotalExtraExpense = round2(
    iceCreamCuttingCost + iceCreamExtraExpense
  );
  const iceCreamCopraReturn = 0;
  const yourSpend = round2(amountToReturnToFather + yourTotalExtraExpense);
  const yourReturn = round2(iceCreamShellValue);
  const yourProfitLoss = round2(yourReturn - yourSpend);

  return {
    iceCreamCoconutCount,
    remainingCopraCoconuts,
    selectedShellCount,
    shellPricePerShell,
    iceCreamShellValue,
    fatherCopraWeightKg,
    referenceCopraRate,
    settlementCopraRate,
    fatherNormalShellWeightKg,
    fatherNormalShellRate,
    fatherNormalShellValue,
    fatherDeductions,
    copraTallyValue,
    copraReferenceValue,
    copraDifferenceValue,
    amountToReturnToFather,
    fatherNormalReturn,
    fatherTotalReturn,
    fatherTotalSpend,
    fatherProfitLoss,
    iceCreamCuttingRate,
    iceCreamCuttingCost,
    iceCreamExtraExpense,
    yourTotalExtraExpense,
    iceCreamCopraReturn,
    yourSpend,
    yourReturn,
    yourProfitLoss,
  };
}

export interface ReconciledBatchTotals {
  isIceCreamShell: boolean;
  iceCreamCoconutCount: number;
  remainingCopraCoconuts: number;
  odaiAalCoconuts: number;
  odaiAalCost: number;
  totalSpend: number;
  totalReturn: number;
  netProfitLoss: number;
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
}

/**
 * Reconciles persisted copra_making_batches rows with the split Odai aal /
 * Ice Cream cutting labor rule so Dashboard, Cards, and History always agree
 * for both newly saved lots and older pre-split rows.
 */
export function reconcileSavedBatchTotals(
  row: {
    odai_aal_rate_per_1000?: number | string | null;
    total_spend?: number | string | null;
    total_return?: number | string | null;
    net_profit_loss?: number | string | null;
    ice_cream_shell_enabled?: boolean | null;
    ice_cream_coconut_count?: number | string | null;
    remaining_copra_coconuts?: number | string | null;
    amount_to_return_to_father?: number | string | null;
    father_profit_loss?: number | string | null;
    ice_cream_extra_expense?: number | string | null;
    ice_cream_cutting_rate?: number | string | null;
    ice_cream_cutting_cost?: number | string | null;
    your_spend?: number | string | null;
    your_return?: number | string | null;
    your_profit_loss?: number | string | null;
  },
  lotCoconutCount: number,
  defaultCuttingRate: number = DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate
): ReconciledBatchTotals {
  const safeTotalCoconuts = Math.max(0, Math.floor(clampNonNegative(lotCoconutCount)));
  const normalOdaiRate = clampNonNegative(Number(row.odai_aal_rate_per_1000 ?? 0));
  const storedTotalSpend = round2(Number(row.total_spend ?? 0));
  const storedTotalReturn = round2(Number(row.total_return ?? 0));
  const storedNetProfitLoss = round2(Number(row.net_profit_loss ?? 0));
  const isIceCreamShell = Boolean(row.ice_cream_shell_enabled);

  if (!isIceCreamShell) {
    return {
      isIceCreamShell: false,
      iceCreamCoconutCount: 0,
      remainingCopraCoconuts: safeTotalCoconuts,
      odaiAalCoconuts: safeTotalCoconuts,
      odaiAalCost: round2(safeTotalCoconuts * normalOdaiRate),
      totalSpend: storedTotalSpend,
      totalReturn: storedTotalReturn,
      netProfitLoss: storedNetProfitLoss,
      amountToReturnToFather: 0,
      fatherTotalReturn: storedTotalReturn,
      fatherProfitLoss: storedNetProfitLoss,
      iceCreamCuttingRate: clampNonNegative(defaultCuttingRate),
      iceCreamCuttingCost: 0,
      iceCreamExtraExpense: 0,
      yourTotalExtraExpense: 0,
      yourSpend: 0,
      yourReturn: 0,
      yourProfitLoss: 0,
    };
  }

  const iceCreamCoconutCount = Math.min(
    Math.floor(clampNonNegative(Number(row.ice_cream_coconut_count ?? 0))),
    safeTotalCoconuts
  );
  const remainingCopraCoconuts = Math.max(0, safeTotalCoconuts - iceCreamCoconutCount);
  const amountToReturnToFather = round2(Number(row.amount_to_return_to_father ?? 0));
  const fatherTotalReturn = round2(storedTotalReturn + amountToReturnToFather);
  const otherExtra = round2(clampNonNegative(Number(row.ice_cream_extra_expense ?? 0)));
  const storedYourSpend = round2(Number(row.your_spend ?? 0));
  const storedYourReturn = round2(Number(row.your_return ?? 0));
  const storedYourProfitLoss = round2(Number(row.your_profit_loss ?? 0));
  const storedFatherProfitLoss = round2(Number(row.father_profit_loss ?? 0));

  const cuttingRate = clampNonNegative(
    row.ice_cream_cutting_rate !== undefined && row.ice_cream_cutting_rate !== null
      ? Number(row.ice_cream_cutting_rate)
      : defaultCuttingRate
  );
  const expectedCuttingCost = round2(iceCreamCoconutCount * cuttingRate);
  const impliedExtraInYourSpend = round2(
    storedYourSpend - amountToReturnToFather - otherExtra
  );
  const hasSavedCuttingCol =
    row.ice_cream_cutting_cost !== undefined &&
    row.ice_cream_cutting_cost !== null;
  const savedCuttingColVal = hasSavedCuttingCol
    ? round2(clampNonNegative(Number(row.ice_cream_cutting_cost)))
    : null;

  // Case 1: Saved with the new split columns (cutting cost matches stored spend delta)
  if (
    savedCuttingColVal !== null &&
    Math.abs(impliedExtraInYourSpend - savedCuttingColVal) <= 0.02 &&
    (savedCuttingColVal > 0 || expectedCuttingCost === 0)
  ) {
    return {
      isIceCreamShell: true,
      iceCreamCoconutCount,
      remainingCopraCoconuts,
      odaiAalCoconuts: remainingCopraCoconuts,
      odaiAalCost: round2(remainingCopraCoconuts * normalOdaiRate),
      totalSpend: storedTotalSpend,
      totalReturn: storedTotalReturn,
      netProfitLoss: storedNetProfitLoss,
      amountToReturnToFather,
      fatherTotalReturn,
      fatherProfitLoss: storedFatherProfitLoss,
      iceCreamCuttingRate: cuttingRate,
      iceCreamCuttingCost: savedCuttingColVal,
      iceCreamExtraExpense: otherExtra,
      yourTotalExtraExpense: round2(savedCuttingColVal + otherExtra),
      yourSpend: storedYourSpend,
      yourReturn: storedYourReturn,
      yourProfitLoss: storedYourProfitLoss,
    };
  }

  // Case 2: Legacy pre-split row (your_spend had no cutting labor included yet)
  if (Math.abs(impliedExtraInYourSpend) <= 0.02 && iceCreamCoconutCount > 0) {
    const odaiAalAdjustment = round2(iceCreamCoconutCount * normalOdaiRate);
    const totalSpend = round2(Math.max(0, storedTotalSpend - odaiAalAdjustment));
    const netProfitLoss = round2(storedTotalReturn - totalSpend);
    const fatherProfitLoss = round2(fatherTotalReturn - totalSpend);
    const yourTotalExtraExpense = round2(expectedCuttingCost + otherExtra);
    const yourSpend = round2(amountToReturnToFather + yourTotalExtraExpense);
    const yourProfitLoss = round2(storedYourReturn - yourSpend);

    return {
      isIceCreamShell: true,
      iceCreamCoconutCount,
      remainingCopraCoconuts,
      odaiAalCoconuts: remainingCopraCoconuts,
      odaiAalCost: round2(remainingCopraCoconuts * normalOdaiRate),
      totalSpend,
      totalReturn: storedTotalReturn,
      netProfitLoss,
      amountToReturnToFather,
      fatherTotalReturn,
      fatherProfitLoss,
      iceCreamCuttingRate: cuttingRate,
      iceCreamCuttingCost: expectedCuttingCost,
      iceCreamExtraExpense: otherExtra,
      yourTotalExtraExpense,
      yourSpend,
      yourReturn: storedYourReturn,
      yourProfitLoss,
    };
  }

  // Case 3: Saved with new split math before DB added ice_cream_cutting_cost column
  const derivedCuttingCost = round2(Math.max(0, impliedExtraInYourSpend));
  return {
    isIceCreamShell: true,
    iceCreamCoconutCount,
    remainingCopraCoconuts,
    odaiAalCoconuts: remainingCopraCoconuts,
    odaiAalCost: round2(remainingCopraCoconuts * normalOdaiRate),
    totalSpend: storedTotalSpend,
    totalReturn: storedTotalReturn,
    netProfitLoss: storedNetProfitLoss,
    amountToReturnToFather,
    fatherTotalReturn,
    fatherProfitLoss: storedFatherProfitLoss,
    iceCreamCuttingRate: cuttingRate,
    iceCreamCuttingCost: derivedCuttingCost,
    iceCreamExtraExpense: otherExtra,
    yourTotalExtraExpense: round2(derivedCuttingCost + otherExtra),
    yourSpend: storedYourSpend,
    yourReturn: storedYourReturn,
    yourProfitLoss: storedYourProfitLoss,
  };
}
