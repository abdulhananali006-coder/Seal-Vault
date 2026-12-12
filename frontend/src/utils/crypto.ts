// Real cryptographic hashing for SealVault.
//
// Computes a genuine SHA-256 digest of actual file bytes using the browser's
// Web Crypto API (window.crypto.subtle), matching Python's hashlib.sha256.

/** True when the Web Crypto SubtleCrypto API is available (needs a secure context). */
export function cryptoAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    !!window.crypto &&
    !!window.crypto.subtle &&
    typeof window.crypto.subtle.digest === "function"
  );
}

/** Convert a raw ArrayBuffer digest into a lowercase hex string. */
function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Compute the real SHA-256 hash of a File's bytes.
 * Returns a `0x`-prefixed 64-char lowercase hex string, matching the on-chain
 * hash format used throughout the app.
 */
export async function sha256File(file: File | Blob): Promise<string> {
  if (!cryptoAvailable()) {
    throw new Error("Web Crypto API is unavailable in this context.");
  }
  const bytes = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return `0x${bufferToHex(digest)}`;
}

/** Compute the real SHA-256 hash of a UTF-8 string. */
export async function sha256Text(text: string): Promise<string> {
  if (!cryptoAvailable()) {
    throw new Error("Web Crypto API is unavailable in this context.");
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return `0x${bufferToHex(digest)}`;
}

/** Normalise a hash for comparison: lowercase, with a single leading 0x. */
export function normalizeHash(hash: string): string {
  const clean = hash.trim().toLowerCase().replace(/^0x/, "");
  return `0x${clean}`;
}

/** Case-insensitive, 0x-insensitive hash equality. */
export function hashesEqual(a: string, b: string): boolean {
  return normalizeHash(a) === normalizeHash(b);
}
