// src/components/onboarding/VaultRestorePromptModal.jsx — Apple Pro Hardware Vault Choice Modal
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import {
  Vault,
  ArrowRight,
  CheckCircle2,
  X,
  FileText,
  ShieldCheck,
  Palette,
  Coins,
} from "lucide-react";
import { useSettings } from "../../SettingsContext";

const VAULT_PROMPT_STORAGE_KEY = "pelsure_vault_prompt_dismissed_v1";

export function isVaultPromptDismissed() {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(VAULT_PROMPT_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setVaultPromptDismissed(dismissed = true) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(VAULT_PROMPT_STORAGE_KEY, dismissed ? "true" : "false");
  } catch {}
}

export function resetVaultPromptDismissed() {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(VAULT_PROMPT_STORAGE_KEY);
  } catch {}
}

export default function VaultRestorePromptModal({
  isOpen,
  onClose = () => {},
  onProceedToGuide,
}) {
  const { settings, setSettings } = useSettings();
  const [vaultData, setVaultData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => {
    let alive = true;
    async function inspectVault() {
      let hasData = false;
      try {
        const rawVault = await invoke("load_hardware_config_vault");
        if (rawVault && alive) {
          const parsed = typeof rawVault === "string" ? JSON.parse(rawVault) : rawVault;
          if (parsed && (parsed.regionCode || parsed.currency || parsed.documentNumbering || parsed.agencyName)) {
            setVaultData(parsed);
            hasData = true;
          }
        }
      } catch (err) {
        console.warn("[VaultRestorePrompt] Error reading hardware vault:", err);
      } finally {
        if (alive) {
          setIsLoading(false);
          if (!hasData) {
            setVaultPromptDismissed(true);
            if (typeof onProceedToGuide === "function") {
              onProceedToGuide();
            } else if (typeof onClose === "function") {
              onClose();
            }
          }
        }
      }
    }

    if (isOpen) {
      inspectVault();
    }
    return () => {
      alive = false;
    };
  }, [isOpen, onClose, onProceedToGuide]);

  if (!isOpen) return null;
  if (isLoading) return null;
  if (!vaultData) return null;

  const regionCode = String(vaultData?.regionCode || vaultData?.countryCode || "MY").toUpperCase();
  const currencySymbol = vaultData?.currencySymbol || (regionCode === "MY" ? "RM" : "$");
  const currencyCode = vaultData?.currency || (regionCode === "MY" ? "MYR" : "USD");
  const regulator = vaultData?.regulator || (regionCode === "MY" ? "BNM" : "State DOI");
  const theme = vaultData?.theme || "dark";
  const hasCustomNumbering = Boolean(vaultData?.documentNumbering);

  const handleRestore = async () => {
    setIsApplying(true);
    try {
      if (vaultData) {
        // Query actual record counts from database to synchronize numbering counters with reality
        let clientCount = 0;
        let policyCount = 0;
        let claimCount = 0;
        let journalCount = 0;
        try {
          const { dbGetClients, dbGetPolicies, dbGetClaims, dbGetJournalEntries } = await import("../../db/queries");
          const [clients, policies, claims, journals] = await Promise.all([
            dbGetClients().catch(() => []),
            dbGetPolicies().catch(() => []),
            dbGetClaims().catch(() => []),
            dbGetJournalEntries(10, 0).catch(() => []),
          ]);
          clientCount = clients?.length || 0;
          policyCount = policies?.length || 0;
          claimCount = claims?.length || 0;
          journalCount = journals?.length || 0;
        } catch (e) {
          console.warn("[VaultRestorePrompt] Count sync notice:", e);
        }

        const sanitizedNumbering = { ...(vaultData.documentNumbering || {}) };
        for (const [k, series] of Object.entries(sanitizedNumbering)) {
          const count = k === "client" ? clientCount
                      : k === "policy" ? policyCount
                      : k === "claim" ? claimCount
                      : k === "journal" ? journalCount
                      : 0;
          if (count === 0) {
            sanitizedNumbering[k] = {
              ...series,
              startingNumber: 1,
              nextNumber: 1,
            };
          } else {
            sanitizedNumbering[k] = {
              ...series,
              startingNumber: 1,
              nextNumber: Math.max(count + 1, Number(series.startingNumber || 1)),
            };
          }
        }

        const sanitizedVault = {
          ...vaultData,
          documentNumbering: sanitizedNumbering,
        };

        setSettings((prev) => ({
          ...prev,
          ...sanitizedVault,
        }));

        const { dbSaveSettings } = await import("../../db/queries");
        await dbSaveSettings(sanitizedVault).catch(() => {});
        invoke("save_hardware_config_vault", { configJson: JSON.stringify(sanitizedVault) }).catch(() => {});
      }
    } catch (err) {
      console.error("[VaultRestorePrompt] Failed to restore settings:", err);
    } finally {
      setVaultPromptDismissed(true);
      setIsApplying(false);
      onClose();
      if (typeof onProceedToGuide === "function") {
        onProceedToGuide();
      }
    }
  };

  const handleStartFresh = async () => {
    setIsApplying(true);
    try {
      // Query actual counts so any pre-existing record (like Tan an know CLI-0001) is preserved
      let clientCount = 0;
      try {
        const { dbGetClients } = await import("../../db/queries");
        const clients = await dbGetClients().catch(() => []);
        clientCount = clients?.length || 0;
      } catch {}

      setSettings((prev) => {
        const freshDocNumbering = {};
        const baseNumbering = prev.documentNumbering || {};
        for (const [k, series] of Object.entries(baseNumbering)) {
          const count = k === "client" ? clientCount : 0;
          freshDocNumbering[k] = {
            ...series,
            startingNumber: 1,
            nextNumber: count > 0 ? count + 1 : 1,
          };
        }
        const fresh = {
          ...prev,
          documentNumbering: freshDocNumbering,
        };
        import("../../db/queries").then(({ dbSaveSettings }) => {
          dbSaveSettings(fresh).catch(() => {});
        });
        invoke("save_hardware_config_vault", { configJson: JSON.stringify(fresh) }).catch(() => {});
        return fresh;
      });
    } catch (err) {
      console.error("[VaultRestorePrompt] Error applying clean defaults:", err);
    } finally {
      setVaultPromptDismissed(true);
      setIsApplying(false);
      onClose();
      if (typeof onProceedToGuide === "function") {
        onProceedToGuide();
      }
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[300] overflow-y-auto flex items-center justify-center p-4 select-none animate-in fade-in duration-200">
      {/* Deep Frosted Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity duration-300"
        onClick={handleStartFresh}
      />

      {/* Glass Surface Card */}
      <div
        className="relative w-full max-w-xl bg-[#0e131d]/98 border border-white/[0.12] rounded-[24px] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_32px_96px_-16px_rgba(0,0,0,0.95)] p-7 md:p-8 text-foreground z-[200] animate-in fade-in zoom-in-95 duration-200 overflow-hidden ring-1 ring-white/[0.04]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ambient Specular Glow */}
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-72 h-72 bg-[#00c0eb]/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          type="button"
          onClick={handleStartFresh}
          className="absolute top-5 right-5 h-7 w-7 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.10] flex items-center justify-center text-white/50 hover:text-white transition-all cursor-pointer"
          title="Dismiss (Use Defaults)"
        >
          <X size={13} />
        </button>

        {/* Brand & Vault Icon */}
        <div className="text-center flex flex-col items-center mb-5">
          <div className="w-13 h-13 rounded-[18px] bg-[#00c0eb]/10 border border-[#00c0eb]/25 flex items-center justify-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)] mb-3 text-[#00c0eb]">
            <Vault size={26} strokeWidth={2} />
          </div>

          <div className="inline-flex items-center gap-2 mb-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              Hardware Vault Detected
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00c0eb]/15 text-[#00c0eb] border border-[#00c0eb]/30 uppercase tracking-wider">
              Offline Backup
            </span>
          </div>

          <p className="text-xs text-white/60 max-w-md mx-auto leading-relaxed">
            PelSure detected your previously configured agency preferences sealed in your offline hardware vault. Would you like to restore them or start fresh?
          </p>
        </div>

        {/* Vault Configuration Summary Grid */}
        <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.025] p-4 my-5 space-y-3">
          <div className="text-[11px] font-semibold text-white/40 uppercase tracking-wider px-0.5">
            Detected Settings Snapshot
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Region & Currency */}
            <div className="p-3 rounded-[12px] bg-white/[0.03] border border-white/[0.06] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#00c0eb]/10 border border-[#00c0eb]/20 flex items-center justify-center text-[#00c0eb] shrink-0">
                <Coins size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {currencySymbol} ({currencyCode})
                </div>
                <div className="text-[11px] text-white/50">
                  Region: {regionCode}
                </div>
              </div>
            </div>

            {/* Regulator & Compliance */}
            <div className="p-3 rounded-[12px] bg-white/[0.03] border border-white/[0.06] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#00c0eb]/10 border border-[#00c0eb]/20 flex items-center justify-center text-[#00c0eb] shrink-0">
                <ShieldCheck size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {regulator}
                </div>
                <div className="text-[11px] text-white/50 truncate">
                  Statutory Rules
                </div>
              </div>
            </div>

            {/* Document Numbering */}
            <div className="p-3 rounded-[12px] bg-white/[0.03] border border-white/[0.06] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#00c0eb]/10 border border-[#00c0eb]/20 flex items-center justify-center text-[#00c0eb] shrink-0">
                <FileText size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {hasCustomNumbering ? "Custom Sequences" : "Default Sequences"}
                </div>
                <div className="text-[11px] text-white/50 truncate">
                  POL / QUO / CLM / RCT
                </div>
              </div>
            </div>

            {/* Agency Theme */}
            <div className="p-3 rounded-[12px] bg-white/[0.03] border border-white/[0.06] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#00c0eb]/10 border border-[#00c0eb]/20 flex items-center justify-center text-[#00c0eb] shrink-0">
                <Palette size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white capitalize truncate">
                  {theme} Theme
                </div>
                <div className="text-[11px] text-white/50 truncate">
                  Cyan Accent
                </div>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-white/40 leading-relaxed px-0.5 pt-1">
            Note: All transactional data (clients, policies, claims, accounting journals) remains 100% clean and fresh.
          </p>
        </div>

        {/* Dual Actions: Restore vs Start Fresh */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleRestore}
            disabled={isApplying}
            className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-[14px] bg-[#00c0eb] hover:bg-[#00b0d8] text-[#08101a] text-xs font-semibold tracking-tight transition-all shadow-[0_4px_20px_rgba(0,192,235,0.3)] cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 size={16} />
            <span>{isApplying ? "Restoring Configuration..." : "Restore Vault Settings & Continue"}</span>
          </button>

          <button
            type="button"
            onClick={handleStartFresh}
            disabled={isApplying}
            className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-[14px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.10] text-white/70 hover:text-white text-xs font-medium transition-all cursor-pointer"
          >
            <span>Start Fresh with Clean Defaults</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
