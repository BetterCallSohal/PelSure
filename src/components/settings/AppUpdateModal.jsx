import React, { useState, useEffect } from "react";
import {
  ArrowsClockwise,
  DownloadSimple,
  CheckCircle,
  WarningCircle,
  Sparkle,
  X,
  ShieldCheck,
  Cpu,
  Clock,
  ArrowRight
} from "@phosphor-icons/react";
import { checkForAppUpdates, installAppUpdate } from "../../utils/updaterService";
import { showToast } from "../../utils/showToast";

export default function AppUpdateModal({ isOpen, onClose = () => {} }) {
  const [status, setStatus] = useState("idle"); // 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'error'
  const [updateInfo, setUpdateInfo] = useState(null);
  const [progress, setProgress] = useState({ downloaded: 0, total: 0, percent: 0 });
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (isOpen) {
      handleCheck();
    } else {
      setStatus("idle");
      setUpdateInfo(null);
      setProgress({ downloaded: 0, total: 0, percent: 0 });
      setErrorMessage("");
    }
  }, [isOpen]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen && status !== "downloading") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, status, onClose]);

  const handleCheck = async () => {
    setStatus("checking");
    setErrorMessage("");
    try {
      const result = await checkForAppUpdates();
      setUpdateInfo(result);
      if (result.available) {
        setStatus("available");
      } else {
        setStatus("up-to-date");
      }
    } catch (err) {
      console.error(err);
      setStatus("error");
      setErrorMessage(err?.message || "Failed to contact update service.");
    }
  };

  const handleInstall = async () => {
    setStatus("downloading");
    setProgress({ downloaded: 0, total: 0, percent: 0 });
    try {
      await installAppUpdate((p) => {
        setProgress(p);
      });
      showToast("Update installed successfully. Restarting PelSure...", "success");
    } catch (err) {
      console.error(err);
      setStatus("error");
      setErrorMessage(err?.message || "Download or installation was interrupted.");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div 
        className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl p-6 text-foreground relative animate-in fade-in zoom-in-95 duration-200"
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <ShieldCheck size={22} weight="duotone" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">PelSure Update Center</h2>
              <p className="text-xs text-muted-foreground">Local-first secure binary distribution</p>
            </div>
          </div>
          {status !== "downloading" && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Content Body */}
        <div className="py-6 space-y-5">
          {/* Status: Checking */}
          {status === "checking" && (
            <div className="text-center py-6 space-y-3">
              <div className="inline-flex p-3 rounded-2xl bg-primary/10 text-primary animate-spin">
                <ArrowsClockwise size={28} />
              </div>
              <p className="text-sm font-medium text-foreground">Checking for verified updates...</p>
              <p className="text-xs text-muted-foreground font-mono">Querying cryptographically signed manifests</p>
            </div>
          )}

          {/* Status: Up to date */}
          {status === "up-to-date" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <CheckCircle size={24} weight="fill" className="shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-foreground">PelSure is up to date</h4>
                  <p className="text-xs text-muted-foreground mt-1">
                    You are currently running version <span className="font-mono font-medium text-foreground">v{updateInfo?.current_version || updateInfo?.currentVersion || "1.0.2"}</span>. All security definitions and underwriting rules are synchronized.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-border bg-muted/30">
                  <span className="text-muted-foreground block mb-1">Architecture</span>
                  <span className="font-mono font-medium flex items-center gap-1.5 text-foreground">
                    <Cpu size={14} className="text-primary" /> x86_64 / Windows
                  </span>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/30">
                  <span className="text-muted-foreground block mb-1">Signature Status</span>
                  <span className="font-mono font-medium flex items-center gap-1.5 text-emerald-400">
                    <ShieldCheck size={14} /> Minisign Verified
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Status: Available */}
          {status === "available" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-primary/10 border border-primary/20 text-primary">
                <Sparkle size={24} weight="fill" className="shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    New Version v{updateInfo?.latest_version || updateInfo?.latestVersion} Available
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1">
                    An authorized production release is ready for installation.
                  </p>
                </div>
              </div>

              {/* Release Notes */}
              {updateInfo?.release_notes && (
                <div className="p-3 rounded-xl border border-border bg-muted/30 max-h-40 overflow-y-auto text-xs space-y-1">
                  <div className="font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                    <Clock size={14} className="text-muted-foreground" /> Release Notes
                  </div>
                  <div className="text-muted-foreground whitespace-pre-wrap leading-relaxed font-sans">
                    {updateInfo.release_notes}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Status: Downloading */}
          {status === "downloading" && (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-2 text-foreground">
                  <DownloadSimple size={16} className="text-primary animate-bounce" /> Downloading verified update...
                </span>
                <span className="font-mono text-primary font-semibold">{progress.percent || 0}%</span>
              </div>

              {/* Progress bar */}
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-300 rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, progress.percent || 0))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                <span>{progress.downloaded ? `${(progress.downloaded / 1024 / 1024).toFixed(1)} MB` : "0 MB"}</span>
                <span>{progress.total ? `${(progress.total / 1024 / 1024).toFixed(1)} MB` : "Calculating..."}</span>
              </div>
              <p className="text-xs text-center text-muted-foreground italic">
                PelSure will automatically verify cryptographic checksums and restart once completed.
              </p>
            </div>
          )}

          {/* Status: Error */}
          {status === "error" && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive">
              <WarningCircle size={24} weight="fill" className="shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold">Update Service Notice</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  {errorMessage || "Unable to retrieve updates at this time. Please check your internet connection."}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          {status === "up-to-date" && (
            <>
              <button
                type="button"
                onClick={handleCheck}
                className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-foreground hover:bg-muted transition-colors flex items-center gap-2 cursor-pointer"
              >
                <ArrowsClockwise size={14} /> Check Again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors cursor-pointer"
              >
                Done
              </button>
            </>
          )}

          {status === "available" && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Later
              </button>
              <button
                type="button"
                onClick={handleInstall}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <DownloadSimple size={15} weight="bold" /> Install & Restart
              </button>
            </>
          )}

          {status === "error" && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleCheck}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <ArrowsClockwise size={14} /> Retry
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
