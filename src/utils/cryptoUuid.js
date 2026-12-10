/**
 * Resilient UUID generator for Webview / Tauri / Browser environments.
 * Uses crypto.randomUUID() if available, with crypto.getRandomValues() fallback,
 * and a robust math-based fallback if Web Crypto is unavailable.
 */
export function generateSecureUuid() {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") {
      try {
        return crypto.randomUUID();
      } catch {
        // Fall through to getRandomValues fallback
      }
    }
    if (typeof crypto.getRandomValues === "function") {
      try {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        // Set version 4 and variant bits
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      } catch {
        // Fall through to math fallback
      }
    }
  }

  // Fallback if crypto is completely unavailable
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Generate a unique custom field key from its human-readable label.
 * e.g. "Workshop Panel" -> "cf_workshop_panel"
 * Handles collision by appending a suffix if needed.
 */
export function generateFieldKey(label, existingDefinitions = []) {
  const base = (label || "field")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  let key = `cf_${base || "custom"}`;
  let count = 1;

  const existingKeys = new Set(
    (existingDefinitions || []).map((def) => (typeof def === "string" ? def : def?.key || ""))
  );

  while (existingKeys.has(key)) {
    count++;
    key = `cf_${base}_${count}`;
  }

  return key;
}
