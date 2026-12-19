import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { FALLBACK_COPRA_RATES, mapRpcCopraRates } from "@/lib/copra/rates";
import type {
  CopraMakingBatch,
  CopraMakingDefaultRates,
  CopraOutputBatch,
  IncomingLot,
  PreferredLanguage,
} from "@/types/database";

export const getUserPreferredLanguage = cache(
  async (userId: string): Promise<PreferredLanguage> => {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("user_settings")
        .select("preferred_language")
        .eq("user_id", userId)
        .maybeSingle();

      if (
        data?.preferred_language === "ta" ||
        data?.preferred_language === "en"
      ) {
        return data.preferred_language;
      }
    } catch {
      // Default cleanly to English if user_settings is not migrated yet.
    }
    return "en";
  }
);

export async function loadCopraWorkspaceLots(): Promise<{
  lots: IncomingLot[];
  batches: CopraMakingBatch[];
  schemaNotice: string | null;
}> {
  const supabase = await createClient();
  let lots: IncomingLot[] = [];
  let batches: CopraMakingBatch[] = [];
  let schemaNotice: string | null = null;

  const [lotsResult, batchesResult] = await Promise.all([
    supabase
      .from("incoming_lots")
      .select(
        "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg, coconut_market_price, lot_status, notes, created_by, created_at"
      )
      .order("delivery_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("copra_making_batches").select("*"),
  ]);

  if (lotsResult.error) {
    schemaNotice =
      "Copra Making requires the latest db/schema.sql. Run db/schema.sql in Supabase SQL Editor.";
  } else if (lotsResult.data) {
    lots = lotsResult.data as IncomingLot[];
  }

  if (batchesResult.error) {
    schemaNotice =
      schemaNotice ??
      "Table public.copra_making_batches was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  } else if (batchesResult.data) {
    batches = batchesResult.data as CopraMakingBatch[];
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

  const [lotResult, batchResult, outputBatchesResult, ratesResult] =
    await Promise.all([
      supabase
        .from("incoming_lots")
        .select(
          "id, delivery_date, supplier_name, coconut_count, coconut_weight_kg, coconut_market_price, lot_status, notes, created_by, created_at"
        )
        .eq("id", lotId)
        .maybeSingle(),
      supabase
        .from("copra_making_batches")
        .select("*")
        .eq("lot_id", lotId)
        .maybeSingle(),
      supabase
        .from("copra_output_batches")
        .select("*")
        .eq("lot_id", lotId)
        .order("batch_date", { ascending: true })
        .order("id", { ascending: true }),
      supabase.rpc("get_copra_making_default_rates"),
    ]);

  if (lotResult.error) {
    return {
      lot: null,
      lotError: lotResult.error.message,
      savedBatch: null,
      outputBatches: [],
      defaultRates: FALLBACK_COPRA_RATES,
      schemaNotice: null,
    };
  }

  if (!lotResult.data) {
    return {
      lot: null,
      lotError: null,
      savedBatch: null,
      outputBatches: [],
      defaultRates: FALLBACK_COPRA_RATES,
      schemaNotice: null,
    };
  }

  if (batchResult.error) {
    schemaNotice =
      "Table public.copra_making_batches was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  }

  if (outputBatchesResult.error) {
    schemaNotice =
      schemaNotice ??
      "Table public.copra_output_batches was not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  }

  let defaultRates: CopraMakingDefaultRates = FALLBACK_COPRA_RATES;
  if (!ratesResult.error && ratesResult.data) {
    defaultRates = mapRpcCopraRates(ratesResult.data);
  } else if (ratesResult.error) {
    schemaNotice =
      schemaNotice ??
      "RPC get_copra_making_default_rates needs the latest db/schema.sql. Run db/schema.sql in Supabase SQL Editor.";
  }

  return {
    lot: lotResult.data as IncomingLot,
    lotError: null,
    savedBatch: (batchResult.data as CopraMakingBatch | null) ?? null,
    outputBatches:
      (outputBatchesResult.data as CopraOutputBatch[] | null) ?? [],
    defaultRates,
    schemaNotice,
  };
}
