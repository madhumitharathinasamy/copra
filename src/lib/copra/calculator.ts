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
  const odaiAalCost = round2(coconutCount * odaiAalRate);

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
  iceCreamExtraExpense: number;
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

  const iceCreamExtraExpense = round2(
    clampNonNegative(input.iceCreamExtraExpense)
  );
  const iceCreamCopraReturn = 0;
  const yourSpend = round2(amountToReturnToFather + iceCreamExtraExpense);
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
    iceCreamExtraExpense,
    iceCreamCopraReturn,
    yourSpend,
    yourReturn,
    yourProfitLoss,
  };
}
