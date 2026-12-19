import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import { generateWebAuthnChallenge } from "@/lib/security/webauthn";

export async function GET() {
  const { userId, profile } = await getAuthProfile();
  if (!userId || !isProfileApproved(profile) || !profile?.role) {
    return NextResponse.json(
      { error: "Unauthorized: approved session required." },
      { status: 403 }
    );
  }

  const supabase = await createClient();
  const challenge = generateWebAuthnChallenge();
  const expiresAt = new Date(Date.now() + 2 * 60_000).toISOString();

  // Clean up expired challenges for this user
  await supabase
    .from("biometric_challenges")
    .delete()
    .eq("user_id", userId)
    .lt("expires_at", new Date().toISOString());

  const { error: insertError } = await supabase
    .from("biometric_challenges")
    .insert({
      user_id: userId,
      challenge,
      expires_at: expiresAt,
    });

  if (insertError) {
    return NextResponse.json(
      {
        error: `Biometric schema not ready (${insertError.message}). Run db/schema.sql in Supabase SQL Editor.`,
      },
      { status: 500 }
    );
  }

  const { data: creds } = await supabase
    .from("user_biometrics")
    .select("id, credential_id, device_label, last_used_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  return NextResponse.json({
    challenge,
    userId,
    username: profile.username ?? profile.email,
    email: profile.email,
    credentials: creds ?? [],
  });
}
