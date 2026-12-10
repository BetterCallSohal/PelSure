/**
 * updaterService.js
 * 
 * Production Desktop Auto-Updater Service for PelSure.
 * Connects to Tauri v2's native updater plugin with cryptographic
 * minisign signature verification and background progress streaming.
 */

import { showToast } from "./showToast";

const isTauriEnv = () => typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);

/**
 * Checks if a newer verified version of PelSure is available.
 * @returns {Promise<{available: boolean, currentVersion: string, latestVersion?: string, releaseDate?: string, releaseNotes?: string}>}
 */
export async function checkForAppUpdates() {
  if (!isTauriEnv()) {
    return {
      available: false,
      currentVersion: "1.0.2 (Web Mode)",
      latestVersion: null,
      releaseDate: null,
      releaseNotes: "Auto-updater is active on PelSure Desktop (Windows/macOS/Linux)."
    };
  }

  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const result = await invoke("check_for_updates");
    return result;
  } catch (err) {
    console.error("[Updater] Check error:", err);
    return {
      available: false,
      currentVersion: "1.0.2",
      latestVersion: null,
      releaseDate: null,
      releaseNotes: null,
      error: String(err?.message || err)
    };
  }
}

/**
 * Downloads and installs the pending verified update, then restarts PelSure.
 * @param {Function} onProgress - Callback receiving { downloaded: number, total: number, percent: number }
 * @returns {Promise<void>}
 */
export async function installAppUpdate(onProgress) {
  if (!isTauriEnv()) {
    showToast("Updates are managed automatically via web browser.", "info");
    return;
  }

  let unlistenProgress = null;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const { listen } = await import("@tauri-apps/api/event");

    if (typeof onProgress === "function") {
      unlistenProgress = await listen("pelsure:update_download_progress", (event) => {
        onProgress(event.payload || {});
      });
    }

    await invoke("install_update_and_restart");
  } catch (err) {
    console.error("[Updater] Installation error:", err);
    throw err;
  } finally {
    if (unlistenProgress) {
      unlistenProgress();
    }
  }
}
