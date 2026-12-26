import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicEnv } from "./env";

/**
 * Creates a browser Supabase client using only the public URL and public key.
 * Row Level Security (RLS) enforces all access boundaries.
 */
export function createClient() {
  const { supabaseUrl, supabaseKey } = getSupabasePublicEnv();
  return createBrowserClient(supabaseUrl, supabaseKey, {
    cookieOptions: {
      path: "/",
      sameSite: "lax",
      maxAge: 400 * 24 * 60 * 60,
    },
  });
}
