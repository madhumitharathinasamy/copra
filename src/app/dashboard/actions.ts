"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { saveCopraBatchFromValues } from "@/lib/copra/save-batch";
import type { LotStatus, PreferredLanguage, ProfileRole, ProfileStatus } from "@/types/database";

export interface ActionFeedbackState {
  error?: string;
  success?: string;
}

const VALID_ROLES: readonly ProfileRole[] = [
  "admin",
  "father",
  "management",
  "staff",
];
const VALID_STATUSES: readonly ProfileStatus[] = [
  "pending",
  "approved",
  "rejected",
];
const VALID_LANGUAGES: readonly PreferredLanguage[] = ["en", "ta"];
const VALID_LOT_STATUSES: readonly LotStatus[] = [
  "received",
  "drying",
  "processed",
];

function parseNonNegativeNumber(raw: FormDataEntryValue | null, label: string): {
  value?: number;
  error?: string;
} {
  const parsed = Number(raw ?? 0);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { error: `${label} must be a valid non-negative number.` };
  }
  return { value: Math.round(parsed * 100) / 100 };
}

export async function updateUserApprovalAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const { userId, profile } = await getAuthProfile();
  if (!userId || !isProfileApproved(profile) || profile?.role !== "admin") {
    return { error: "Unauthorized: only approved admins can manage users." };
  }

  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const nextStatus = String(formData.get("status") ?? "").trim() as ProfileStatus;
  const rawRole = String(formData.get("role") ?? "").trim();
  const nextRole = rawRole ? (rawRole as ProfileRole) : null;

  if (!targetUserId) {
    return { error: "Missing target user ID." };
  }

  if (!VALID_STATUSES.includes(nextStatus)) {
    return { error: "Invalid approval status." };
  }

  if (nextRole !== null && !VALID_ROLES.includes(nextRole)) {
    return { error: "Invalid role selection." };
  }

  if (nextStatus === "approved" && nextRole === null) {
    return { error: "Assign a role before approving a user." };
  }

  if (
    targetUserId === profile.id &&
    (nextStatus !== "approved" || nextRole !== "admin")
  ) {
    return {
      error: "You cannot remove your own admin role or approval status.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      status: nextStatus,
      role: nextStatus === "rejected" ? null : nextRole,
    })
    .eq("id", targetUserId);

  if (error) {
    return { error: `Failed to update user: ${error.message}` };
  }

  revalidatePath("/dashboard/admin");
  return { success: "User approval and role updated." };
}

export async function updateAdminSettingsAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const { userId, profile } = await getAuthProfile();
  if (!userId || !isProfileApproved(profile) || profile?.role !== "admin") {
    return { error: "Unauthorized: Admin Settings require role = 'admin'." };
  }

  const labor = parseNonNegativeNumber(
    formData.get("default_labor_rate"),
    "Default labor rate"
  );
  if (labor.error) return { error: labor.error };

  const transport = parseNonNegativeNumber(
    formData.get("default_transport_rate"),
    "Default transport rate"
  );
  if (transport.error) return { error: transport.error };

  const copra = parseNonNegativeNumber(
    formData.get("default_copra_rate"),
    "Default copra rate"
  );
  if (copra.error) return { error: copra.error };

  const shell = parseNonNegativeNumber(
    formData.get("default_shell_rate"),
    "Default shell rate"
  );
  if (shell.error) return { error: shell.error };

  const vettal = parseNonNegativeNumber(
    formData.get("vettal_rate_per_1000"),
    "Vettal rate (per coconut)"
  );
  if (vettal.error) return { error: vettal.error };

  const uriAal = parseNonNegativeNumber(
    formData.get("uri_aal_rate_per_1000"),
    "Uri aal rate (per coconut)"
  );
  if (uriAal.error) return { error: uriAal.error };

  const driverFee = parseNonNegativeNumber(
    formData.get("driver_fee"),
    "Driver fee"
  );
  if (driverFee.error) return { error: driverFee.error };

  const eathuKooli = parseNonNegativeNumber(
    formData.get("eathu_kooli_rate_per_1000"),
    "Eathu kooli rate (per coconut)"
  );
  if (eathuKooli.error) return { error: eathuKooli.error };

  const odaiAal = parseNonNegativeNumber(
    formData.get("odai_aal_rate_per_1000"),
    "Odai aal rate (per coconut)"
  );
  if (odaiAal.error) return { error: odaiAal.error };

  const huskRate = parseNonNegativeNumber(
    formData.get("default_husk_rate"),
    "Default husk price"
  );
  if (huskRate.error) return { error: huskRate.error };

  const icShellPrice = parseNonNegativeNumber(
    formData.get("default_ice_cream_shell_price"),
    "Default ice cream shell price (per shell)"
  );
  if (icShellPrice.error) return { error: icShellPrice.error };

  const refCopraRate = parseNonNegativeNumber(
    formData.get("default_reference_copra_rate"),
    "Default reference copra rate"
  );
  if (refCopraRate.error) return { error: refCopraRate.error };

  const settleCopraRate = parseNonNegativeNumber(
    formData.get("default_settlement_copra_rate"),
    "Default discounted settlement copra rate"
  );
  if (settleCopraRate.error) return { error: settleCopraRate.error };

  const branchName = String(formData.get("branch_name") ?? "").trim();
  if (!branchName) {
    return { error: "Branch name is required." };
  }

  const requireDualApproval = formData.get("require_dual_approval") === "on";
  const allowManualRateOverride =
    formData.get("allow_manual_rate_override") === "on";
  const systemNotes = String(formData.get("system_notes") ?? "").trim() || null;

  const supabase = await createClient();
  const { error } = await supabase.from("admin_settings").upsert(
    {
      id: 1,
      default_labor_rate: labor.value,
      default_transport_rate: transport.value,
      default_copra_rate: copra.value,
      default_shell_rate: shell.value,
      vettal_rate_per_1000: vettal.value,
      uri_aal_rate_per_1000: uriAal.value,
      driver_fee: driverFee.value,
      eathu_kooli_rate_per_1000: eathuKooli.value,
      odai_aal_rate_per_1000: odaiAal.value,
      default_husk_rate: huskRate.value,
      default_ice_cream_shell_price: icShellPrice.value,
      default_reference_copra_rate: refCopraRate.value,
      default_settlement_copra_rate: settleCopraRate.value,
      branch_name: branchName,
      require_dual_approval: requireDualApproval,
      allow_manual_rate_override: allowManualRateOverride,
      system_notes: systemNotes,
      updated_by: profile.id,
    },
    { onConflict: "id" }
  );

  if (error) {
    return { error: `Failed to save Admin Settings: ${error.message}` };
  }

  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/copra-making");
  revalidatePath("/dashboard/ice-cream-shell");
  return { success: "System-wide Admin Settings saved." };
}

export async function updateManagementSettingsAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const { userId, profile } = await getAuthProfile();
  if (
    !userId ||
    !isProfileApproved(profile) ||
    !profile?.role ||
    !["admin", "management"].includes(profile.role)
  ) {
    return {
      error:
        "Unauthorized: Management Settings require role = 'management' or 'admin'.",
    };
  }

  const lotPrefix = String(formData.get("lot_prefix") ?? "").trim().toUpperCase();
  if (!lotPrefix || lotPrefix.length > 16) {
    return { error: "Lot prefix must be 1-16 characters." };
  }

  const dryingHours = Number(formData.get("default_drying_hours") ?? 48);
  if (!Number.isInteger(dryingHours) || dryingHours < 0 || dryingHours > 720) {
    return { error: "Default drying hours must be an integer between 0 and 720." };
  }

  const autoBatchNumbering = formData.get("auto_batch_numbering") === "on";
  const requireMoistureCheck = formData.get("require_moisture_check") === "on";
  const voiceEntryEnabled = formData.get("voice_entry_enabled") === "on";
  const highContrastMode = formData.get("high_contrast_mode") === "on";
  const largeTouchTargets = formData.get("large_touch_targets") === "on";
  const processingRules =
    String(formData.get("processing_rules") ?? "").trim() || null;

  const supabase = await createClient();
  const { error } = await supabase.from("management_settings").upsert(
    {
      id: 1,
      lot_prefix: lotPrefix,
      auto_batch_numbering: autoBatchNumbering,
      default_drying_hours: dryingHours,
      require_moisture_check: requireMoistureCheck,
      voice_entry_enabled: voiceEntryEnabled,
      high_contrast_mode: highContrastMode,
      large_touch_targets: largeTouchTargets,
      processing_rules: processingRules,
      updated_by: profile.id,
    },
    { onConflict: "id" }
  );

  if (error) {
    return { error: `Failed to save Management Settings: ${error.message}` };
  }

  revalidatePath("/dashboard/management");
  return { success: "Management operational preferences saved." };
}

export async function updateUserSettingsAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const { userId, profile } = await getAuthProfile();
  if (
    !userId ||
    !isProfileApproved(profile) ||
    !profile?.role ||
    !["admin", "management", "staff"].includes(profile.role)
  ) {
    return { error: "Unauthorized: User Settings are restricted for this role." };
  }

  const fullName = String(formData.get("full_name") ?? "").trim() || null;
  const preferredLanguage = String(
    formData.get("preferred_language") ?? "en"
  ).trim() as PreferredLanguage;

  if (!VALID_LANGUAGES.includes(preferredLanguage)) {
    return { error: "Language must be English ('en') or தமிழ் ('ta')." };
  }

  const autoLockMinutes = Number(formData.get("auto_lock_minutes") ?? 15);
  if (
    !Number.isInteger(autoLockMinutes) ||
    autoLockMinutes < 1 ||
    autoLockMinutes > 240
  ) {
    return { error: "Auto-lock minutes must be an integer between 1 and 240." };
  }

  const wipeKeysOnIdle = formData.get("wipe_keys_on_idle") === "on";
  const compactDensity = formData.get("compact_density") === "on";

  const supabase = await createClient();

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ full_name: fullName })
    .eq("id", profile.id);

  if (profileError) {
    return { error: `Failed to update profile: ${profileError.message}` };
  }

  const { error: settingsError } = await supabase.from("user_settings").upsert(
    {
      user_id: profile.id,
      preferred_language: preferredLanguage,
      auto_lock_minutes: autoLockMinutes,
      wipe_keys_on_idle: wipeKeysOnIdle,
      compact_density: compactDensity,
    },
    { onConflict: "user_id" }
  );

  if (settingsError) {
    return { error: `Failed to save User Settings: ${settingsError.message}` };
  }

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard", "layout");
  return { success: "User profile and preferences saved." };
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseIncomingLotPayload(formData: FormData): {
  error?: string;
  data?: {
    delivery_date: string;
    supplier_name: string;
    coconut_count: number;
    coconut_weight_kg: number | null;
    coconut_market_price: number | null;
    lot_status: LotStatus;
    notes: string | null;
  };
} {
  const deliveryDate = String(formData.get("delivery_date") ?? "").trim();
  const supplierName = String(formData.get("supplier_name") ?? "").trim();
  const rawCount = String(formData.get("coconut_count") ?? "").trim();
  const coconutCount = rawCount === "" ? NaN : Number(rawCount);
  const rawWeight = String(formData.get("coconut_weight_kg") ?? "").trim();
  const coconutWeightKg =
    rawWeight === "" ? null : Math.round(Number(rawWeight) * 100) / 100;
  const rawMarketPrice = String(
    formData.get("coconut_market_price") ?? ""
  ).trim();
  const coconutMarketPrice =
    rawMarketPrice === ""
      ? null
      : Math.round(Number(rawMarketPrice) * 100) / 100;
  const lotStatus = String(
    formData.get("lot_status") ?? "received"
  ).trim() as LotStatus;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!ISO_DATE_PATTERN.test(deliveryDate)) {
    return { error: "Delivery date must be a valid YYYY-MM-DD date." };
  }

  if (!supplierName) {
    return { error: "Supplier name is required." };
  }

  if (!Number.isInteger(coconutCount) || coconutCount < 0) {
    return { error: "Coconuts count must be a non-negative integer." };
  }

  if (
    coconutWeightKg !== null &&
    (!Number.isFinite(coconutWeightKg) || coconutWeightKg < 0)
  ) {
    return { error: "Weight of coconut must be a non-negative number." };
  }

  if (
    coconutMarketPrice !== null &&
    (!Number.isFinite(coconutMarketPrice) || coconutMarketPrice < 0)
  ) {
    return { error: "Coconut market price must be a non-negative number." };
  }

  if (!VALID_LOT_STATUSES.includes(lotStatus)) {
    return { error: "Invalid lot status." };
  }

  return {
    data: {
      delivery_date: deliveryDate,
      supplier_name: supplierName,
      coconut_count: coconutCount,
      coconut_weight_kg: coconutWeightKg,
      coconut_market_price: coconutMarketPrice,
      lot_status: lotStatus,
      notes,
    },
  };
}

export async function createIncomingLotAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const { userId, profile } = await getAuthProfile();
  if (
    !userId ||
    !isProfileApproved(profile) ||
    !profile?.role ||
    !["admin", "management", "staff"].includes(profile.role)
  ) {
    return {
      error: "Read-only role or unauthorized: cannot create incoming lots.",
    };
  }

  const parsed = parseIncomingLotPayload(formData);
  if (parsed.error || !parsed.data) {
    return { error: parsed.error ?? "Invalid incoming lot input." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("incoming_lots").insert({
    ...parsed.data,
    created_by: profile.id,
  });

  if (error) {
    return { error: `Failed to log incoming lot: ${error.message}` };
  }

  revalidatePath("/dashboard/incoming-lots");
  revalidatePath("/dashboard/copra-making");
  return {
    success: `Incoming lot for ${parsed.data.supplier_name} (${parsed.data.delivery_date}) recorded.`,
  };
}

export async function updateIncomingLotAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const { userId, profile } = await getAuthProfile();
  if (
    !userId ||
    !isProfileApproved(profile) ||
    !profile?.role ||
    !["admin", "management", "staff"].includes(profile.role)
  ) {
    return {
      error: "Read-only role or unauthorized: cannot update incoming lots.",
    };
  }

  const lotId = Number(formData.get("lot_id") ?? 0);
  if (!Number.isInteger(lotId) || lotId <= 0) {
    return { error: "Missing or invalid lot ID." };
  }

  const parsed = parseIncomingLotPayload(formData);
  if (parsed.error || !parsed.data) {
    return { error: parsed.error ?? "Invalid incoming lot input." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("incoming_lots")
    .update(parsed.data)
    .eq("id", lotId);

  if (error) {
    return { error: `Failed to update incoming lot: ${error.message}` };
  }

  revalidatePath("/dashboard/incoming-lots");
  revalidatePath("/dashboard/copra-making");
  return {
    success: `Incoming lot for ${parsed.data.supplier_name} (${parsed.data.delivery_date}) updated.`,
  };
}

export async function deleteIncomingLotAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const { userId, profile } = await getAuthProfile();
  if (
    !userId ||
    !isProfileApproved(profile) ||
    !profile?.role ||
    !["admin", "management", "staff"].includes(profile.role)
  ) {
    return {
      error: "Read-only role or unauthorized: cannot delete incoming lots.",
    };
  }

  const lotId = Number(formData.get("lot_id") ?? 0);
  if (!Number.isInteger(lotId) || lotId <= 0) {
    return { error: "Missing or invalid lot ID." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("incoming_lots")
    .delete()
    .eq("id", lotId);

  if (error) {
    return { error: `Failed to delete incoming lot: ${error.message}` };
  }

  revalidatePath("/dashboard/incoming-lots");
  revalidatePath("/dashboard/copra-making");
  return { success: "Incoming lot deleted." };
}

export async function saveCopraBatchAction(
  _prevState: ActionFeedbackState,
  formData: FormData
): Promise<ActionFeedbackState> {
  const result = await saveCopraBatchFromValues(
    Object.fromEntries(formData.entries())
  );
  return result.body;
}
