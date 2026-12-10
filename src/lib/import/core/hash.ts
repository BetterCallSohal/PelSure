/**
 * Computes a stable SHA-256 hash of a raw source string (e.g. a raw CSV row before parsing).
 * This guarantees idempotency across re-runs.
 * 
 * Uses Web Crypto API for browser/Tauri compatibility with a zero-allocation hex lookup table.
 */
const byteToHex: string[] = [];
for (let n = 0; n <= 0xff; ++n) {
  byteToHex.push(n.toString(16).padStart(2, "0"));
}

export async function computeSourceRowHash(rawString: string): Promise<string> {
  if (!rawString) return "";
  const msgUint8 = new TextEncoder().encode(rawString);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const bytes = new Uint8Array(hashBuffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += byteToHex[bytes[i]];
  }
  return hex;
}
