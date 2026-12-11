export type ProfileRole = "admin" | "father" | "staff";

export type ProfileStatus = "pending" | "approved" | "rejected";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: ProfileRole | null;
  status: ProfileStatus;
  created_at: string;
  updated_at: string;
}
