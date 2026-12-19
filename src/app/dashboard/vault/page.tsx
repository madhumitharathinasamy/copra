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

  const { data: keyringData, error: keyringError } = await supabase
    .from("vault_keyrings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (keyringError) {
    schemaNotice =
      "Phase 5 tables (vault_keyrings / secure_records) were not found in Supabase yet. Run the updated db/schema.sql in Supabase SQL Editor.";
  } else if (keyringData) {
    keyring = keyringData as VaultKeyring;
  }

  if (!keyringError) {
    const { data: recordsData } = await supabase
      .from("secure_records")
      .select(
        "id, lot_id, ciphertext, iv, alg, key_version, created_by, created_at, updated_at"
      )
      .order("created_at", { ascending: false });

    if (recordsData) {
      records = recordsData as SecureRecordRow[];
    }
  }

  const { data: lotsData } = await supabase
    .from("incoming_lots")
    .select("id, delivery_date, supplier_name")
    .order("created_at", { ascending: false })
    .limit(50);

  if (lotsData) {
    lots = lotsData as Pick<
      IncomingLot,
      "id" | "delivery_date" | "supplier_name"
    >[];
  }

  const { data: userSettings } = await supabase
    .from("user_settings")
    .select("auto_lock_minutes, wipe_keys_on_idle")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (userSettings) {
    autoLockMinutes = Number(userSettings.auto_lock_minutes ?? 15);
    wipeKeysOnIdle = Boolean(userSettings.wipe_keys_on_idle ?? true);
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
