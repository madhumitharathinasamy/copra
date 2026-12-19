"use client";

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const normalized = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function isPlatformBiometricSupported(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    typeof window.PublicKeyCredential === "undefined" ||
    !navigator.credentials
  ) {
    return false;
  }

  try {
    if (
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
      "function"
    ) {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return true;
  } catch {
    return false;
  }
}

export interface ChallengeResponse {
  challenge: string;
  userId: string;
  username: string;
  email: string;
  credentials: Array<{
    id: number;
    credential_id: string;
    device_label: string;
    last_used_at: string | null;
    created_at: string;
  }>;
}

export async function fetchBiometricChallenge(): Promise<ChallengeResponse> {
  const res = await fetch("/api/auth/biometric/challenge", {
    method: "GET",
    credentials: "same-origin",
  });
  const body = (await res.json()) as ChallengeResponse & { error?: string };
  if (!res.ok) {
    throw new Error(body.error ?? "Unable to initialize biometric challenge.");
  }
  return body;
}

export async function enrollDeviceBiometric(deviceLabel?: string): Promise<{
  success: string;
  credential: {
    id: number;
    credential_id: string;
    device_label: string;
    created_at: string;
  };
}> {
  const challengeData = await fetchBiometricChallenge();
  const userHandle = new TextEncoder().encode(challengeData.userId);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: base64UrlToBuffer(challengeData.challenge),
      rp: {
        name: "CocoShell Pro",
        id: window.location.hostname,
      },
      user: {
        id: userHandle,
        name: challengeData.email,
        displayName: challengeData.username,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256
        { type: "public-key", alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      timeout: 60_000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error("Fingerprint setup was cancelled.");
  }

  const attestationResponse =
    credential.response as AuthenticatorAttestationResponse & {
      getPublicKey?: () => ArrayBuffer | null;
      getPublicKeyAlgorithm?: () => number;
    };

  if (typeof attestationResponse.getPublicKey !== "function") {
    throw new Error(
      "This browser does not expose WebAuthn public keys (use Chrome/Safari on mobile or latest system WebView)."
    );
  }

  const spkiBuffer = attestationResponse.getPublicKey();
  if (!spkiBuffer) {
    throw new Error("Unable to read biometric public key from device.");
  }

  const alg =
    typeof attestationResponse.getPublicKeyAlgorithm === "function"
      ? attestationResponse.getPublicKeyAlgorithm()
      : -7;

  const detectedLabel =
    deviceLabel?.trim() ||
    (/Android/i.test(navigator.userAgent)
      ? "Android Fingerprint"
      : /iPhone|iPad/i.test(navigator.userAgent)
        ? "iPhone / iPad Biometric"
        : "Device Biometric");

  const registerRes = await fetch("/api/auth/biometric/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      challenge: challengeData.challenge,
      credential_id: credential.id,
      public_key_spki: bufferToBase64Url(spkiBuffer),
      algorithm: alg,
      client_data_json: bufferToBase64Url(attestationResponse.clientDataJSON),
      device_label: detectedLabel,
    }),
  });

  const registerBody = (await registerRes.json()) as {
    error?: string;
    success?: string;
    credential?: {
      id: number;
      credential_id: string;
      device_label: string;
      created_at: string;
    };
  };

  if (!registerRes.ok || !registerBody.credential) {
    throw new Error(
      registerBody.error ?? "Failed to save device fingerprint."
    );
  }

  return {
    success: registerBody.success ?? "Fingerprint enabled.",
    credential: registerBody.credential,
  };
}

export async function verifyDeviceBiometric(): Promise<boolean> {
  const challengeData = await fetchBiometricChallenge();
  if (challengeData.credentials.length === 0) {
    throw new Error("No fingerprint registered for this account.");
  }

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToBuffer(challengeData.challenge),
      rpId: window.location.hostname,
      allowCredentials: challengeData.credentials.map((c) => ({
        type: "public-key",
        id: base64UrlToBuffer(c.credential_id),
        transports: ["internal"],
      })),
      userVerification: "required",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error("Fingerprint verification cancelled.");
  }

  const assertionResponse = assertion.response as AuthenticatorAssertionResponse;

  const verifyRes = await fetch("/api/auth/biometric/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      challenge: challengeData.challenge,
      credential_id: assertion.id,
      client_data_json: bufferToBase64Url(assertionResponse.clientDataJSON),
      authenticator_data: bufferToBase64Url(
        assertionResponse.authenticatorData
      ),
      signature: bufferToBase64Url(assertionResponse.signature),
    }),
  });

  const verifyBody = (await verifyRes.json()) as {
    verified?: boolean;
    error?: string;
  };

  if (!verifyRes.ok || !verifyBody.verified) {
    throw new Error(verifyBody.error ?? "Fingerprint verification failed.");
  }

  return true;
}
