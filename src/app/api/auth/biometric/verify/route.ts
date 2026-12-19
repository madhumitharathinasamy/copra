import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthProfile, isProfileApproved } from "@/lib/auth/session";
import {
  resolveExpectedOriginsAndRpId,
  verifyClientDataJson,
  verifyWebAuthnAssertionSignature,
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
      client_data_json?: string;
      authenticator_data?: string;
      signature?: string;
    };

    const challenge = String(body.challenge ?? "").trim();
    const credentialId = String(body.credential_id ?? "").trim();
    const clientDataJson = String(body.client_data_json ?? "").trim();
    const authenticatorData = String(body.authenticator_data ?? "").trim();
    const signature = String(body.signature ?? "").trim();

    if (
      !challenge ||
      !credentialId ||
      !clientDataJson ||
      !authenticatorData ||
      !signature
    ) {
      return NextResponse.json(
        { error: "Incomplete biometric verification payload." },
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
        { error: "Biometric challenge expired. Tap Scan Fingerprint again." },
        { status: 400 }
      );
    }

    // Consume single-use challenge immediately
    await supabase
      .from("biometric_challenges")
      .delete()
      .eq("id", challengeRow.id);

    const { data: credRow } = await supabase
      .from("user_biometrics")
      .select("id, public_key_spki, algorithm")
      .eq("user_id", userId)
      .eq("credential_id", credentialId)
      .maybeSingle();

    if (!credRow) {
      return NextResponse.json(
        { error: "This fingerprint is not registered on your account." },
        { status: 404 }
      );
    }

    const { rpId, origins } = resolveExpectedOriginsAndRpId(
      request.url,
      request.headers.get("origin"),
      request.headers.get("host")
    );

    const clientCheck = verifyClientDataJson({
      clientDataJsonB64Url: clientDataJson,
      expectedType: "webauthn.get",
      expectedChallenge: challenge,
      expectedOrigins: origins,
    });
    if (!clientCheck.ok) {
      return NextResponse.json({ error: clientCheck.error }, { status: 403 });
    }

    const sigCheck = verifyWebAuthnAssertionSignature({
      publicKeySpkiB64: credRow.public_key_spki,
      algorithm: Number(credRow.algorithm),
      authenticatorDataB64Url: authenticatorData,
      clientDataJsonB64Url: clientDataJson,
      signatureB64Url: signature,
      expectedRpId: rpId,
    });

    if (!sigCheck.ok) {
      return NextResponse.json({ error: sigCheck.error }, { status: 403 });
    }

    await supabase
      .from("user_biometrics")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", credRow.id);

    return NextResponse.json({
      verified: true,
      userId,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid biometric verification request." },
      { status: 400 }
    );
  }
}
