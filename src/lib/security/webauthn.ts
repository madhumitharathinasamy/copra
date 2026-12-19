import crypto from "node:crypto";

export function toBase64Url(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function fromBase64Url(value: string): Buffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const normalized = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  return Buffer.from(normalized, "base64");
}

export function generateWebAuthnChallenge(): string {
  return toBase64Url(crypto.randomBytes(32));
}

export function verifyClientDataJson(params: {
  clientDataJsonB64Url: string;
  expectedType: "webauthn.create" | "webauthn.get";
  expectedChallenge: string;
  expectedOrigins: string[];
}): { ok: true; origin: string } | { ok: false; error: string } {
  try {
    const raw = fromBase64Url(params.clientDataJsonB64Url).toString("utf8");
    const parsed = JSON.parse(raw) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };

    if (parsed.type !== params.expectedType) {
      return { ok: false, error: "Unexpected WebAuthn ceremony type." };
    }
    if (parsed.challenge !== params.expectedChallenge) {
      return { ok: false, error: "Biometric challenge mismatch or expired." };
    }
    if (!parsed.origin || !params.expectedOrigins.includes(parsed.origin)) {
      return { ok: false, error: "Origin mismatch during biometric check." };
    }
    return { ok: true, origin: parsed.origin };
  } catch {
    return { ok: false, error: "Invalid clientDataJSON payload." };
  }
}

export function validateSpkiPublicKey(
  publicKeySpkiB64: string,
  algorithm: number
): boolean {
  if (algorithm !== -7 && algorithm !== -257) {
    return false;
  }
  try {
    const der = fromBase64Url(publicKeySpkiB64);
    const keyObj = crypto.createPublicKey({
      key: der,
      format: "der",
      type: "spki",
    });
    if (algorithm === -7 && keyObj.asymmetricKeyType !== "ec") return false;
    if (algorithm === -257 && keyObj.asymmetricKeyType !== "rsa") return false;
    return true;
  } catch {
    return false;
  }
}

export function verifyWebAuthnAssertionSignature(params: {
  publicKeySpkiB64: string;
  algorithm: number;
  authenticatorDataB64Url: string;
  clientDataJsonB64Url: string;
  signatureB64Url: string;
  expectedRpId: string;
}): { ok: true } | { ok: false; error: string } {
  try {
    const authData = fromBase64Url(params.authenticatorDataB64Url);
    if (authData.length < 37) {
      return { ok: false, error: "Malformed authenticatorData." };
    }

    const rpIdHash = authData.subarray(0, 32);
    const expectedRpHash = crypto
      .createHash("sha256")
      .update(params.expectedRpId, "utf8")
      .digest();

    if (!crypto.timingSafeEqual(rpIdHash, expectedRpHash)) {
      return { ok: false, error: "RP ID hash mismatch." };
    }

    const flags = authData[32];
    const userPresent = Boolean(flags & 0x01);
    const userVerified = Boolean(flags & 0x04);

    if (!userPresent || !userVerified) {
      return {
        ok: false,
        error: "Device fingerprint / user verification was not confirmed.",
      };
    }

    const clientDataBytes = fromBase64Url(params.clientDataJsonB64Url);
    const clientDataHash = crypto
      .createHash("sha256")
      .update(clientDataBytes)
      .digest();
    const signedPayload = Buffer.concat([authData, clientDataHash]);
    const signature = fromBase64Url(params.signatureB64Url);

    const keyObj = crypto.createPublicKey({
      key: fromBase64Url(params.publicKeySpkiB64),
      format: "der",
      type: "spki",
    });

    const verified = crypto.verify("sha256", signedPayload, keyObj, signature);
    if (!verified) {
      return { ok: false, error: "Invalid biometric cryptographic signature." };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: "Biometric signature verification failed." };
  }
}

export function resolveExpectedOriginsAndRpId(
  requestUrl: string,
  originHeader: string | null,
  hostHeader: string | null
): { rpId: string; origins: string[] } {
  const parsedUrl = new URL(requestUrl);
  const host = (hostHeader ?? parsedUrl.host).split(",")[0].trim();
  const rpId = host.split(":")[0].toLowerCase();
  const origins = new Set<string>([
    `${parsedUrl.protocol}//${host}`,
    parsedUrl.origin,
  ]);
  if (originHeader) {
    try {
      const originUrl = new URL(originHeader);
      if (originUrl.hostname.toLowerCase() === rpId) {
        origins.add(originUrl.origin);
      }
    } catch {
      // ignore invalid origin header
    }
  }
  return { rpId, origins: Array.from(origins) };
}
