// src/db/init.js
import { join } from "path";
import { existsSync } from "fs";
import { initDbStore } from "./useAppStore.db";

let appDbInitPromise = null;

/**
 * Resolve DB path for dev vs production Tauri environment
 * @param {boolean} isDev - Whether running in development mode
 * @returns {Promise<string>} Absolute path to database file
 */
export async function resolveDbPath(isDev = false) {
	// Development: use local file
	if (isDev) {
		return join(process.cwd(), "pelsure.dev.db");
	}

	// Production: use Tauri app data directory
	try {
		const { appDataDir } = await import("@tauri-apps/api/path");
		const appDir = await appDataDir();
		return join(appDir, "pelsure.db");
	} catch (error) {
		// Fallback if not in Tauri context or import fails
		console.warn("Tauri path API not available, using APPDATA fallback");
		const appDataPath =
			process.env.APPDATA || process.env.HOME || "./data";
		return join(appDataPath, "PelSure", "pelsure.db");
	}
}

/**
 * Get current environment mode
 * @returns {boolean} True if development mode
 */
export function isDevelopment() {
	// Check multiple indicators
	return (
		import.meta.env?.DEV ||
		process.env.NODE_ENV === "development" ||
		process.env.VITE_DEV === "true"
	);
}

/**
 * Initialize app DB bridge exactly once.
 * @returns {Promise<boolean>}
 */
export async function initAppDb() {
	if (!appDbInitPromise) {
		appDbInitPromise = initDbStore();
	}
	return appDbInitPromise;
}
