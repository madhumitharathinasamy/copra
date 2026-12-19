export type ProfileRole = "admin" | "father" | "management" | "staff";

export type ProfileStatus = "pending" | "approved" | "rejected";

export type PreferredLanguage = "en" | "ta";

export type LotStatus = "received" | "drying" | "processed";

export interface Profile {
  id: string;
  username: string | null;
  email: string;
  full_name: string | null;
  role: ProfileRole | null;
  status: ProfileStatus;
  created_at: string;
  updated_at: string;
}

export interface AdminSettings {
  id: number;
  default_labor_rate: number;
  default_transport_rate: number;
  default_copra_rate: number;
  default_shell_rate: number;
  vettal_rate_per_1000: number;
  uri_aal_rate_per_1000: number;
  driver_fee: number;
  eathu_kooli_rate_per_1000: number;
  odai_aal_rate_per_1000: number;
  default_husk_rate: number;
  default_ice_cream_shell_price: number;
  default_reference_copra_rate: number;
  default_settlement_copra_rate: number;
  branch_name: string;
  require_dual_approval: boolean;
  allow_manual_rate_override: boolean;
  system_notes: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface CopraMakingDefaultRates {
  vettal_rate_per_1000: number;
  uri_aal_rate_per_1000: number;
  driver_fee: number;
  eathu_kooli_rate_per_1000: number;
  odai_aal_rate_per_1000: number;
  default_copra_rate: number;
  default_husk_rate: number;
  default_shell_rate: number;
  default_ice_cream_shell_price: number;
  default_reference_copra_rate: number;
  default_settlement_copra_rate: number;
  allow_manual_rate_override: boolean;
}

export interface ManagementSettings {
  id: number;
  lot_prefix: string;
  auto_batch_numbering: boolean;
  default_drying_hours: number;
  require_moisture_check: boolean;
  voice_entry_enabled: boolean;
  high_contrast_mode: boolean;
  large_touch_targets: boolean;
  processing_rules: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface UserSettings {
  user_id: string;
  preferred_language: PreferredLanguage;
  auto_lock_minutes: number;
  wipe_keys_on_idle: boolean;
  compact_density: boolean;
  updated_at: string;
}

export interface IncomingLot {
  id: number;
  delivery_date: string;
  supplier_name: string;
  coconut_count: number;
  coconut_weight_kg: number | null;
  coconut_market_price: number | null;
  lot_status: LotStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface CopraMakingBatch {
  id: number;
  lot_id: number;
  coconut_weight_kg: number;
  coconut_market_price: number;
  vettal_rate_per_1000: number;
  uri_aal_rate_per_1000: number;
  driver_fee: number;
  eathu_kooli_rate_per_1000: number;
  odai_aal_rate_per_1000: number;
  other_expenses: number;
  husk_count: number;
  husk_market_price: number;
  shell_weight_kg: number;
  shell_market_price: number;
  normal_shell_count: number | null;
  copra_weight_kg: number;
  copra_market_price: number;
  total_spend: number;
  total_return: number;
  copra_percentage: number;
  net_profit_loss: number;
  is_completed: boolean;
  completed_at: string | null;
  ice_cream_shell_enabled: boolean;
  ice_cream_coconut_count: number;
  remaining_copra_coconuts: number;
  selected_shell_count: number;
  shell_price_per_shell: number;
  ice_cream_shell_value: number;
  father_copra_weight_kg: number;
  reference_copra_rate: number;
  settlement_copra_rate: number;
  copra_difference_value: number;
  father_normal_shell_weight_kg: number;
  father_normal_shell_rate: number;
  father_normal_shell_value: number;
  father_deductions: number;
  amount_to_return_to_father: number;
  father_profit_loss: number;
  ice_cream_extra_expense: number;
  ice_cream_copra_return: number;
  your_spend: number;
  your_return: number;
  your_profit_loss: number;
  ice_cream_completed: boolean;
  ice_cream_completed_at: string | null;
  notes: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CopraOutputBatch {
  id: number;
  lot_id: number;
  batch_date: string;
  copra_weight_kg: number;
  copra_market_price: number;
  is_done: boolean;
  completed_at: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface VaultKeyring {
  id: number;
  key_version: number;
  kdf_algorithm: string;
  kdf_iterations: number;
  wrapped_dek_passphrase: string;
  passphrase_iv: string;
  passphrase_salt: string;
  wrapped_dek_recovery: string;
  recovery_iv: string;
  recovery_salt: string;
  recovery_key_hint: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SecureRecordRow {
  id: number;
  lot_id: number | null;
  ciphertext: string;
  iv: string;
  alg: "AES-GCM-256";
  key_version: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DecryptedSecurePayload {
  title: string;
  category: "settlement" | "owner_payout" | "rate_note" | "private_memo";
  ownerName: string;
  amountInr: string;
  privateNotes: string;
}

export interface UserBiometric {
  id: number;
  user_id: string;
  credential_id: string;
  public_key_spki: string;
  algorithm: number;
  device_label: string;
  last_used_at: string | null;
  created_at: string;
}
