export const DEFAULT_PBKDF2_ITERATIONS = 310_000;
const AES_GCM_IV_BYTES = 12;
const PBKDF2_SALT_BYTES = 16;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) {
    throw new Error(
      "Web Crypto API (crypto.subtle) is unavailable in this environment."
    );
  }
  return globalThis.crypto.subtle;
}

function getRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  if (typeof globalThis.crypto === "undefined") {
    throw new Error("Secure random generator is unavailable.");
  }
  const buf = new ArrayBuffer(length);
  const bytes = new Uint8Array(buf);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function buildRecordAad(keyVersion: number): string {
  return `copra:v${keyVersion}`;
}

export function generateRecoveryKey(): {
  recoveryKey: string;
  hint: string;
} {
  const raw = getRandomBytes(15);
  try {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let chars = "";
    for (let i = 0; i < 24; i += 1) {
      const byteVal = raw[i % raw.length] ^ (i * 17);
      chars += alphabet[byteVal % alphabet.length];
    }
    const grouped = chars.match(/.{1,4}/g)?.join("-") ?? chars;
    return {
      recoveryKey: grouped,
      hint: `${grouped.slice(0, 4)}-****-${grouped.slice(-4)}`,
    };
  } finally {
    raw.fill(0);
  }
}

export async function generateDataEncryptionKey(
  extractable = true
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  return subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    extractable,
    ["encrypt", "decrypt"]
  );
}

async function deriveKeyEncryptionKey(
  secret: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = DEFAULT_PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const normalizedSecret = secret.trim();
  if (!normalizedSecret) {
    throw new Error("Passphrase or recovery key cannot be empty.");
  }

  const secretBytes = encoder.encode(normalizedSecret);
  try {
    const baseKey = await subtle.importKey(
      "raw",
      secretBytes,
      "PBKDF2",
      false,
      ["deriveKey"]
    );

    return await subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations,
        hash: "SHA-256",
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  } finally {
    secretBytes.fill(0);
  }
}

export interface WrappedKeyMaterial {
  wrappedKeyB64: string;
  ivB64: string;
  saltB64: string;
  iterations: number;
}

export async function wrapDataKeyWithSecret(
  dek: CryptoKey,
  secret: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS
): Promise<WrappedKeyMaterial> {
  const subtle = getSubtleCrypto();
  const salt = getRandomBytes(PBKDF2_SALT_BYTES);
  const iv = getRandomBytes(AES_GCM_IV_BYTES);
  const kek = await deriveKeyEncryptionKey(secret, salt, iterations);

  const rawDekBuffer = await subtle.exportKey("raw", dek);
  const rawDekBytes = new Uint8Array(rawDekBuffer);

  try {
    const wrappedBuffer = await subtle.encrypt(
      { name: "AES-GCM", iv },
      kek,
      rawDekBytes
    );
    return {
      wrappedKeyB64: bytesToBase64(new Uint8Array(wrappedBuffer)),
      ivB64: bytesToBase64(iv),
      saltB64: bytesToBase64(salt),
      iterations,
    };
  } finally {
    rawDekBytes.fill(0);
  }
}

export async function unwrapDataKeyWithSecret(
  material: WrappedKeyMaterial,
  secret: string,
  extractable = false
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(material.saltB64);
  const iv = base64ToBytes(material.ivB64);
  const wrappedBytes = base64ToBytes(material.wrappedKeyB64);
  const kek = await deriveKeyEncryptionKey(secret, salt, material.iterations);

  const rawDekBuffer = await subtle.decrypt(
    { name: "AES-GCM", iv },
    kek,
    wrappedBytes
  );
  const rawDekBytes = new Uint8Array(rawDekBuffer);

  try {
    return await subtle.importKey(
      "raw",
      rawDekBytes,
      { name: "AES-GCM", length: 256 },
      extractable,
      ["encrypt", "decrypt"]
    );
  } finally {
    rawDekBytes.fill(0);
  }
}

export interface EncryptedPayloadResult {
  ciphertextB64: string;
  ivB64: string;
  alg: "AES-GCM-256";
}

export async function encryptJsonPayload(
  dek: CryptoKey,
  payload: unknown,
  aad?: string
): Promise<EncryptedPayloadResult> {
  const subtle = getSubtleCrypto();
  const iv = getRandomBytes(AES_GCM_IV_BYTES);
  const plaintextBytes = encoder.encode(JSON.stringify(payload));

  try {
    const cipherBuffer = await subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        ...(aad ? { additionalData: encoder.encode(aad) } : {}),
      },
      dek,
      plaintextBytes
    );

    return {
      ciphertextB64: bytesToBase64(new Uint8Array(cipherBuffer)),
      ivB64: bytesToBase64(iv),
      alg: "AES-GCM-256",
    };
  } finally {
    plaintextBytes.fill(0);
  }
}

export async function decryptJsonPayload<T>(
  dek: CryptoKey,
  ciphertextB64: string,
  ivB64: string,
  aad?: string
): Promise<T> {
  const subtle = getSubtleCrypto();
  const iv = base64ToBytes(ivB64);
  const cipherBytes = base64ToBytes(ciphertextB64);

  const plainBuffer = await subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
      ...(aad ? { additionalData: encoder.encode(aad) } : {}),
    },
    dek,
    cipherBytes
  );
  const plainBytes = new Uint8Array(plainBuffer);

  try {
    return JSON.parse(decoder.decode(plainBytes)) as T;
  } finally {
    plainBytes.fill(0);
  }
}
