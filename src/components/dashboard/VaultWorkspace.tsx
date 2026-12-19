"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  buildRecordAad,
  decryptJsonPayload,
  DEFAULT_PBKDF2_ITERATIONS,
  encryptJsonPayload,
  generateDataEncryptionKey,
  generateRecoveryKey,
  unwrapDataKeyWithSecret,
  wrapDataKeyWithSecret,
} from "@/lib/security/aes-gcm";
import { useSensitiveState } from "@/lib/security/sensitive-state";
import { useVault } from "@/lib/security/vault-context";
import type {
  DecryptedSecurePayload,
  IncomingLot,
  ProfileRole,
  SecureRecordRow,
  VaultKeyring,
} from "@/types/database";

interface DecryptedRowView {
  row: SecureRecordRow;
  payload: DecryptedSecurePayload | null;
  decryptError?: string;
}

interface VaultWorkspaceProps {
  currentUserId: string;
  role: ProfileRole;
  initialKeyring: VaultKeyring | null;
  initialRecords: SecureRecordRow[];
  lots: Pick<IncomingLot, "id" | "delivery_date" | "supplier_name">[];
  autoLockMinutes: number;
  wipeKeysOnIdle: boolean;
  schemaNotice?: string | null;
}

export function VaultWorkspace({
  currentUserId,
  role,
  initialKeyring,
  initialRecords,
  lots,
  autoLockMinutes,
  wipeKeysOnIdle,
  schemaNotice,
}: VaultWorkspaceProps) {
  const { clearAllSensitiveState } = useSensitiveState();
  const {
    dek,
    keyVersion,
    isUnlocked,
    setUnlockedSession,
    configureIdlePolicy,
  } = useVault();

  const [keyring, setKeyring] = useState<VaultKeyring | null>(initialKeyring);
  const [records, setRecords] = useState<SecureRecordRow[]>(initialRecords);
  const [decryptedRows, setDecryptedRows] = useState<DecryptedRowView[]>([]);

  // Setup / Unlock / Recovery / Rotation form state
  const [setupPassphrase, setSetupPassphrase] = useState("");
  const [setupConfirm, setSetupConfirm] = useState("");
  const [unlockPassphrase, setUnlockPassphrase] = useState("");
  const [showRecoveryForm, setShowRecoveryForm] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [recoveryNewPassphrase, setRecoveryNewPassphrase] = useState("");
  const [recoveryNewConfirm, setRecoveryNewConfirm] = useState("");
  const [rotatePassphrase, setRotatePassphrase] = useState("");
  const [generatedRecoveryBanner, setGeneratedRecoveryBanner] = useState<
    string | null
  >(null);

  // Encrypted record creation form state
  const [title, setTitle] = useState("");
  const [category, setCategory] =
    useState<DecryptedSecurePayload["category"]>("settlement");
  const [lotId, setLotId] = useState<string>("");
  const [ownerName, setOwnerName] = useState("");
  const [amountInr, setAmountInr] = useState("");
  const [privateNotes, setPrivateNotes] = useState("");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const canManageKeyring = role === "admin" || role === "management";

  useEffect(() => {
    configureIdlePolicy(autoLockMinutes, wipeKeysOnIdle);
  }, [autoLockMinutes, wipeKeysOnIdle, configureIdlePolicy]);

  // Decrypt rows solely in the browser when DEK is unlocked in memory
  useEffect(() => {
    let cancelled = false;

    async function decryptAll() {
      if (!dek || !isUnlocked) {
        setDecryptedRows([]);
        return;
      }

      const views: DecryptedRowView[] = await Promise.all(
        records.map(async (row) => {
          try {
            const payload = await decryptJsonPayload<DecryptedSecurePayload>(
              dek,
              row.ciphertext,
              row.iv,
              buildRecordAad(row.key_version)
            );
            return { row, payload };
          } catch {
            return {
              row,
              payload: null,
              decryptError: `Unable to decrypt with active key v${keyVersion ?? "?"}.`,
            };
          }
        })
      );

      if (!cancelled) {
        setDecryptedRows(views);
      }
    }

    void decryptAll();
    return () => {
      cancelled = true;
    };
  }, [dek, isUnlocked, records, keyVersion]);

  const handleLockAndWipe = useCallback(() => {
    setDecryptedRows([]);
    setUnlockPassphrase("");
    setRotatePassphrase("");
    clearAllSensitiveState();
    setStatusMsg("Session key wiped from memory. Vault is locked.");
    setErrorMsg(null);
  }, [clearAllSensitiveState]);

  async function handleInitializeVault(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (setupPassphrase.trim().length < 10) {
      setErrorMsg("Vault passphrase must be at least 10 characters.");
      return;
    }
    if (setupPassphrase !== setupConfirm) {
      setErrorMsg("Passphrases do not match.");
      return;
    }

    setBusy(true);
    try {
      const freshDek = await generateDataEncryptionKey(true);
      const { recoveryKey, hint } = generateRecoveryKey();

      const wrappedPass = await wrapDataKeyWithSecret(
        freshDek,
        setupPassphrase,
        DEFAULT_PBKDF2_ITERATIONS
      );
      const wrappedRec = await wrapDataKeyWithSecret(
        freshDek,
        recoveryKey,
        DEFAULT_PBKDF2_ITERATIONS
      );

      const supabase = createClient();
      const { data, error } = await supabase
        .from("vault_keyrings")
        .upsert(
          {
            id: 1,
            key_version: 1,
            kdf_algorithm: "PBKDF2-SHA256",
            kdf_iterations: DEFAULT_PBKDF2_ITERATIONS,
            wrapped_dek_passphrase: wrappedPass.wrappedKeyB64,
            passphrase_iv: wrappedPass.ivB64,
            passphrase_salt: wrappedPass.saltB64,
            wrapped_dek_recovery: wrappedRec.wrappedKeyB64,
            recovery_iv: wrappedRec.ivB64,
            recovery_salt: wrappedRec.saltB64,
            recovery_key_hint: hint,
            updated_by: currentUserId,
          },
          { onConflict: "id" }
        )
        .select("*")
        .single();

      if (error || !data) {
        setErrorMsg(error?.message ?? "Failed to initialize workspace vault.");
        return;
      }

      // Re-import as non-extractable session CryptoKey
      const sessionDek = await unwrapDataKeyWithSecret(
        wrappedPass,
        setupPassphrase,
        false
      );

      setKeyring(data as VaultKeyring);
      setUnlockedSession(sessionDek, 1);
      setGeneratedRecoveryBanner(recoveryKey);
      setSetupPassphrase("");
      setSetupConfirm("");
      setStatusMsg(
        "AES-GCM-256 Vault initialized and unlocked in browser memory."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to initialize vault."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockVault(e: React.FormEvent) {
    e.preventDefault();
    if (!keyring) return;
    setErrorMsg(null);
    setStatusMsg(null);

    if (!unlockPassphrase.trim()) {
      setErrorMsg("Enter the vault passphrase.");
      return;
    }

    setBusy(true);
    try {
      const sessionDek = await unwrapDataKeyWithSecret(
        {
          wrappedKeyB64: keyring.wrapped_dek_passphrase,
          ivB64: keyring.passphrase_iv,
          saltB64: keyring.passphrase_salt,
          iterations: keyring.kdf_iterations,
        },
        unlockPassphrase,
        false
      );

      setUnlockedSession(sessionDek, keyring.key_version);
      setUnlockPassphrase("");
      setStatusMsg(
        `Vault unlocked in memory (AES-GCM-256 · Key v${keyring.key_version}).`
      );
    } catch {
      setErrorMsg("Incorrect vault passphrase or corrupted key material.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRecoverVault(e: React.FormEvent) {
    e.preventDefault();
    if (!keyring) return;
    setErrorMsg(null);
    setStatusMsg(null);

    if (recoveryNewPassphrase.trim().length < 10) {
      setErrorMsg("New vault passphrase must be at least 10 characters.");
      return;
    }
    if (recoveryNewPassphrase !== recoveryNewConfirm) {
      setErrorMsg("New passphrases do not match.");
      return;
    }

    setBusy(true);
    try {
      const recoveredExtractableDek = await unwrapDataKeyWithSecret(
        {
          wrappedKeyB64: keyring.wrapped_dek_recovery,
          ivB64: keyring.recovery_iv,
          saltB64: keyring.recovery_salt,
          iterations: keyring.kdf_iterations,
        },
        recoveryInput.trim().toUpperCase(),
        true
      );

      const newWrappedPass = await wrapDataKeyWithSecret(
        recoveredExtractableDek,
        recoveryNewPassphrase,
        keyring.kdf_iterations
      );

      const supabase = createClient();
      const { data, error } = await supabase
        .from("vault_keyrings")
        .update({
          wrapped_dek_passphrase: newWrappedPass.wrappedKeyB64,
          passphrase_iv: newWrappedPass.ivB64,
          passphrase_salt: newWrappedPass.saltB64,
          updated_by: currentUserId,
        })
        .eq("id", 1)
        .select("*")
        .single();

      if (error || !data) {
        setErrorMsg(error?.message ?? "Failed to update recovered passphrase.");
        return;
      }

      const sessionDek = await unwrapDataKeyWithSecret(
        newWrappedPass,
        recoveryNewPassphrase,
        false
      );

      setKeyring(data as VaultKeyring);
      setUnlockedSession(sessionDek, (data as VaultKeyring).key_version);
      setRecoveryInput("");
      setRecoveryNewPassphrase("");
      setRecoveryNewConfirm("");
      setShowRecoveryForm(false);
      setStatusMsg(
        "Vault passphrase reset via Recovery Key with zero record loss."
      );
    } catch {
      setErrorMsg("Invalid Recovery Key. Verify the dashes/characters and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateEncryptedRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!dek || !keyVersion) {
      setErrorMsg("Unlock the vault before saving encrypted records.");
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);

    if (!title.trim() || !ownerName.trim()) {
      setErrorMsg("Record title and owner/party name are required.");
      return;
    }

    setBusy(true);
    try {
      const payload: DecryptedSecurePayload = {
        title: title.trim(),
        category,
        ownerName: ownerName.trim(),
        amountInr: amountInr.trim(),
        privateNotes: privateNotes.trim(),
      };

      const encrypted = await encryptJsonPayload(
        dek,
        payload,
        buildRecordAad(keyVersion)
      );

      const supabase = createClient();
      const { data, error } = await supabase
        .from("secure_records")
        .insert({
          lot_id: lotId ? Number(lotId) : null,
          ciphertext: encrypted.ciphertextB64,
          iv: encrypted.ivB64,
          alg: encrypted.alg,
          key_version: keyVersion,
          created_by: currentUserId,
        })
        .select("*")
        .single();

      if (error || !data) {
        setErrorMsg(error?.message ?? "Failed to save encrypted record.");
        return;
      }

      setRecords((prev) => [data as SecureRecordRow, ...prev]);
      setTitle("");
      setOwnerName("");
      setAmountInr("");
      setPrivateNotes("");
      setLotId("");
      setStatusMsg(
        `Record encrypted in browser (AES-GCM-256, unique IV) and saved.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Client-side encryption failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRecord(recordId: number) {
    setErrorMsg(null);
    setStatusMsg(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("secure_records")
      .delete()
      .eq("id", recordId);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setRecords((prev) => prev.filter((r) => r.id !== recordId));
    setStatusMsg("Encrypted record deleted.");
  }

  async function handleRotateKey(e: React.FormEvent) {
    e.preventDefault();
    if (!keyring) return;
    setErrorMsg(null);
    setStatusMsg(null);

    if (!rotatePassphrase.trim()) {
      setErrorMsg("Enter the current passphrase to authorize key rotation.");
      return;
    }

    setBusy(true);
    try {
      const currentExtractableDek = await unwrapDataKeyWithSecret(
        {
          wrappedKeyB64: keyring.wrapped_dek_passphrase,
          ivB64: keyring.passphrase_iv,
          saltB64: keyring.passphrase_salt,
          iterations: keyring.kdf_iterations,
        },
        rotatePassphrase,
        true
      );

      const nextVersion = keyring.key_version + 1;
      const nextDek = await generateDataEncryptionKey(true);
      const { recoveryKey, hint } = generateRecoveryKey();

      const supabase = createClient();

      // Re-encrypt every existing record with a fresh random IV and new DEK
      const updatedRecords: SecureRecordRow[] = [];
      for (const rec of records) {
        const plain = await decryptJsonPayload<DecryptedSecurePayload>(
          currentExtractableDek,
          rec.ciphertext,
          rec.iv,
          buildRecordAad(rec.key_version)
        );
        const reEncrypted = await encryptJsonPayload(
          nextDek,
          plain,
          buildRecordAad(nextVersion)
        );

        const { data: updatedRow, error: rowErr } = await supabase
          .from("secure_records")
          .update({
            ciphertext: reEncrypted.ciphertextB64,
            iv: reEncrypted.ivB64,
            key_version: nextVersion,
          })
          .eq("id", rec.id)
          .select("*")
          .single();

        if (rowErr || !updatedRow) {
          throw new Error(
            rowErr?.message ??
              `Rotation halted at record #${rec.id} before updating keyring.`
          );
        }
        updatedRecords.push(updatedRow as SecureRecordRow);
      }

      const wrappedPass = await wrapDataKeyWithSecret(
        nextDek,
        rotatePassphrase,
        keyring.kdf_iterations
      );
      const wrappedRec = await wrapDataKeyWithSecret(
        nextDek,
        recoveryKey,
        keyring.kdf_iterations
      );

      const { data: updatedKeyring, error: krErr } = await supabase
        .from("vault_keyrings")
        .update({
          key_version: nextVersion,
          wrapped_dek_passphrase: wrappedPass.wrappedKeyB64,
          passphrase_iv: wrappedPass.ivB64,
          passphrase_salt: wrappedPass.saltB64,
          wrapped_dek_recovery: wrappedRec.wrappedKeyB64,
          recovery_iv: wrappedRec.ivB64,
          recovery_salt: wrappedRec.saltB64,
          recovery_key_hint: hint,
          updated_by: currentUserId,
        })
        .eq("id", 1)
        .select("*")
        .single();

      if (krErr || !updatedKeyring) {
        throw new Error(krErr?.message ?? "Failed to update rotated keyring.");
      }

      const nonExtractableNextDek = await unwrapDataKeyWithSecret(
        wrappedPass,
        rotatePassphrase,
        false
      );

      setRecords(updatedRecords);
      setKeyring(updatedKeyring as VaultKeyring);
      setUnlockedSession(nonExtractableNextDek, nextVersion);
      setGeneratedRecoveryBanner(recoveryKey);
      setRotatePassphrase("");
      setStatusMsg(
        `Rotated vault to Key v${nextVersion} and re-encrypted ${updatedRecords.length} record(s) with fresh IVs.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Key rotation failed."
      );
    } finally {
      setBusy(false);
    }
  }

  const lotMap = new Map(
    lots.map((l) => [l.id, `${l.supplier_name} (${l.delivery_date})`])
  );

  return (
    <div className="space-y-6">
      {schemaNotice ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-950"
        >
          {schemaNotice}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {errorMsg}
        </div>
      ) : null}

      {statusMsg ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
        >
          {statusMsg}
        </div>
      ) : null}

      {generatedRecoveryBanner ? (
        <section
          role="region"
          aria-label="Recovery Key Backup"
          className="rounded-2xl border-2 border-amber-500 bg-amber-50 p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-stone-950">
            Save Your Vault Recovery Key Offline
          </h2>
          <p className="mt-1 text-xs text-stone-800">
            This Recovery Key is shown once. Store it offline (e.g. password
            manager or printed safe copy). If the Vault Passphrase is forgotten,
            this key recovers access without losing any encrypted records.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <code className="rounded-xl border border-amber-400 bg-white px-4 py-2.5 font-mono text-base font-bold tracking-wider text-stone-950">
              {generatedRecoveryBanner}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(generatedRecoveryBanner);
                setStatusMsg("Recovery Key copied to clipboard.");
              }}
              className="min-h-[44px] rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
            >
              Copy Recovery Key
            </button>
            <button
              type="button"
              onClick={() => setGeneratedRecoveryBanner(null)}
              className="min-h-[44px] rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
            >
              I Have Saved It Offline
            </button>
          </div>
        </section>
      ) : null}

      {/* Header & Session Lock Status */}
      <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-950">
              Encrypted Records Vault
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              Client-side Web Crypto <code>AES-GCM-256</code> encryption with
              unique per-record 96-bit random IVs. Plaintext never leaves your
              browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={
                isUnlocked
                  ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900"
                  : "rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900"
              }
            >
              {!keyring
                ? "Not Initialized"
                : isUnlocked
                  ? `Unlocked · Key v${keyVersion}`
                  : `Locked · Key v${keyring.key_version}`}
            </span>

            {isUnlocked ? (
              <button
                type="button"
                onClick={handleLockAndWipe}
                className="min-h-[44px] rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-stone-800"
              >
                Lock &amp; Wipe Key Now
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Case 1: Vault not initialized */}
      {!keyring ? (
        <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-stone-950">
            Initialize Workspace Vault
          </h2>
          {canManageKeyring ? (
            <form onSubmit={handleInitializeVault} className="mt-4 space-y-4">
              <p className="text-xs text-stone-700">
                Choose a strong Vault Passphrase. Your browser will generate a
                256-bit AES-GCM Data Encryption Key, wrap it with PBKDF2-SHA256
                ({DEFAULT_PBKDF2_ITERATIONS.toLocaleString()} iterations), and
                create a backup Recovery Key.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="setup_passphrase"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Vault Passphrase (min 10 chars)
                  </label>
                  <input
                    id="setup_passphrase"
                    type="password"
                    required
                    minLength={10}
                    value={setupPassphrase}
                    onChange={(e) => setSetupPassphrase(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup_confirm"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Confirm Passphrase
                  </label>
                  <input
                    id="setup_confirm"
                    type="password"
                    required
                    minLength={10}
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || Boolean(schemaNotice)}
                className="min-h-[48px] rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-50"
              >
                {busy ? "Initializing AES-GCM Keyring..." : "Initialize Vault"}
              </button>
            </form>
          ) : (
            <p className="mt-2 text-sm text-stone-700">
              An <code>admin</code> or <code>management</code> user must
              initialize the workspace vault keyring before encrypted records can
              be unlocked.
            </p>
          )}
        </section>
      ) : !isUnlocked ? (
        /* Case 2: Locked Vault -> Passphrase Unlock or Recovery */
        <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-stone-950">
                {showRecoveryForm
                  ? "Recover Vault via Recovery Key"
                  : "Unlock Session Key"}
              </h2>
              <p className="mt-1 text-xs text-stone-700">
                {records.length} encrypted{" "}
                {records.length === 1 ? "record" : "records"} stored as
                ciphertext in Supabase. Unlock in memory to decrypt.
              </p>
            </div>

            {canManageKeyring ? (
              <button
                type="button"
                onClick={() => {
                  setShowRecoveryForm((v) => !v);
                  setErrorMsg(null);
                }}
                className="min-h-[44px] rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 hover:bg-stone-100"
              >
                {showRecoveryForm
                  ? "Back to Passphrase Unlock"
                  : "Forgot Passphrase? Recover"}
              </button>
            ) : null}
          </div>

          {!showRecoveryForm ? (
            <form onSubmit={handleUnlockVault} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="unlock_passphrase"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Vault Passphrase
                </label>
                <input
                  id="unlock_passphrase"
                  type="password"
                  required
                  value={unlockPassphrase}
                  onChange={(e) => setUnlockPassphrase(e.target.value)}
                  placeholder="Enter passphrase to unwrap session key"
                  className="mt-1.5 min-h-[48px] w-full max-w-md rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-50"
              >
                {busy ? "Deriving Key & Unlocking..." : "Unlock Vault"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRecoverVault} className="mt-5 space-y-4">
              {keyring.recovery_key_hint ? (
                <p className="text-xs text-stone-700">
                  Recovery key hint:{" "}
                  <code className="rounded bg-stone-100 px-2 py-0.5 font-mono font-bold">
                    {keyring.recovery_key_hint}
                  </code>
                </p>
              ) : null}

              <div>
                <label
                  htmlFor="recovery_key"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  24-Character Recovery Key
                </label>
                <input
                  id="recovery_key"
                  type="text"
                  required
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 font-mono text-base text-stone-950"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="recovery_new_passphrase"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    New Vault Passphrase (min 10 chars)
                  </label>
                  <input
                    id="recovery_new_passphrase"
                    type="password"
                    required
                    minLength={10}
                    value={recoveryNewPassphrase}
                    onChange={(e) => setRecoveryNewPassphrase(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>
                <div>
                  <label
                    htmlFor="recovery_new_confirm"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Confirm New Passphrase
                  </label>
                  <input
                    id="recovery_new_confirm"
                    type="password"
                    required
                    minLength={10}
                    value={recoveryNewConfirm}
                    onChange={(e) => setRecoveryNewConfirm(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] rounded-xl bg-amber-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-amber-800 disabled:opacity-50"
              >
                {busy
                  ? "Recovering & Re-wrapping Key..."
                  : "Recover Vault & Set New Passphrase"}
              </button>
            </form>
          )}
        </section>
      ) : (
        /* Case 3: Unlocked Session -> Create, Decrypt, Rotate */
        <>
          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-stone-950">
              Encrypt &amp; Save Sensitive Record
            </h2>
            <p className="mt-1 text-xs text-stone-700">
              Fields below are JSON-encoded and encrypted with{" "}
              <code>AES-GCM-256</code> in your browser before Supabase receives{" "}
              <code>ciphertext</code> and a fresh 12-byte <code>iv</code>.
            </p>

            <form
              onSubmit={handleCreateEncryptedRecord}
              className="mt-4 space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label
                    htmlFor="vault_title"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Record Title
                  </label>
                  <input
                    id="vault_title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Dec 12 Final Settlement"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vault_category"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Category
                  </label>
                  <select
                    id="vault_category"
                    value={category}
                    onChange={(e) =>
                      setCategory(
                        e.target.value as DecryptedSecurePayload["category"]
                      )
                    }
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                  >
                    <option value="settlement">settlement</option>
                    <option value="owner_payout">owner_payout</option>
                    <option value="rate_note">rate_note</option>
                    <option value="private_memo">private_memo</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="vault_lot_id"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Linked Incoming Lot (Optional)
                  </label>
                  <select
                    id="vault_lot_id"
                    value={lotId}
                    onChange={(e) => setLotId(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 bg-white px-3.5 py-2.5 text-base text-stone-950"
                  >
                    <option value="">None (Standalone)</option>
                    {lots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.supplier_name} ({l.delivery_date})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="vault_owner"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Owner / Party Name
                  </label>
                  <input
                    id="vault_owner"
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Sensitive owner / payee name"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vault_amount"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Settlement / Rate Amount (₹)
                  </label>
                  <input
                    id="vault_amount"
                    type="text"
                    inputMode="decimal"
                    value={amountInr}
                    onChange={(e) => setAmountInr(e.target.value)}
                    placeholder="e.g. 125000"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="vault_notes"
                  className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                >
                  Private Notes (Bank / UPI / Remarks)
                </label>
                <textarea
                  id="vault_notes"
                  rows={2}
                  value={privateNotes}
                  onChange={(e) => setPrivateNotes(e.target.value)}
                  placeholder="Encrypted before leaving your browser..."
                  className="mt-1.5 min-h-[72px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-50"
              >
                {busy ? "Encrypting & Saving..." : "Encrypt & Save Record"}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-stone-950">
                Decrypted Vault Records
              </h2>
              <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-800">
                {decryptedRows.length} records
              </span>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-stone-300">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-stone-100 text-xs uppercase tracking-wide text-stone-700">
                  <tr>
                    <th className="px-4 py-3 font-bold">Title &amp; Category</th>
                    <th className="px-4 py-3 font-bold">Owner / Party</th>
                    <th className="px-4 py-3 font-bold">Amount (₹)</th>
                    <th className="px-4 py-3 font-bold">Lot</th>
                    <th className="px-4 py-3 font-bold">Crypto Metadata</th>
                    {canManageKeyring ? (
                      <th className="px-4 py-3 text-right font-bold">Action</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {decryptedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManageKeyring ? 6 : 5}
                        className="px-4 py-6 text-center text-sm text-stone-600"
                      >
                        No encrypted records stored yet.
                      </td>
                    </tr>
                  ) : (
                    decryptedRows.map(({ row, payload, decryptError }) => (
                      <tr key={row.id} className="border-t border-stone-200 align-top">
                        <td className="px-4 py-3">
                          {payload ? (
                            <>
                              <p className="font-bold text-stone-950">
                                {payload.title}
                              </p>
                              <p className="text-xs text-stone-600">
                                {payload.category}
                              </p>
                              {payload.privateNotes ? (
                                <p className="mt-1 text-xs text-stone-800">
                                  {payload.privateNotes}
                                </p>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-xs font-semibold text-red-700">
                              {decryptError}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-stone-900">
                          {payload?.ownerName ?? "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-sm text-stone-900">
                          {payload?.amountInr ? `₹${payload.amountInr}` : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-stone-800">
                          {row.lot_id ? lotMap.get(row.lot_id) ?? `#${row.lot_id}` : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-stone-700">
                          <div>{row.alg}</div>
                          <div>v{row.key_version} · IV {row.iv.slice(0, 8)}…</div>
                        </td>
                        {canManageKeyring ? (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(row.id)}
                              className="min-h-[40px] rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
                            >
                              Delete
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {canManageKeyring ? (
            <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-stone-950">
                Key Rotation &amp; Recovery Plan
              </h2>
              <p className="mt-1 text-xs text-stone-700">
                Rotating generates a fresh 256-bit DEK (Key v
                {keyring.key_version + 1}), re-encrypts all existing records in
                your browser with new random IVs, and issues a new Recovery Key
                so no locked records are ever lost.
              </p>

              <form onSubmit={handleRotateKey} className="mt-4 flex flex-wrap items-end gap-3">
                <div className="min-w-[240px] flex-1">
                  <label
                    htmlFor="rotate_passphrase"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-900"
                  >
                    Confirm Current Passphrase to Rotate
                  </label>
                  <input
                    id="rotate_passphrase"
                    type="password"
                    required
                    value={rotatePassphrase}
                    onChange={(e) => setRotatePassphrase(e.target.value)}
                    placeholder="Current vault passphrase"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-stone-400 px-3.5 py-2.5 text-base text-stone-950"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] rounded-xl bg-stone-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-stone-800 disabled:opacity-50"
                >
                  {busy
                    ? "Rotating & Re-encrypting..."
                    : `Rotate Key to v${keyring.key_version + 1}`}
                </button>
              </form>
            </section>
          ) : null}
        </>
      )}

      {/* Always-visible Recovery & Idle Wipe Runbook */}
      <section className="rounded-2xl border border-stone-300 bg-stone-100 p-5 text-xs leading-relaxed text-stone-800">
        <h2 className="text-sm font-bold text-stone-950">
          Encryption, Wipe &amp; Recovery Runbook
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <strong>Zero-Server Plaintext:</strong> Sensitive payloads are
            encrypted in the browser using <code>AES-GCM-256</code> and a fresh
            random 12-byte IV per record. Supabase stores only{" "}
            <code>ciphertext</code>, <code>iv</code>, and wrapped keyring
            metadata.
          </li>
          <li>
            <strong>Immediate Key Wipe:</strong> Signing out, clicking{" "}
            <em>Lock &amp; Wipe Key Now</em>, clicking{" "}
            <em>Wipe In-Memory Keys Now</em> in User Settings, or exceeding your
            idle timeout ({autoLockMinutes} min,{" "}
            {wipeKeysOnIdle ? "auto-wipe enabled" : "auto-wipe disabled"}) drops
            the non-extractable session key from memory immediately.
          </li>
          <li>
            <strong>Zero-Loss Recovery &amp; Rotation:</strong> Keep the
            24-character Recovery Key stored offline. An admin or manager can
            reset a forgotten passphrase without re-encrypting or losing any
            records, or rotate the master key cleanly to a new version.
          </li>
        </ul>
      </section>
    </div>
  );
}
