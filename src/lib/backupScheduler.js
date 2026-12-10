import { invoke } from "@tauri-apps/api/core";
import useAuthStore from "../store/useAuthStore";
import { showToast } from "../utils/showToast.js";

let backupInterval = null;

const FREQ_MAP = {
  Hourly: 60 * 60 * 1000,
  Daily: 24 * 60 * 60 * 1000,
  Weekly: 7 * 24 * 60 * 60 * 1000,
};

let isBackupRunning = false;

export async function checkAndRunBackup(settingsOrFreq) {
  const authState = useAuthStore.getState();
  if (!authState.isAuthenticated || authState.isLocked) {
    return;
  }
  if (isBackupRunning) {
    console.log("[BackupScheduler] Backup operation already in flight, skipping concurrent call.");
    return;
  }
  isBackupRunning = true;
  const backupFreq = typeof settingsOrFreq === "string" ? settingsOrFreq : (settingsOrFreq?.backupFreq || "Daily");
  const settings = typeof settingsOrFreq === "object" ? settingsOrFreq : null;

  try {
    const backups = await invoke("list_backups");
    let lastBackupTime = 0;
    if (backups && backups.length > 0) {
      lastBackupTime = backups[0].created_at * 1000;
    }

    const freqMs = FREQ_MAP[backupFreq] || FREQ_MAP.Daily;
    const now = Date.now();

    if (now - lastBackupTime >= freqMs) {
      await invoke("backup_database", { destinationPath: null });
      await invoke("cleanup_old_backups", { keepCount: 10 });

      try {
        const { dbInsertAuditLog } = await import("../db/queries");
        void dbInsertAuditLog({
          actionType: "BACKUP_CREATED",
          entityType: "SYSTEM",
          entityId: "database_backup",
          metadata: {
            frequency: backupFreq,
            mirroredToExternal: Boolean(settings?.enableExternalMirror && settings?.externalMirrorPath),
          },
        });
      } catch (logErr) {
        console.warn("[BackupScheduler] Audit log notice:", logErr);
      }

      // Mirror encrypted backup to external / USB drive if configured
      if (settings?.enableExternalMirror && settings?.externalMirrorPath) {
        try {
          const mirrorPath = await invoke("mirror_backup_to_external", {
            externalFolder: settings.externalMirrorPath,
          });
          console.log(`[BackupScheduler] Encrypted backup mirrored to external/USB: ${mirrorPath}`);
        } catch (mErr) {
          console.warn(`[BackupScheduler] External mirror skipped (drive may be disconnected):`, mErr);
          showToast("USB backup mirror skipped — drive may be disconnected.", "warning");
        }
      }
    } else {
      console.log(`[BackupScheduler] Skipping auto-backup. Next backup in ${Math.round((freqMs - (now - lastBackupTime)) / 60000)} minutes`);
    }
  } catch (error) {
    const errStr = error?.message || String(error);
    const isAuthSessionErr =
      errStr.includes("Unauthorized") ||
      errStr.includes("Session expired") ||
      errStr.includes("Active session required") ||
      errStr.includes("locked");

    if (isAuthSessionErr) {
      console.warn("[BackupScheduler] Auto-backup paused: workspace is locked or session expired.");
      return;
    }

    console.error("[BackupScheduler] Failed to check/run backup:", error);
    showToast("Scheduled database backup failed. Please check local disk space.", "error");
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("pelsure:backup_failed", {
          detail: {
            error: errStr,
            timestamp: new Date().toISOString(),
          },
        })
      );
    }
  } finally {
    isBackupRunning = false;
  }
}

export function startBackupScheduler(settings) {
  stopBackupScheduler();

  const { autoBackup, backupFreq } = settings || {};
  
  if (!autoBackup) {
    console.log("[BackupScheduler] Auto-backup is disabled.");
    return;
  }

  console.log(`[BackupScheduler] Started with frequency: ${backupFreq}`);
  
  // Initial check on start
  checkAndRunBackup(settings);

  // Set interval to check periodically (every 30 minutes)
  backupInterval = setInterval(() => {
    checkAndRunBackup(settings);
  }, 30 * 60 * 1000);
}

export function stopBackupScheduler() {
  if (backupInterval) {
    clearInterval(backupInterval);
    backupInterval = null;
    console.log("[BackupScheduler] Stopped");
  }
}

// Auto-start or stop scheduler based on workspace auth lifecycle
useAuthStore.subscribe(async (state, prevState) => {
  const isUnlocked = Boolean(state?.isAuthenticated && !state?.isLocked);
  const wasUnlocked = Boolean(prevState?.isAuthenticated && !prevState?.isLocked);
  if (isUnlocked && !wasUnlocked) {
    try {
      const { dbGetSettings } = await import("../db/queries");
      const settings = await dbGetSettings();
      if (settings) {
        startBackupScheduler(settings);
      }
    } catch (e) {
      console.warn("[BackupScheduler] Auto-start on unlock notice:", e);
    }
  } else if (!isUnlocked && wasUnlocked) {
    stopBackupScheduler();
  }
});
