import { createClient } from "@/lib/supabase/server";
import { FALLBACK_COPRA_RATES, mapRpcCopraRates } from "@/lib/copra/rates";
import type {
  CopraMakingBatch,
  CopraMakingDefaultRates,
  CopraOutputBatch,
  IncomingLot,
  PreferredLanguage,
} from "@/types/database";

export async function getUserPreferredLanguage(
  userId: string
): Promise<PreferredLanguage> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("user_settings")
      .select("preferred_language")
      .eq("user_id", userId)
      .maybeSingle();

    if (data?.preferred_language === "ta" || data?.preferred_language === "en") {
      return data.preferred_language;
    }
  } catch {
    // Default cleanly to English if user_settings is not migrated yet.
  }
  return "en";
}

export async function loadCopraWorkspaceLots(): Promise<{
  lots: IncomingLot[];
  batches: CopraMakingBatch[];
  schemaNotice: string | null;
}> {
  const supabase = await createClient();
  let lots: IncomingLot[] = [];
  let batches: CopraMakingBatch[] = [];
  let schemaNotice: string | null = null;

  const { data: lotsData, error: lotsError } = await supabase
    .from("incoming_lots")
    .select(
      "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg, coconut_market_price, lot_status, notes, created_by, created_at"
    )
    .order("delivery_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (lotsError) {
    schemaNotice =
      "Copra Making requires the latest db/schema.sql. Run db/schema.sql in Supabase SQL Editor.";
  } else if (lotsData) {
    lots = lotsData as IncomingLot[];
  }

  const { data: batchesData, error: batchesError } = await supabase
    .from("copra_making_batches")
    .select("*");

  if (batchesError) {
    schemaNotice =
      schemaNotice ??
      "Table public.copra_making_batches was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  } else if (batchesData) {
    batches = batchesData as CopraMakingBatch[];
  }

  return { lots, batches, schemaNotice };
}

export async function loadCopraLotDetail(lotId: number): Promise<{
  lot: IncomingLot | null;
  lotError: string | null;
  savedBatch: CopraMakingBatch | null;
  outputBatches: CopraOutputBatch[];
  defaultRates: CopraMakingDefaultRates;
  schemaNotice: string | null;
}> {
  const supabase = await createClient();
  let schemaNotice: string | null = null;

  const { data: lotData, error: lotError } = await supabase
    .from("incoming_lots")
    .select(
      "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg, coconut_market_price, lot_status, notes, created_by, created_at"
    )
    .eq("id", lotId)
    .maybeSingle();

  if (lotError) {
    return {
      lot: null,
      lotError: lotError.message,
      savedBatch: null,
      outputBatches: [],
      defaultRates: FALLBACK_COPRA_RATES,
      schemaNotice: null,
    };
  }

  if (!lotData) {
    return {
      lot: null,
      lotError: null,
      savedBatch: null,
      outputBatches: [],
      defaultRates: FALLBACK_COPRA_RATES,
      schemaNotice: null,
    };
  }

  const { data: batchData, error: batchError } = await supabase
    .from("copra_making_batches")
    .select("*")
    .eq("lot_id", lotId)
    .maybeSingle();

  if (batchError) {
    schemaNotice =
      "Table public.copra_making_batches was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  }

  const { data: outputBatchesData, error: outputBatchesError } = await supabase
    .from("copra_output_batches")
    .select("*")
    .eq("lot_id", lotId)
    .order("batch_date", { ascending: true })
    .order("id", { ascending: true });

  if (outputBatchesError) {
    schemaNotice =
      schemaNotice ??
      "Table public.copra_output_batches was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  }

  let defaultRates: CopraMakingDefaultRates = FALLBACK_COPRA_RATES;
  const { data: ratesData, error: ratesError } = await supabase.rpc(
    "get_copra_making_default_rates"
  );

  if (!ratesError && ratesData) {
    defaultRates = mapRpcCopraRates(ratesData);
  } else if (ratesError) {
    schemaNotice =
      schemaNotice ??
      "RPC get_copra_making_default_rates needs the latest db/schema.sql. Run db/schema.sql in Supabase SQL Editor.";
  }

  return {
    lot: lotData as IncomingLot,
    lotError: null,
    savedBatch: (batchData as CopraMakingBatch | null) ?? null,
    outputBatches: (outputBatchesData as CopraOutputBatch[] | null) ?? [],
    defaultRates,
    schemaNotice,
  };
}
