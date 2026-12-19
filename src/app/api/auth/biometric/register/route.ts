import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import {
  resolveExpectedOriginsAndRpId,
  validateSpkiPublicKey,
  verifyClientDataJson,
} from "@/lib/security/webauthn";

export async function POST(request: NextRequest) {
  try {
    const { userId, profile } = await getAuthProfile();
    if (!userId || !isProfileApproved(profile) || !profile?.role) {
      return NextResponse.json(
        { error: "Unauthorized: approved session required." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      challenge?: string;
      credential_id?: string;
      public_key_spki?: string;
      algorithm?: number;
      client_data_json?: string;
      device_label?: string;
    };

    const challenge = String(body.challenge ?? "").trim();
    const credentialId = String(body.credential_id ?? "").trim();
    const publicKeySpki = String(body.public_key_spki ?? "").trim();
    const algorithm = Number(body.algorithm ?? -7);
    const clientDataJson = String(body.client_data_json ?? "").trim();
    const deviceLabel =
      String(body.device_label ?? "").trim() || "Device Fingerprint";

    if (!challenge || !credentialId || !publicKeySpki || !clientDataJson) {
      return NextResponse.json(
        { error: "Missing biometric registration parameters." },
        { status: 400 }
      );
    }

    if (!validateSpkiPublicKey(publicKeySpki, algorithm)) {
      return NextResponse.json(
        { error: "Unsupported or invalid biometric public key format." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: challengeRow } = await supabase
      .from("biometric_challenges")
      .select("id, expires_at")
      .eq("user_id", userId)
      .eq("challenge", challenge)
      .maybeSingle();

    if (
      !challengeRow ||
      Date.parse(String(challengeRow.expires_at)) < Date.now()
    ) {
      return NextResponse.json(
        { error: "Registration challenge expired. Please try again." },
        { status: 400 }
      );
    }

    await supabase
      .from("biometric_challenges")
      .delete()
      .eq("id", challengeRow.id);

    const { origins } = resolveExpectedOriginsAndRpId(
      request.url,
      request.headers.get("origin"),
      request.headers.get("host")
    );

    const clientCheck = verifyClientDataJson({
      clientDataJsonB64Url: clientDataJson,
      expectedType: "webauthn.create",
      expectedChallenge: challenge,
      expectedOrigins: origins,
    });

    if (!clientCheck.ok) {
      return NextResponse.json({ error: clientCheck.error }, { status: 400 });
    }

    const { data: inserted, error: insertError } = await supabase
      .from("user_biometrics")
      .insert({
        user_id: userId,
        credential_id: credentialId,
        public_key_spki: publicKeySpki,
        algorithm,
        device_label: deviceLabel.slice(0, 64),
      })
      .select("id, credential_id, device_label, created_at")
      .single();

    if (insertError) {
      return NextResponse.json(
        { error: `Failed to save device fingerprint: ${insertError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: "Fingerprint / Biometric App Lock enabled for this device.",
      credential: inserted,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid biometric registration request." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { userId, profile } = await getAuthProfile();
  if (!userId || !isProfileApproved(profile) || !profile?.role) {
    return NextResponse.json(
      { error: "Unauthorized: approved session required." },
      { status: 403 }
    );
  }

  const id = Number(request.nextUrl.searchParams.get("id") ?? 0);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json(
      { error: "Invalid biometric credential ID." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("user_biometrics")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    return NextResponse.json(
      { error: `Failed to remove device fingerprint: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
