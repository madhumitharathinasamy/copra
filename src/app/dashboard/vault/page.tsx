import { createClient } from "@/lib/supabase/server";
import { requireDashboardRole } from "@/lib/auth/session";
import { VaultWorkspace } from "@/components/dashboard/VaultWorkspace";
import type {
  IncomingLot,
  SecureRecordRow,
  VaultKeyring,
} from "@/types/database";

export default async function VaultPage() {
  const profile = await requireDashboardRole(["admin", "management", "staff"]);
  const supabase = await createClient();

  let keyring: VaultKeyring | null = null;
  let records: SecureRecordRow[] = [];
  let lots: Pick<IncomingLot, "id" | "delivery_date" | "supplier_name">[] = [];
  let autoLockMinutes = 15;
  let wipeKeysOnIdle = true;
  let schemaNotice: string | null = null;

  const [keyringResult, recordsResult, lotsResult, userSettingsResult] =
    await Promise.all([
      supabase.from("vault_keyrings").select("*").eq("id", 1).maybeSingle(),
      supabase
        .from("secure_records")
        .select(
          "id, lot_id, ciphertext, iv, alg, key_version, created_by, created_at, updated_at"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("incoming_lots")
        .select("id, delivery_date, supplier_name")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("user_settings")
        .select("auto_lock_minutes, wipe_keys_on_idle")
        .eq("user_id", profile.id)
        .maybeSingle(),
    ]);

  if (keyringResult.error) {
    schemaNotice =
      "Phase 5 tables (vault_keyrings / secure_records) were not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  } else if (keyringResult.data) {
    keyring = keyringResult.data as VaultKeyring;
  }

  if (!keyringResult.error && recordsResult.data) {
    records = recordsResult.data as SecureRecordRow[];
  }

  if (lotsResult.data) {
    lots = lotsResult.data as Pick<
      IncomingLot,
      "id" | "delivery_date" | "supplier_name"
    >[];
  }

  if (userSettingsResult.data) {
    autoLockMinutes = Number(
      userSettingsResult.data.auto_lock_minutes ?? 15
    );
    wipeKeysOnIdle = Boolean(
      userSettingsResult.data.wipe_keys_on_idle ?? true
    );
  }

  return (
    <VaultWorkspace
      currentUserId={profile.id}
      role={profile.role!}
      initialKeyring={keyring}
      initialRecords={records}
      lots={lots}
      autoLockMinutes={autoLockMinutes}
      wipeKeysOnIdle={wipeKeysOnIdle}
      schemaNotice={schemaNotice}
    />
  );
}
