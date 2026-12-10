import { invoke } from "@tauri-apps/api/core";

/**
 * Opens an external web URL (WhatsApp, mailto, tel, etc.) using native OS commands
 * with fallback to tauri-plugin-opener and browser window.open.
 */
export async function openExternalUrl(url, preferredClient = "default") {
  if (!url) return;
  let trimmed = String(url).trim();

  const clientPreference =
    preferredClient !== "default"
      ? preferredClient
      : (typeof window !== "undefined" && window.__PELSURE_SETTINGS__?.whatsappChannel) || "default";

  // If user prefers in-app WhatsApp Web inside PelSure panel (default)
  const isWhatsAppLink =
    trimmed.includes("wa.me") ||
    trimmed.includes("api.whatsapp.com") ||
    trimmed.includes("web.whatsapp.com") ||
    trimmed.startsWith("whatsapp:");

  if (clientPreference === "in_app" && isWhatsAppLink) {
    try {
      let phone = "";
      let text = "";
      if (trimmed.startsWith("whatsapp:")) {
        const urlObj = new URL(trimmed.replace(/^whatsapp:\/\//i, "https://wa.fake/"));
        phone = (urlObj.searchParams.get("phone") || "").replace(/[^0-9]/g, "");
        text = urlObj.searchParams.get("text") || "";
      } else {
        const parsed = new URL(trimmed);
        phone = parsed.pathname.replace(/^\/send/i, "").replace(/^\//, "").replace(/[^0-9]/g, "");
        text = parsed.searchParams.get("text") || "";
      }

      if (typeof window !== "undefined") {
        const useAppStore = (await import("../store/useAppStore.js")).default;
        useAppStore.getState().setShowAI(true);
        window.dispatchEvent(
          new CustomEvent("pelsure-open-whatsapp-panel", {
            detail: { phone, text },
          })
        );
        return;
      }
    } catch (err) {
      console.warn("[openExternalUrl] In-app WhatsApp dispatch failed:", err);
    }
  }

  // If user prefers native WhatsApp desktop app and URL is a wa.me link
  if (clientPreference === "desktop" && (trimmed.includes("wa.me") || trimmed.includes("api.whatsapp.com"))) {
    try {
      const parsed = new URL(trimmed);
      const phone = parsed.pathname.replace(/^\//, "").replace(/[^0-9]/g, "");
      const text = parsed.searchParams.get("text") || "";
      trimmed = `whatsapp://send?phone=${phone}&text=${encodeURIComponent(text)}`;
    } catch (e) {
      console.warn("[openExternalUrl] Could not convert to whatsapp:// URL:", e);
    }
  }

  // Handle data: URLs (PDF / image previews from stored attachments)
  if (trimmed.startsWith("data:")) {
    try {
      const win = window.open("", "_blank");
      if (win) {
        win.document.write(
          `<!DOCTYPE html><html><head><title>PelSure Document Preview</title><style>body,html{margin:0;padding:0;height:100%;overflow:hidden;background:#0f172a;}</style></head><body><iframe src="${trimmed}" style="width:100%;height:100%;border:none;"></iframe></body></html>`
        );
        win.document.close();
        return;
      }
    } catch (e) {
      console.warn("[openExternalUrl] Failed to open data: URL in window:", e);
    }
  }

  // Security protocol allowlist: Only allow web, whatsapp, mailto, and phone calls
  const isSafe = /^https?:\/\/|^mailto:|^tel:|^whatsapp:\/\/|^https:\/\/wa\.me\//i.test(trimmed);
  if (!isSafe) {
    console.warn("[openExternalUrl] Blocked potentially unsafe protocol:", url);
    return;
  }

  // 1. Primary: tauri-plugin-opener (handles Windows default browser, mailto, WhatsApp, tel)
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(trimmed);
    return;
  } catch (openerErr) {
    console.warn("[openExternalUrl] Opener plugin fallback failed:", openerErr);
  }

  // 2. Secondary fallback: Native Rust OS command
  try {
    await invoke("open_external_url", { url: trimmed });
    return;
  } catch (nativeErr) {
    console.warn("[openExternalUrl] Native open failed, attempting window.open:", nativeErr);
  }

  // 3. Last resort fallback: browser window.open
  try {
    window.open(trimmed, "_blank", "noopener,noreferrer");
  } catch (e) {
    console.warn("[openExternalUrl] window.open fallback failed:", e);
  }
}

export default openExternalUrl;
