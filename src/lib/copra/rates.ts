import { DEFAULT_COPRA_RATES } from "@/lib/copra/calculator";
import type { CopraMakingDefaultRates } from "@/types/database";

export const FALLBACK_COPRA_RATES: CopraMakingDefaultRates = {
  vettal_rate_per_1000: DEFAULT_COPRA_RATES.vettalRatePer1000,
  uri_aal_rate_per_1000: DEFAULT_COPRA_RATES.uriAalRatePer1000,
  driver_fee: DEFAULT_COPRA_RATES.driverFee,
  eathu_kooli_rate_per_1000: DEFAULT_COPRA_RATES.eathuKooliRatePer1000,
  odai_aal_rate_per_1000: DEFAULT_COPRA_RATES.odaiAalRatePer1000,
  default_copra_rate: DEFAULT_COPRA_RATES.defaultCopraRate,
  default_husk_rate: DEFAULT_COPRA_RATES.defaultHuskRate,
  default_shell_rate: DEFAULT_COPRA_RATES.defaultShellRate,
  default_ice_cream_shell_price: DEFAULT_COPRA_RATES.defaultIceCreamShellPrice,
  default_reference_copra_rate: DEFAULT_COPRA_RATES.defaultReferenceCopraRate,
  default_settlement_copra_rate: DEFAULT_COPRA_RATES.defaultSettlementCopraRate,
  ice_cream_cutting_rate: DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate,
  allow_manual_rate_override: true,
};

export function mapRpcCopraRates(
  ratesData: unknown
): CopraMakingDefaultRates {
  const row = (Array.isArray(ratesData) ? ratesData[0] : ratesData) as
    | Record<string, unknown>
    | null
    | undefined;

  if (!row) return FALLBACK_COPRA_RATES;

  return {
    vettal_rate_per_1000: Number(
      row.vettal_rate_per_1000 ?? DEFAULT_COPRA_RATES.vettalRatePer1000
    ),
    uri_aal_rate_per_1000: Number(
      row.uri_aal_rate_per_1000 ?? DEFAULT_COPRA_RATES.uriAalRatePer1000
    ),
    driver_fee: Number(row.driver_fee ?? DEFAULT_COPRA_RATES.driverFee),
    eathu_kooli_rate_per_1000: Number(
      row.eathu_kooli_rate_per_1000 ??
        DEFAULT_COPRA_RATES.eathuKooliRatePer1000
    ),
    odai_aal_rate_per_1000: Number(
      row.odai_aal_rate_per_1000 ?? DEFAULT_COPRA_RATES.odaiAalRatePer1000
    ),
    default_copra_rate: Number(row.default_copra_rate ?? 0),
    default_husk_rate: Number(row.default_husk_rate ?? 0),
    default_shell_rate: Number(row.default_shell_rate ?? 0),
    default_ice_cream_shell_price: Number(
      row.default_ice_cream_shell_price ??
        DEFAULT_COPRA_RATES.defaultIceCreamShellPrice
    ),
    default_reference_copra_rate: Number(
      row.default_reference_copra_rate ??
        DEFAULT_COPRA_RATES.defaultReferenceCopraRate
    ),
    default_settlement_copra_rate: Number(
      row.default_settlement_copra_rate ??
        DEFAULT_COPRA_RATES.defaultSettlementCopraRate
    ),
    ice_cream_cutting_rate: Number(
      row.ice_cream_cutting_rate ??
        DEFAULT_COPRA_RATES.defaultIceCreamCuttingRate
    ),
    allow_manual_rate_override: Boolean(
      row.allow_manual_rate_override ?? true
    ),
  };
}
