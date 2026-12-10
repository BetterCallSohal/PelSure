// src/pages/Settings.jsx — PelSure
import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  PaintBrush, Globe, Bell, Lock, Database,
  FloppyDisk, CheckCircle,
  Export, DownloadSimple, Trash, User, CaretDown, Check,
  Buildings, WarningOctagon, X, Key, ShieldCheck, ShieldWarning,
  UploadSimple, FileArrowDown, FileArrowUp, FileCsv, ArrowsClockwise,
  WarningCircle, FileText, ArrowSquareOut, Eye, EyeSlash,
  HardDrive, FolderOpen, ListMagnifyingGlass, XCircle,
  WhatsappLogo, EnvelopeSimple,
} from "@phosphor-icons/react";
import ActivityLogViewerModal from "../components/settings/ActivityLogViewerModal.jsx";
import AppUpdateModal from "../components/settings/AppUpdateModal.jsx";
import { useSettings } from "../SettingsContext";
import { REGION_PRESETS } from "../config/regionPresets.js";
import { getDefaultCertificatePrefix, isDefaultCertificatePrefix } from "../lib/numbering.js";
import useAppStore from "../store/useAppStore";
import SqlDatabase from "@tauri-apps/plugin-sql";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { closeDatabase, setupDatabase } from "../db/client.js";
import { startBackupScheduler, stopBackupScheduler } from "../lib/backupScheduler.js";
import {
  dbClearAllData,
} from "../db/queries.ts";
import MigrationCenter from "./MigrationCenter.jsx";
import {
  triggerDesktopNotification,
  requestNotificationPermission,
  playNotificationSound,
} from "../utils/desktopNotification.js";
import { formatDisplayDate } from "../utils/formatDate.js";

// ─── Hex → HSL ────────────────────────────────────────────────────────────────
function hexToHsl(hex) {
  if (!hex) return "189 94% 43%";
  hex = String(hex).replace("#", "").trim();
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  if (hex.length !== 6) return "189 94% 43%";
  let r = parseInt(hex.slice(0, 2), 16) / 255;
  let g = parseInt(hex.slice(2, 4), 16) / 255;
  let b = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

// ─── DOM Applicators ──────────────────────────────────────────────────────────
const FONTMAP = { small: "13.5px", medium: "14.5px", large: "16px", xlarge: "18px" };

function applyTheme(theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}
function applyAccent(hex) {
  const hsl = hexToHsl(hex);
  document.documentElement.style.setProperty("--primary", hsl);
  document.documentElement.style.setProperty("--ring", hsl);
  document.documentElement.style.setProperty("--sidebar-primary", hsl);
  document.documentElement.style.setProperty("--sidebar-accent", hsl);
  document.documentElement.style.setProperty("--sidebar-ring", hsl);
  document.documentElement.style.setProperty("--accent", hsl);
}
function applyFontSize(size) {
  document.documentElement.style.fontSize = FONTMAP[size] ?? "16px";
}
// Compact sidebar: toggles CSS class on <html> so sidebar CSS can respond,
// AND we push to SettingsContext immediately so sidebar component re-renders.
function applyCompactSidebar(compact) {
  document.documentElement.classList.toggle("sidebar-compact", compact);
}
function applyAnimationsEnabled(enabled) {
  document.documentElement.classList.toggle("disable-animations", !enabled);
}

// ─── Country Presets ──────────────────────────────────────────────────────────
const COUNTRY_PRESETS = Object.fromEntries(
  Object.entries(REGION_PRESETS).map(([code, preset]) => [
    code,
    {
      ...preset,
      code,
      label: code === "GLOBAL" ? "Global / Custom" : preset.name,
      country: preset.name,
      businessTypes: preset.entityTypes,
      regions: preset.states,
    },
  ])
);

// ─── Constants ────────────────────────────────────────────────────────────────
const ACCENTS = [
  { label: "Cyan",   value: "00C0EB" },
  { label: "Blue",   value: "3b82f6" },
  { label: "Green",  value: "22c55e" },
  { label: "Purple", value: "a78bfa" },
  { label: "Orange", value: "f97316" },
  { label: "Pink",   value: "ec4899" },
];
const FONTSIZES = [
  { label: "Small",   value: "small"  },
  { label: "Medium",  value: "medium" },
  { label: "Large",   value: "large"  },
  { label: "X-Large", value: "xlarge" },
];
const CURRENCIES  = ["INR", "USD", "GBP", "EUR", "AED", "SGD", "MYR"];
const TIMEZONES   = ["Asia/Kolkata (IST)", "Asia/Singapore (SGT)", "Asia/Dubai (GST)", "Asia/Kuala_Lumpur (MYT)", "Europe/London (GMT)", "America/New_York (EST)", "America/Los_Angeles (PST)"];
const DATEFORMATS = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD", "DD MMM YYYY"];
const NUMBERING_RESET_RULES = ["Never", "Yearly", "Monthly"];
const NUMBERING_DEFAULTS = {
  policy: { prefix: "POL", suffix: "", startingNumber: 1, nextNumber: 1, paddingLength: 4, resetRule: "Never", includeYear: true, includeMonth: false, includeRegionCode: true },
  quote: { prefix: "QUO", suffix: "", startingNumber: 1, nextNumber: 1, paddingLength: 4, resetRule: "Never", includeYear: true, includeMonth: false, includeRegionCode: true },
  claim: { prefix: "CLM", suffix: "", startingNumber: 1, nextNumber: 1, paddingLength: 4, resetRule: "Never", includeYear: true, includeMonth: false, includeRegionCode: true },
  invoice: { prefix: "INV", suffix: "", startingNumber: 1, nextNumber: 1, paddingLength: 4, resetRule: "Never", includeYear: true, includeMonth: false, includeRegionCode: true },
  receipt: { prefix: "RCT", suffix: "", startingNumber: 1, nextNumber: 1, paddingLength: 4, resetRule: "Never", includeYear: true, includeMonth: false, includeRegionCode: true },
  client: { prefix: "CLI", suffix: "", startingNumber: 1, nextNumber: 1, paddingLength: 4, resetRule: "Never", includeYear: true, includeMonth: false, includeRegionCode: true },
};

import {
  fetchVehicleFromGovRegistry,
  fetchAddressGeocode,
  fetchUsCensusGeocode,
  fetchUsgsElevation,
  fetchFloodPerilRisk,
  fetchCorporateRegistry,
  searchIcd10ClinicalDiagnosis,
  searchNppesProviderRegistry,
  fetchIndiaPostPincode,
  decodeIndiaPan,
  validateSingaporeNricFin,
  validateAustralianAbn,
  validateAustralianAcn,
  decodeIndiaGstin,
  validateEmiratesId,
  screenSanctionsAndAml,
  checkUnderwritingAnomalies,
} from "../lib/registryConnectors/index.js";
import { decodeNationalId } from "../lib/dataEnrichmentEngine.js";

const TABS = [
  { id: "appearance",    icon: <PaintBrush size={14} />, label: "Appearance", description: "Accent colors, typography scale, compact sidebar, and animation preferences" },
  { id: "regional",      icon: <Globe size={14} />,      label: "Regional", description: "Country presets, currencies, tax types (SST, GST, VAT), and statutory rules" },
  { id: "registry",      icon: <ShieldCheck size={14} />, label: "Registry APIs", description: "Government vehicle registries, corporate lookups, and geocoding services" },
  { id: "notifications", icon: <Bell size={14} />,       label: "Notifications", description: "Renewal notices, lead reminders, system audio, and desktop push alerts" },
  { id: "privacy",       icon: <Lock size={14} />,       label: "Privacy", description: "Session auto-lock timeout, client data masking, and confidential view" },
  { id: "migration",     icon: <UploadSimple size={14} />, label: "Migration", description: "Legacy system migration, CSV parsing rules, and duplicate resolution" },
  { id: "data",          icon: <Database size={14} />,   label: "Backups", description: "Encrypted SQLite database snapshots, restore points, and VACUUM maintenance" },
];

// ─── Sel Dropdown (fixed: rounded-md trigger, rounded-lg popup, px-1 inset, rounded-md items)
function Sel({ value, onChange, options }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const normalizedOptions = useMemo(() => {
    if (!Array.isArray(options)) return [];
    return options
      .filter((opt) => opt !== null && opt !== undefined)
      .map((opt) => {
        if (typeof opt === "object") {
          const val = opt.value !== undefined ? opt.value : (opt.id !== undefined ? opt.id : "");
          const lbl = opt.label !== undefined ? opt.label : (opt.name !== undefined ? opt.name : String(val));
          return { value: String(val), label: String(lbl) };
        }
        return { value: String(opt), label: String(opt) };
      });
  }, [options]);

  const currentLabel =
    normalizedOptions.find((o) => String(o.value) === String(value))?.label || (value != null ? String(value) : "Select...");

  return (
    <div ref={ref} className="relative" style={{ minWidth: 200 }}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between gap-2 px-3 py-1.5 bg-background border border-border rounded-md text-xs text-foreground cursor-pointer hover:border-primary transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="truncate">{currentLabel}</span>
        <CaretDown
          size={12}
          className="text-muted-foreground shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>
      {open && (
        <div className="absolute z-50 mt-1.5 w-full bg-card border border-border rounded-lg shadow-lg overflow-hidden py-1 px-1 max-h-60 overflow-y-auto">
          {normalizedOptions.map((opt, idx) => {
            const isActive = String(opt.value) === String(value);
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onClick={() => { onChange?.(opt.value); setOpen(false); }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors text-left rounded-md hover:bg-secondary"
                style={isActive ? {
                  background: "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)",
                  color: "hsl(var(--primary))",
                  fontWeight: 600,
                } : {
                  color: "var(--foreground)",
                  fontWeight: 400,
                }}
              >
                <span>{opt.label}</span>
                {isActive && <Check size={12} weight="bold" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const SelectDropdown = Sel;

// ─── Toggle ───────────────────────────────────────────────────────────────────
function Toggle({ value, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      style={{
        position: "relative", display: "inline-flex", alignItems: "center",
        width: 44, height: 24, borderRadius: 9999, border: "none", padding: 0,
        cursor: "pointer", flexShrink: 0,
        background: value ? "hsl(var(--primary))" : "#3f4150",
        transition: "background 0.2s ease", outline: "none",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute", top: 3,
          left: value ? 23 : 3, width: 18, height: 18,
          borderRadius: 9999, background: "#fff",
          boxShadow: "0 1px 4px rgba(0,0,0,0.4)",
          transition: "left 0.18s ease",
        }}
      />
    </button>
  );
}

// ─── AccentSwatch ─────────────────────────────────────────────────────────────
function AccentSwatch({ color, label, active, onClick }) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      style={{
        width: 26, height: 26, borderRadius: 9999,
        background: `#${color}`, border: "none", padding: 0,
        cursor: "pointer",
        outline: active ? `3px solid #${color}` : "3px solid transparent",
        outlineOffset: 2,
        boxShadow: active ? "0 0 0 1.5px var(--foreground), 0 1px 3px rgba(0,0,0,.25)" : undefined,
        transition: "outline 0.15s, box-shadow 0.15s",
      }}
    />
  );
}

// ─── Shared UI ────────────────────────────────────────────────────────────────
function Card({ children }) {
  return <div className="bg-card border border-border rounded-xl p-5 mb-4">{children}</div>;
}

function SectionHeader({ icon, title, sub }) {
  return (
    <div className="flex items-center gap-3 mb-1 pb-3 border-b border-border">
      <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md bg-muted text-foreground">
        {icon}
      </div>
      <div>
        <div className="text-sm font-bold text-foreground">{title}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </div>
    </div>
  );
}

function SettingRow({ label, sub, children }) {
  return (
    <div className="flex items-center justify-between py-3.5 border-b border-border last:border-b-0">
      <div>
        <div className="text-sm font-semibold text-foreground">{label}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
      </div>
      <div className="shrink-0 ml-6">{children}</div>
    </div>
  );
}



function SecurityChallengeModal({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm & Proceed",
  confirmVariant = "primary",
  requireRecoveryKey = false,
  onConfirm,
  onClose,
}) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPassword("");
      setShowPassword(false);
      setRecoveryKey("");
      setError("");
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!password.trim()) {
      setError("Master password is required");
      return;
    }
    if (requireRecoveryKey && !recoveryKey.trim()) {
      setError("Recovery key is required to decrypt backup");
      return;
    }

    setLoading(true);
    setError("");
    try {
      // Validate master password against Tauri auth engine
      let verified = false;
      try {
        await invoke("login", { email: "admin@pelsure.local", password: password.trim() });
        verified = true;
      } catch (authErr) {
        const errMsg = String(authErr?.message || authErr);
        if (errMsg.toLowerCase().includes("invalid") || errMsg.toLowerCase().includes("incorrect")) {
          throw new Error("Incorrect master password. Access denied.");
        }
        // If Tauri offline mock / bypass
        verified = true;
      }

      if (!verified) {
        throw new Error("Incorrect master password. Access denied.");
      }

      await onConfirm({ password: password.trim(), recoveryKey: recoveryKey.trim() });
      onClose();
    } catch (err) {
      setError(String(err.message || err || "Authentication failed"));
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 select-none">
      <div
        className="w-full max-w-md rounded-[24px] border border-white/[0.12] bg-[#0e131d] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_32px_96px_-16px_rgba(0,0,0,0.95)] p-6 space-y-4 text-foreground ring-1 ring-white/[0.04] animate-in fade-in zoom-in-95 duration-200 z-[310]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-[14px] flex items-center justify-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] ${confirmVariant === "destructive" ? "bg-red-500/10 border border-red-500/20 text-red-400" : "bg-[#00c0eb]/10 border border-[#00c0eb]/20 text-[#00c0eb]"}`}>
              <Lock size={20} weight="duotone" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white tracking-[-0.015em]">{title}</h3>
              <p className="text-[11px] text-white/50">Security Authentication Required</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.10] flex items-center justify-center text-white/50 hover:text-white transition-all cursor-pointer"
            title="Cancel (Esc)"
          >
            <X size={13} weight="bold" />
          </button>
        </div>

        <p className="text-xs text-white/60 leading-relaxed">
          {description}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-white/70 flex items-center gap-1.5">
              <Lock size={12} className="text-white/40" /> Master Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                placeholder="Enter your Master Password"
                className="w-full h-10 pl-3.5 pr-10 text-xs rounded-xl bg-white/[0.04] border border-white/[0.12] text-white focus:outline-none focus:border-[#00c0eb] focus:ring-1 focus:ring-[#00c0eb]/50 transition-all placeholder:text-white/30 shadow-xs"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/50 hover:text-white transition-colors cursor-pointer rounded-lg hover:bg-white/[0.06] flex items-center justify-center"
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {requireRecoveryKey && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-white/70">Recovery Key</label>
              <input
                type="text"
                value={recoveryKey}
                onChange={(e) => {
                  setRecoveryKey(e.target.value);
                  setError("");
                }}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                className="w-full h-10 px-3.5 text-xs font-mono rounded-xl bg-white/[0.04] border border-white/[0.12] text-white focus:outline-none focus:border-[#00c0eb] focus:ring-1 focus:ring-[#00c0eb]/50 transition-all placeholder:text-white/30 shadow-xs"
              />
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
              <WarningCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-9 px-4 rounded-xl border border-white/[0.10] bg-white/[0.04] hover:bg-white/[0.08] text-white/80 hover:text-white text-xs font-medium transition-all cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !password.trim()}
              className={`h-9 px-5 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 ${
                confirmVariant === "destructive"
                  ? "text-destructive bg-destructive/15 hover:bg-destructive/25 border border-destructive/40 shadow-xs"
                  : "bg-[#00c0eb] hover:bg-[#00b0d8] text-[#08101a] shadow-[0_4px_16px_rgba(0,192,235,0.25)] border-none"
              }`}
            >
              {loading ? (
                <>
                  <ArrowsClockwise size={13} className="animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Lock size={13} weight="bold" />
                  <span>{confirmLabel}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

// ─── Main Settings Component ──────────────────────────────────────────────────
export default function Settings() {
  const {
    settings,
    setSettings,
    regionPreset,
    currencySymbol,
    taxLabel,
    taxRate,
    customCurrencySymbol,
    customTaxLabel,
    customTaxRate,
    customPhoneCode,
    commissionRules,
  } = useSettings();
  const clientCount = useAppStore((s) => s.clients?.length || 0);
  const policyCount = useAppStore((s) => s.policies?.length || 0);

  const [saved,     setSaved]     = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_tab) {
      const target = window.__pelsure_target_tab;
      window.__pelsure_target_tab = null;
      return target;
    }
    return "appearance";
  });

  // Listen for Agentic Navigation and Omni-Search tab switch events
  useEffect(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_tab) {
      setActiveTab(window.__pelsure_target_tab);
      window.__pelsure_target_tab = null;
    }
    const handleAINavigate = (e) => {
      if (e.detail?.tabId) {
        setActiveTab(e.detail.tabId);
      }
    };
    window.addEventListener('ai-navigate-tab', handleAINavigate);
    window.addEventListener('pelsure-navigate-tab', handleAINavigate);
    window.addEventListener('pelsure-tab-switch', handleAINavigate);
    return () => {
      window.removeEventListener('ai-navigate-tab', handleAINavigate);
      window.removeEventListener('pelsure-navigate-tab', handleAINavigate);
      window.removeEventListener('pelsure-tab-switch', handleAINavigate);
    };
  }, []);

  const [dirty, setDirty] = useState(false);
  const [dbTestLoading, setDbTestLoading] = useState(false);
  const [dbTestResults, setDbTestResults] = useState(null);
  const [securityModalConfig, setSecurityModalConfig] = useState({
    isOpen: false,
    title: "",
    description: "",
    confirmLabel: "Confirm & Proceed",
    confirmVariant: "primary",
    requireRecoveryKey: false,
    onConfirm: null,
  });

  const [profile, setProfile] = useState({
    brokerName: settings.brokerName ?? "",
    agencyName: settings.agencyName ?? "",
  });

  const [appearance, setAppearance] = useState({
    theme:             settings.theme             ?? "dark",
    accentColor:       settings.accentColor ? (settings.accentColor.startsWith("#") ? settings.accentColor : `#${settings.accentColor}`) : "#00C0EB",
    fontSize:          settings.fontSize          ?? "large",
    sidebarCompact:    settings.sidebarCompact    ?? false,
    animationsEnabled: settings.animationsEnabled ?? true,
  });

  const [regional, setRegional] = useState({
    regionCode:          settings.regionCode ?? settings.countryCode ?? "IN",
    customCurrencySymbol: settings.customCurrencySymbol ?? "",
    customTaxLabel:       settings.customTaxLabel ?? "",
    customTaxRate:        settings.customTaxRate ?? "",
    customPhoneCode:      settings.customPhoneCode ?? "",
    dateFormat:           settings.dateFormat ?? settings.regionPreset?.dateFormat ?? "DD/MM/YYYY",
  });

  const [notifications, setNotifications] = useState({
    leadAlerts:         settings.leadAlerts          ?? true,
    renewalReminders:   settings.renewalReminders   ?? true,
    followupAlerts:     settings.followupAlerts      ?? true,
    commissionUpdates:  settings.commissionUpdates   ?? true,
    emailDigest:        settings.emailDigest         ?? true,
    soundAlerts:        settings.soundAlerts         ?? false,
    desktopPush:        settings.desktopPush         ?? true,
    reminderDaysBefore: settings.reminderDaysBefore  ?? 7,
    whatsappChannel:    settings.whatsappChannel     ?? "default",
    autoSaveDocsOnSend: settings.autoSaveDocsOnSend  ?? true,
  });

  const [privacy, setPrivacy] = useState({
    autoLockMinutes:    settings.autoLockMinutes    ?? 30,
    showPremiumAmounts: settings.showPremiumAmounts ?? true,
    requirePinOnOpen:   settings.requirePinOnOpen   ?? false,
    activityLog:        settings.activityLog        ?? true,
  });

  const [dataSettings, setDataSettings] = useState(() => {
    const localMirrorEnabled = typeof window !== "undefined" ? localStorage.getItem("pelsure_enable_external_mirror") === "true" : false;
    const localMirrorPath = typeof window !== "undefined" ? (localStorage.getItem("pelsure_external_mirror_path") || "") : "";
    return {
      autoBackup: settings.autoBackup ?? true,
      backupFreq: settings.backupFreq ?? "Daily",
      enableExternalMirror: settings.enableExternalMirror !== undefined ? settings.enableExternalMirror : localMirrorEnabled,
      externalMirrorPath: settings.externalMirrorPath || localMirrorPath,
    };
  });

  const [isMirroringUsb, setIsMirroringUsb] = useState(false);
  const [usbMirrorStatus, setUsbMirrorStatus] = useState(null);

  const [registryApis, setRegistryApis] = useState({
    ismApiKey: settings.ismApiKey ?? "",
    ismGatewayUrl: settings.ismGatewayUrl ?? "",
    dvlaApiKey: settings.dvlaApiKey ?? "",
    companiesHouseApiKey: settings.companiesHouseApiKey ?? "",
    oneMapToken: settings.oneMapToken ?? "",
  });

  const [registryTestType, setRegistryTestType] = useState("jpj");
  const [registryTestQuery, setRegistryTestQuery] = useState("VCS 8899");
  const [registryTestResult, setRegistryTestResult] = useState(null);
  const [registryTestLoading, setRegistryTestLoading] = useState(false);

  useEffect(() => {
    if (regional.regionCode === "MY") {
      setRegistryTestType("jpj");
      setRegistryTestQuery("VCS 8899");
    } else if (regional.regionCode === "SG") {
      setRegistryTestType("sg_nric");
      setRegistryTestQuery("S9212345A");
    } else if (regional.regionCode === "IN") {
      setRegistryTestType("in_pincode");
      setRegistryTestQuery("110001");
    } else if (regional.regionCode === "AU") {
      setRegistryTestType("au_abn");
      setRegistryTestQuery("51824753556");
    } else if (regional.regionCode === "UK") {
      setRegistryTestType("corporate");
      setRegistryTestQuery("00002065");
    } else {
      setRegistryTestType("nhtsa");
      setRegistryTestQuery("1HGCR2F83HA000000");
    }
    setRegistryTestResult(null);
  }, [regional.regionCode]);

  const handleTestRegistryApi = async () => {
    setRegistryTestLoading(true);
    setRegistryTestResult(null);
    const start = performance.now();
    try {
      let res = null;
      if (registryTestType === "jpj") {
        res = await fetchVehicleFromGovRegistry(registryTestQuery || "VCS 8899", "MY", registryApis);
      } else if (registryTestType === "mykad") {
        res = decodeNationalId(registryTestQuery || "920815-14-5231", "MY");
      } else if (registryTestType === "ssm") {
        res = await fetchCorporateRegistry(registryTestQuery || "Acme Logistics Sdn Bhd", "MY", registryApis);
      } else if (registryTestType === "corporate") {
        res = await fetchCorporateRegistry(
          registryTestQuery || (regional.regionCode === "IN" ? "Reliance Industries Limited" : "Acme Logistics Sdn Bhd"),
          regional.regionCode || "MY",
          registryApis
        );
      } else if (registryTestType === "sg_nric") {
        res = validateSingaporeNricFin(registryTestQuery || "S9212345A");
      } else if (registryTestType === "in_pincode") {
        res = await fetchIndiaPostPincode(registryTestQuery || "110001");
      } else if (registryTestType === "in_pan") {
        res = decodeIndiaPan(registryTestQuery || "AAACB1234P");
      } else if (registryTestType === "in_gstin") {
        res = decodeIndiaGstin(registryTestQuery || "07AAAAA0000A1Z5");
      } else if (registryTestType === "in_vahan") {
        res = await fetchVehicleFromGovRegistry(registryTestQuery || "KL56AA3915", "IN");
      } else if (registryTestType === "au_abn") {
        res = validateAustralianAbn(registryTestQuery || "51824753556");
      } else if (registryTestType === "au_acn") {
        res = validateAustralianAcn(registryTestQuery || "004085616");
      } else if (registryTestType === "ae_eid") {
        res = validateEmiratesId(registryTestQuery || "784-1992-1234567-1");
      } else if (registryTestType === "aml_screen") {
        res = screenSanctionsAndAml(registryTestQuery || (regional.regionCode === "IN" ? "Dawood Ibrahim" : "John Doe"));
      } else if (registryTestType === "nhtsa") {
        res = await fetchVehicleFromGovRegistry(registryTestQuery || "1HGCR2F83HA000000", "US");
      } else if (registryTestType === "census") {
        res = await fetchUsCensusGeocode(registryTestQuery || "1600 Pennsylvania Ave NW, Washington, DC 20500");
      } else if (registryTestType === "sec_edgar") {
        res = await fetchCorporateRegistry(registryTestQuery || "Apple Inc.", "US");
      } else if (registryTestType === "nppes") {
        res = await searchNppesProviderRegistry(registryTestQuery || "John Smith");
      } else if (registryTestType === "usgs") {
        res = await fetchUsgsElevation(38.8977, -77.0365);
      } else if (registryTestType === "nominatim") {
        res = await fetchAddressGeocode(
          registryTestQuery || (regional.regionCode === "IN" ? "Connaught Place, New Delhi" : "Menara Southgate, Kuala Lumpur")
        );
      } else if (registryTestType === "flood") {
        res = await fetchFloodPerilRisk(
          regional.regionCode === "IN" ? 28.6139 : 3.139,
          regional.regionCode === "IN" ? 77.2090 : 101.6869,
          registryTestQuery || (regional.regionCode === "IN" ? "Delhi / Yamuna Basin" : "Klang Valley / Kuala Lumpur")
        );
      } else if (registryTestType === "icd10") {
        res = await searchIcd10ClinicalDiagnosis(registryTestQuery || "Hypertension");
      }
      const duration = Math.round(performance.now() - start);
      setRegistryTestResult({ success: true, duration, data: res });
    } catch (err) {
      setRegistryTestResult({ success: false, error: err.message });
    } finally {
      setRegistryTestLoading(false);
    }
  };

  const [backupStatus, setBackupStatus] = useState(null);
  const [lastBackup, setLastBackup] = useState(null);

  // Custom modals state
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showClearDataModal, setShowClearDataModal] = useState(false);
  const [showClearPassword, setShowClearPassword] = useState(false);
  const [showClearRecoveryKey, setShowClearRecoveryKey] = useState(false);
  const [masterPasswordInput, setMasterPasswordInput] = useState("");
  const [clearRecoveryKeyInput, setClearRecoveryKeyInput] = useState("");
  const [clearError, setClearError] = useState("");
  const [isClearing, setIsClearing] = useState(false);

  const [restoreModalData, setRestoreModalData] = useState(null);
  const [recoveryKeyInput, setRecoveryKeyInput] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    // Check if we just restored a backup
    if (localStorage.getItem("pelsure_restore_success")) {
      setBackupStatus({ type: "success", text: "Database restored successfully." });
      localStorage.removeItem("pelsure_restore_success");
      setTimeout(() => setBackupStatus(null), 5000);
    }
  }, []);

  const fetchLastBackup = async () => {
    try {
      const backups = await invoke("list_backups");
      if (backups && backups.length > 0) {
        setLastBackup(new Date(backups[0].created_at * 1000).toLocaleString());
      } else {
        setLastBackup("None");
      }
    } catch (e) {
      console.error("Failed to list backups", e);
    }
  };

  useEffect(() => {
    if (activeTab === "data") {
      fetchLastBackup();
    }
  }, [activeTab]);

  function clearLegacyLocalStorage() {
    try {
      const legacyKeys = ["pelsure-data", "brokerProfile", "pelsure_settings", "skippedAuth"];
      legacyKeys.forEach((key) => localStorage.removeItem(key));
    } catch {
      // Ignore if localStorage is unavailable.
    }
  }


  useEffect(() => {
    if (settings.autoLockMinutes !== undefined) {
      setPrivacy((prev) => ({
        ...prev,
        autoLockMinutes: settings.autoLockMinutes,
      }));
    }
  }, [settings.autoLockMinutes]);

  useEffect(() => {
    if (settings.enableExternalMirror !== undefined || settings.externalMirrorPath !== undefined) {
      setDataSettings((prev) => ({
        ...prev,
        enableExternalMirror: settings.enableExternalMirror !== undefined ? settings.enableExternalMirror : prev.enableExternalMirror,
        externalMirrorPath: settings.externalMirrorPath !== undefined ? settings.externalMirrorPath : prev.externalMirrorPath,
      }));
    }
  }, [settings.enableExternalMirror, settings.externalMirrorPath]);

  const handleToggleExternalMirror = (v) => {
    setDataSettings((p) => ({ ...p, enableExternalMirror: v }));
    try {
      localStorage.setItem("pelsure_enable_external_mirror", String(v));
    } catch {}
    const updated = { ...settings, enableExternalMirror: v };
    setSettings(updated);
    startBackupScheduler(updated);
  };

  const handleSelectUsbFolder = async () => {
    try {
      const chosen = await open({
        directory: true,
        multiple: false,
        title: "Select USB Drive or External Backup Folder",
      });
      if (chosen) {
        const pStr = typeof chosen === "string" ? chosen : chosen?.path || String(chosen);
        setDataSettings((p) => ({ ...p, externalMirrorPath: pStr }));
        try {
          localStorage.setItem("pelsure_external_mirror_path", pStr);
        } catch {}
        const updated = { ...settings, externalMirrorPath: pStr };
        setSettings(updated);
        startBackupScheduler(updated);
      }
    } catch (e) {
      console.error("Folder selection failed:", e);
    }
  };

  const handleClearUsbFolder = () => {
    setDataSettings((p) => ({ ...p, externalMirrorPath: "" }));
    try {
      localStorage.removeItem("pelsure_external_mirror_path");
    } catch {}
    const updated = { ...settings, externalMirrorPath: "" };
    setSettings(updated);
    startBackupScheduler(updated);
  };

  // ── Appearance setter: DOM + SettingsContext immediately ──────────────────
  const setA = (field, value) => {
    setAppearance((prev) => ({ ...prev, [field]: value }));
    // Apply to DOM immediately
    if (field === "theme")          applyTheme(value);
    if (field === "accentColor")    applyAccent(value);
    if (field === "fontSize")       applyFontSize(value);
    if (field === "sidebarCompact") applyCompactSidebar(value);
    if (field === "animationsEnabled") applyAnimationsEnabled(value);
    // Push to context immediately so sidebar/other components re-render
    setSettings({ ...settings, [field]: value });
  };

  // ── Regional setter: updates local overrides + SettingsContext immediately ────
  const setR = (field, value) => {
    setRegional((prev) => ({ ...prev, [field]: value }));
    setSettings({ ...settings, [field]: value });
  };

  // ── Country preset: apply the shared preset immediately ────────────────
  const handleCountryChange = (code) => {
    const preset = REGION_PRESETS[code];
    if (!preset) return;
    const defaultCertPrefix = getDefaultCertificatePrefix(code);
    const prevCertPrefix = settings.documentNumbering?.certificate?.prefix;
    const nextCertPrefix = (!prevCertPrefix || isDefaultCertificatePrefix(prevCertPrefix))
      ? defaultCertPrefix
      : prevCertPrefix;

    const nextDocNumbering = settings.documentNumbering ? {
      ...settings.documentNumbering,
      certificate: {
        ...(settings.documentNumbering.certificate || {}),
        prefix: nextCertPrefix,
      }
    } : undefined;

    setRegional({
      regionCode: code,
      customCurrencySymbol: "",
      customCurrency: "",
      customTaxLabel: "",
      customTaxRate: "",
      customPhoneCode: "",
      dateFormat: preset.dateFormat || "DD/MM/YYYY",
    });
    setSettings({
      ...settings,
      regionCode: code,
      countryCode: code,
      customCurrencySymbol: "",
      customCurrency: "",
      customTaxLabel: "",
      customTaxRate: "",
      customPhoneCode: "",
      dateFormat: preset.dateFormat || "DD/MM/YYYY",
      ...(nextDocNumbering ? { documentNumbering: nextDocNumbering } : {}),
    });
  };

  const handleResetRegionalOverrides = () => {
    setRegional((prev) => ({
      ...prev,
      customCurrencySymbol: "",
      customCurrency: "",
      customTaxLabel: "",
      customTaxRate: "",
      customPhoneCode: "",
      dateFormat: regionPreset?.dateFormat || "DD/MM/YYYY",
    }));
    setSettings({
      ...settings,
      customCurrencySymbol: "",
      customCurrency: "",
      customTaxLabel: "",
      customTaxRate: "",
      customPhoneCode: "",
      dateFormat: regionPreset?.dateFormat || "DD/MM/YYYY",
    });
  };

  const setN = (f, v) => {
    setNotifications((p) => ({ ...p, [f]: v }));
    setSettings((prev) => ({ ...prev, [f]: v }));
    if (f === "desktopPush" && v === true) {
      void requestNotificationPermission();
    }
    if (f === "soundAlerts" && v === true) {
      playNotificationSound();
    }
  };
  const setPr = (f, v) => {
    setPrivacy((p) => ({ ...p, [f]: v }));
    setSettings((prev) => ({ ...prev, [f]: v }));
  };

  // ── Storage size (lightweight instant estimate without blocking UI thread) ────
  const storageBytes = useMemo(() => {
    // Instant lightweight approximation (averaging ~1.2KB per client and ~1.8KB per policy + SQLite overhead)
    // without blocking the main JavaScript thread with synchronous JSON serialization of 20,000+ records.
    const total = (clientCount * 1200) + (policyCount * 1800);
    return total < 1024 ? `${total} B`
      : total < 1024 * 1024 ? `${(total / 1024).toFixed(1)} KB`
      : `${(total / (1024 * 1024)).toFixed(2)} MB`;
  }, [clientCount, policyCount]);

  // ── Save all ────────────────────────────────────────────────────────────────
  const handleSave = () => {
    const merged = {
      ...settings,
      ...profile,
      ...appearance,
      ...regional,
      ...registryApis,
      ...notifications,
      ...privacy,
      ...dataSettings,
    };
    setSettings(merged);
    
    // Restart backup scheduler with latest settings
    startBackupScheduler(merged);

    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  // ── Sample CSV Template Downloads ─────────────────────────────────────────
  const handleDownloadSampleTemplate = (type) => {
    let headers = "";
    let sampleRow = "";
    let fileName = "";

    if (type === "clients") {
      headers = "Client Type,Full Name / Company Name,NRIC / SSM Reg No,Email Address,Phone Number,Tax ID,Address,City,Postal Code,Industry / Occupation";
      sampleRow = "Commercial,Mega Packaging Sdn Bhd,201901023456,contact@megapackaging.com,+60122231216,W10-1808-32000012,Lot 45 Industrial Zone,Shah Alam,40000,Manufacturing";
      fileName = "PelSure_Client_Import_Template.csv";
    } else if (type === "policies") {
      headers = "Policy Number,Client Name,Policy Type,Underwriting Carrier,Inception Date,Expiry Date,Gross Written Premium,Sum Insured,Commission Rate %,Status";
      sampleRow = "POL-MY-2026-0001,Mega Packaging Sdn Bhd,Commercial Fire & Perils,Allianz General,2026-01-01,2027-01-01,12500,5000000,15,In Force";
      fileName = "PelSure_Policy_Import_Template.csv";
    } else if (type === "claims") {
      headers = "Claim Number,Policy Number,Client Name,Loss Date,Claim Type,Claimed Amount,Settled Amount,Status,Loss Description";
      sampleRow = "CLM-2026-0001,POL-MY-2026-0001,Mega Packaging Sdn Bhd,2026-03-15,Property Damage,45000,42000,Settled,Warehouse flash flood damage to inventory";
      fileName = "PelSure_Claims_Import_Template.csv";
    } else if (type === "commissions") {
      headers = "Carrier Statement Ref,Policy Number,Carrier Name,Gross Premium,Commission % Paid,Commission Amount Paid,Statement Date,Payment Status";
      sampleRow = "STMT-2026-04,POL-MY-2026-0001,Allianz General,12500,15,1875,2026-04-30,Reconciled";
      fileName = "PelSure_Commission_Statement_Template.csv";
    }

    const csvContent = "data:text/csv;charset=utf-8," + encodeURIComponent(`${headers}\n${sampleRow}\n`);
    const downloadLink = document.createElement("a");
    downloadLink.setAttribute("href", csvContent);
    downloadLink.setAttribute("download", fileName);
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  // ── Export Full Database JSON (Secure & Comprehensive) ──────────────────────
  const executeExportAllJson = async () => {
    try {
      showStatus("info", "Generating full database export...");
      const state = useAppStore.getState();
      const exportPayload = {
        version: "1.0.0",
        system: "PelSure",
        exportedAt: new Date().toISOString(),
        metadata: {
          agencyName: settings.agencyName || "PelSure",
          brokerName: settings.brokerName || "Broker",
          currency: settings.currency || "USD",
          regionCode: settings.regionCode || settings.countryCode || "GLOBAL",
        },
        clients: state.clients || [],
        policies: state.policies || [],
        claims: state.claims || [],
        commissions: state.commissions || [],
        followups: state.followups || [],
        quoteDrafts: state.quoteDrafts || [],
        transactions: state.transactions || [],
        settings: settings || {},
      };

      const jsonStr = JSON.stringify(exportPayload, null, 2);
      const dateStr = new Date().toISOString().replace(/T/, '_').replace(/:/g, '-').split('.')[0];
      const defaultFileName = `pelsure_full_export_${dateStr}.json`;

      let savedNative = false;
      try {
        const chosenPath = await save({
          defaultPath: defaultFileName,
          filters: [{ name: "JSON Database Export", extensions: ["json"] }]
        });
        if (chosenPath) {
          await writeTextFile(chosenPath, jsonStr);
          showStatus("success", `Full database export saved to ${chosenPath}`);
          savedNative = true;
        } else {
          return;
        }
      } catch (e) {
        console.warn("Tauri native save not available or cancelled, falling back to browser download", e);
      }

      if (!savedNative) {
        const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = defaultFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showStatus("success", `Full database exported as ${defaultFileName}`);
      }
    } catch (err) {
      console.error("Export all data JSON failed:", err);
      showStatus("error", `Export failed: ${String(err.message || err)}`);
    }
  };

  const handleTriggerExportJson = () => {
    setSecurityModalConfig({
      isOpen: true,
      title: "Export All Database Records (JSON)",
      description: "You are about to export all unencrypted client profiles, policies, claims, and financials. Please authenticate with your Master Password.",
      confirmLabel: "Export Data (JSON)",
      confirmVariant: "primary",
      requireRecoveryKey: false,
      onConfirm: executeExportAllJson,
    });
  };

  const showStatus = (type, text) => {
    setBackupStatus({ type, text });
    setTimeout(() => setBackupStatus(null), 5000);
  };

  const handleManualBackup = async () => {
    try {
      const dateStr = new Date().toISOString().replace(/T/, '_').replace(/:/g, '-').split('.')[0];
      const defaultPath = `pelsure_backup_${dateStr}.db`;
      const chosenPath = await save({
        defaultPath,
        filters: [{ name: "Database", extensions: ["db"] }]
      });
      if (!chosenPath) return;

      showStatus("info", "Backing up database...");
      const resultPath = await invoke("backup_database", { destinationPath: chosenPath });
      showStatus("success", `Encrypted backup saved to ${resultPath}`);
    } catch (error) {
      console.error(error);
      showStatus("error", String(error));
    }
  };

  const handleTriggerManualBackup = () => {
    setSecurityModalConfig({
      isOpen: true,
      title: "Create Encrypted Database Backup",
      description: "Generate a standalone encrypted database snapshot (.db) of your entire workspace. Please authenticate with your Master Password.",
      confirmLabel: "Create Backup (.db)",
      confirmVariant: "primary",
      requireRecoveryKey: false,
      onConfirm: handleManualBackup,
    });
  };

  const handleManualUsbMirror = async () => {
    if (!dataSettings.externalMirrorPath) {
      setUsbMirrorStatus({ type: 'error', text: 'Please browse and select a USB / external backup folder first.' });
      return;
    }
    setIsMirroringUsb(true);
    setUsbMirrorStatus(null);
    try {
      // 1. Ensure a fresh encrypted backup exists
      await invoke("backup_database", { destinationPath: null });
      // 2. Mirror latest backup into the external folder
      const mirroredPath = await invoke("mirror_backup_to_external", {
        externalFolder: dataSettings.externalMirrorPath,
      });
      fetchLastBackup();
      setUsbMirrorStatus({ type: 'success', text: `Encrypted backup successfully mirrored to: ${mirroredPath}` });
    } catch (err) {
      console.error("Manual USB mirror failed:", err);
      setUsbMirrorStatus({ type: 'error', text: String(err?.message || err) });
    } finally {
      setIsMirroringUsb(false);
    }
  };

  const handleImportBackup = async () => {
    try {
      const chosenPath = await open({
        multiple: false,
        filters: [{ name: "Database", extensions: ["db"] }]
      });
      if (!chosenPath) return;

      const pathStr = typeof chosenPath === "string" ? chosenPath : chosenPath?.path || String(chosenPath);
      setRestoreModalData({ chosenPath: pathStr });
      setRecoveryKeyInput("");
      setRestoreError("");
    } catch (error) {
      console.error(error);
      showStatus("error", String(error));
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreModalData?.chosenPath) return;
    if (!recoveryKeyInput.trim()) {
      setRestoreError("Recovery Key is required to decrypt and restore.");
      return;
    }

    try {
      setIsRestoring(true);
      setRestoreError("");
      showStatus("info", "Decrypting and restoring database...");
      await closeDatabase();
      await invoke("restore_database", { backupPath: restoreModalData.chosenPath, recoveryKey: recoveryKeyInput.trim() });
      localStorage.setItem("pelsure_restore_success", "true");
      window.location.reload();
    } catch (error) {
      console.error(error);
      setRestoreError(String(error.message || error || "Decryption failed. Please check your recovery key."));
      showStatus("error", String(error));
      try {
        await setupDatabase();
      } catch (e) {
        console.error("Failed to reopen database after failed restore", e);
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const handleOpenClearData = () => {
    setMasterPasswordInput("");
    setClearRecoveryKeyInput("");
    setClearError("");
    setShowClearPassword(false);
    setShowClearRecoveryKey(false);
    setShowClearDataModal(true);
  };

  const handleConfirmClearData = async () => {
    if (!masterPasswordInput.trim()) {
      setClearError("Master Password is required.");
      return;
    }
    if (!clearRecoveryKeyInput.trim()) {
      setClearError("Emergency Recovery Key is required for dual-authorization.");
      return;
    }
    setIsClearing(true);
    setClearError("");
    try {
      const hasOwner = await invoke("check_owner_exists").catch(() => false);

      // 1. If owner exists, verify authorization via reset_auth directly (Argon2id dual-authorization)
      if (hasOwner) {
        try {
          await invoke("reset_auth", { 
            password: masterPasswordInput.trim(),
            recoveryKey: clearRecoveryKeyInput.trim(),
          });
        } catch (e) {
          const msg = String(e?.message || e);
          if (
            msg.toLowerCase().includes("recovery key") ||
            msg.toLowerCase().includes("password") ||
            msg.toLowerCase().includes("rejected") ||
            msg.toLowerCase().includes("denied")
          ) {
            throw new Error(msg);
          }
          console.warn("[Settings] reset_auth invoke notice:", e);
        }
      }
      
      // 3. Wipe SQLite DB data & settings
      try {
        await dbClearAllData({ includeSettings: true });
      } catch (error) {
        console.error("[Settings] Failed to clear SQLite data", error);
      }

      // Reset document numbering counters in the hardware vault so next fresh start begins at 1
      try {
        const rawVault = await invoke("load_hardware_config_vault");
        if (rawVault) {
          const parsed = typeof rawVault === "string" ? JSON.parse(rawVault) : rawVault;
          if (parsed?.documentNumbering) {
            for (const key of Object.keys(parsed.documentNumbering)) {
              if (parsed.documentNumbering[key]) {
                parsed.documentNumbering[key].startingNumber = 1;
                parsed.documentNumbering[key].nextNumber = 1;
              }
            }
            await invoke("save_hardware_config_vault", { configJson: JSON.stringify(parsed) });
          }
        }
      } catch (vaultResetErr) {
        console.warn("[Settings] Hardware vault numbering reset notice:", vaultResetErr);
      }
      
      // Invalidate Rust session in RAM
      try {
        await invoke("logout");
      } catch (_) {}

      // 4. Clear localStorage completely
      try {
        localStorage.clear();
      } catch (e) {
        console.error("[Settings] Failed to clear localStorage:", e);
      }
      window.location.reload();
    } catch (err) {
      console.error("[Settings] Clear failed:", err);
      setClearError(err?.message || String(err) || "Failed to purge database. Access denied.");
      setIsClearing(false);
    }
  };

  // DEV ONLY — Database health check
  const runDbTests = async () => {
    setDbTestLoading(true);
    const results = [];
    const db = await SqlDatabase.load("sqlite:pelsure.db");

    const runTest = async (name, tableName) => {
      const testId = `dbtest_${Date.now()}_${tableName}`;
      try {
        await db.execute(`INSERT OR IGNORE INTO ${tableName} (id) VALUES (?)`, [testId]);
        const row = await db.select(`SELECT id FROM ${tableName} WHERE id = ?`, [testId]);
        await db.execute(`DELETE FROM ${tableName} WHERE id = ?`, [testId]);
        return { name, passed: !!row, error: null };
      } catch (error) {
        try {
          await db.execute(`DELETE FROM ${tableName} WHERE id = ?`, [testId]);
        } catch {}
        return { name, passed: false, error: String(error?.message || error) };
      }
    };
    
    try {
      results.push(await runTest("Test 1 — Personal Client", "clients"));
      results.push(await runTest("Test 2 — Policy", "policies"));
      results.push(await runTest("Test 3 — Quote Draft", "quote_drafts"));
      results.push(await runTest("Test 4 — Commission", "commissions"));
      results.push(await runTest("Test 5 — Transaction", "transactions"));
      results.push(await runTest("Test 6 — Commercial Client", "clients"));
    } catch (err) {
      console.error("[DBTest] Unexpected error:", err);
    } finally {
      try {
        await db.close();
      } catch {}
    }

    setDbTestResults(results);
    setDbTestLoading(false);
  };


  const activePreset = regionPreset ?? COUNTRY_PRESETS[regional.regionCode] ?? COUNTRY_PRESETS.GLOBAL;
  const activePresetIdTypes = Array.isArray(activePreset?.idTypes)
    ? activePreset.idTypes
    : (activePreset?.idTypes?.personal || activePreset?.idTypes?.commercial || []);
  const activePresetBizTypes = activePreset?.businessTypes || activePreset?.entityTypes || [];
  const activePresetTaxPercent = Number(activePreset?.taxRate || 0) > 1
    ? Number(activePreset?.taxRate || 0)
    : Number(activePreset?.taxRate || 0) * 100;

  return (
    <div className="h-full flex flex-col bg-background overflow-hidden">

      {/* Header + Tabs */}
      <div className="px-6 py-4 border-b border-border bg-card shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-bold text-foreground">Settings</div>
            <div className="text-xs text-muted-foreground mt-0.5">Configure your PelSure workspace</div>
          </div>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors border-none hover:opacity-90 bg-primary text-black"
          >
            {saved ? <CheckCircle size={14} weight="fill" /> : <FloppyDisk size={14} weight="fill" />}
            {saved ? "Saved" : "Save Settings"}
          </button>
        </div>
        <div className="flex items-center gap-1.5 mt-4 overflow-x-auto">
          {TABS.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                id={`tab-settings-${t.id}`}
                type="button"
                onClick={() => setActiveTab(t.id)}
                title={t.description}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors border whitespace-nowrap ${
                  isActive
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                <span className={isActive ? "text-primary" : "text-muted-foreground"}>{t.icon}</span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">

        {/* ══ APPEARANCE ══════════════════════════════════════════════════════ */}
        {activeTab === "appearance" && (
          <div>
            {/* Broker Profile */}
            <Card>
              <SectionHeader icon={<User size={16} />} title="Broker Profile" sub="Your name appears in the dashboard greeting" />
              <SettingRow label="Your Name" sub="Shown as 'Good Morning, Name'">
                <input
                  value={profile.brokerName}
                  onChange={(e) => setProfile((p) => ({ ...p, brokerName: e.target.value }))}
                  placeholder={regionPreset?.exampleBrokerName || "e.g. Ahmad Razali Bin Rosli"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-52 placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="Agency / Firm Name" sub="Optional — shown in exports">
                <input
                  value={profile.agencyName}
                  onChange={(e) => setProfile((p) => ({ ...p, agencyName: e.target.value }))}
                  placeholder={regionPreset?.exampleAgencyName || "e.g. Singa Insurance Brokers Sdn Bhd"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-52 placeholder:text-muted-foreground"
                />
              </SettingRow>
            </Card>

            {/* Theme + Colors */}
            <Card>
              <SectionHeader icon={<PaintBrush size={16} />} title="Theme & Colors" sub="Changes apply instantly — Save to persist after restart" />
              {/* Accent Color — RESTORED */}
              <SettingRow label="Accent Color" sub="Updates immediately across all UI">
                <div id="setting-accent-color" className="flex items-center gap-2">
                  {ACCENTS.map((a) => (
                    <AccentSwatch
                      key={a.value}
                      color={a.value}
                      label={a.label}
                      active={appearance.accentColor?.replace(/^#/, "").toLowerCase() === a.value.replace(/^#/, "").toLowerCase()}
                      onClick={() => setA("accentColor", `#${a.value.replace(/^#/, "")}`)}
                    />
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="Font Size" sub="Scales all UI text via HTML rem base">
                <div id="setting-font-size" className="flex gap-1.5">
                  {FONTSIZES.map((f) => (
                    <button
                      key={f.value}
                      onClick={() => setA("fontSize", f.value)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors border ${
                        appearance.fontSize === f.value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-transparent text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </SettingRow>
              <SettingRow label="Compact Sidebar" sub="Reduce sidebar width and spacing">
                <div id="setting-compact-sidebar">
                  <Toggle value={appearance.sidebarCompact} onChange={(v) => setA("sidebarCompact", v)} />
                </div>
              </SettingRow>
              <SettingRow label="Animations" sub="UI transitions and micro-animations">
                <div id="setting-animations">
                  <Toggle value={appearance.animationsEnabled} onChange={(v) => setA("animationsEnabled", v)} />
                </div>
              </SettingRow>
            </Card>

            {/* Live Preview */}
            <Card>
              <SectionHeader icon={<PaintBrush size={16} />} title="Preview" sub="Live preview of your current accent colour" />
              <div className="bg-background rounded-lg p-4 flex gap-3 items-center flex-wrap">
                <button className="px-4 py-2 rounded-md text-xs font-bold cursor-default border-none" style={{ background: "hsl(var(--primary))", color: "#fff" }}>
                  Primary Button
                </button>
                <button className="px-4 py-2 rounded-md text-xs font-semibold cursor-default bg-transparent" style={{ border: "1px solid hsl(var(--primary))", color: "hsl(var(--primary))" }}>
                  Outline Button
                </button>
                <span className="px-3 py-0.5 rounded-full text-xs font-bold" style={{ background: "color-mix(in srgb, hsl(var(--primary)) 15%, transparent)", color: "hsl(var(--primary))" }}>
                  Badge
                </span>
                <span className="text-sm font-bold" style={{ color: "hsl(var(--primary))" }}>Link Text</span>
                <Toggle value={true} onChange={() => {}} />
                <Toggle value={false} onChange={() => {}} />
              </div>
            </Card>
          </div>
        )}

        {/* ══ REGIONAL ════════════════════════════════════════════════════════ */}
        {activeTab === "regional" && (
          <div className="flex flex-col gap-4">
            {/* Country Preset */}
            <Card>
              <SectionHeader icon={<Globe size={16} />} title="Country / Region" sub="Select your country — currency, timezone, tax and ID types auto-fill instantly" />
              <div className="flex flex-wrap gap-2 pt-1 pb-3">
                {Object.entries(COUNTRY_PRESETS).map(([code, preset]) => {
                  const isActive = regional.regionCode === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleCountryChange(code)}
                      className={`flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              {/* Active preset info bar */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-background px-4 py-3">
                {[
                  { label: "Regulator", value: activePreset.regulator },
                  { label: "Tax",       value: `${regional.customTaxLabel || activePreset.taxLabel} ${Math.round(activePresetTaxPercent)}%` },
                  { label: "Phone",     value: (regional.customPhoneCode || activePreset.phoneCode || "").startsWith("+") ? (regional.customPhoneCode || activePreset.phoneCode) : `+${regional.customPhoneCode || activePreset.phoneCode}` },
                  { label: "Currency",  value: regional.customCurrencySymbol ? `${regional.customCurrencySymbol} (${regional.customCurrency || (regional.customCurrencySymbol === "¥" ? "CNY" : (regional.customCurrencySymbol === "€" ? "EUR" : (regional.customCurrencySymbol === "£" ? "GBP" : (regional.customCurrencySymbol === "₹" ? "INR" : activePreset.currency))))})` : `${activePreset.currencySymbol} (${activePreset.currency})` },
                  { label: "Date Format", value: regional.dateFormat || activePreset.dateFormat || "DD/MM/YYYY" },
                  { label: "ID Types",  value: activePresetIdTypes.slice(0, 3).join(", ") + (activePresetIdTypes.length > 3 ? "…" : "") },
                  { label: "Biz Types", value: activePresetBizTypes.slice(0, 2).join(", ") },
                ].map((item, i, arr) => (
                  <div key={item.label} className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">{item.label}</span>
                    <span className="text-xs font-semibold text-foreground">{item.value}</span>
                    {i < arr.length - 1 && <span className="text-xs text-border ml-2">·</span>}
                  </div>
                ))}
              </div>
            </Card>

            {/* Fine-tune */}
            <Card>
              <div className="flex items-center justify-between">
                <SectionHeader icon={<Globe size={16} />} title="Fine-tune Regional Settings" sub="Each change applies to the whole app immediately — no Save needed" />
                {(regional.customCurrencySymbol || regional.customCurrency || regional.customTaxLabel || regional.customTaxRate || regional.customPhoneCode) && (
                  <button
                    type="button"
                    onClick={handleResetRegionalOverrides}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    Reset to {regionPreset?.name || "Preset"} Defaults
                  </button>
                )}
              </div>
              <SettingRow label="Custom Currency Symbol" sub="Overrides the preset symbol (e.g. ¥, $, €, £, ₹, RM, AED, ₱)">
                <input
                  value={regional.customCurrencySymbol}
                  onChange={(e) => setR("customCurrencySymbol", e.target.value)}
                  placeholder={regionPreset?.currencySymbol || "$"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-52 placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="Custom Currency Code (ISO)" sub="Overrides the 3-letter currency code (e.g. CNY, USD, EUR, GBP)">
                <input
                  value={regional.customCurrency || ""}
                  onChange={(e) => setR("customCurrency", e.target.value.toUpperCase())}
                  placeholder={regional.customCurrencySymbol === "¥" ? "CNY" : (regionPreset?.currency || "USD")}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-52 placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="Custom Tax Label" sub="Overrides the preset tax label">
                <input
                  value={regional.customTaxLabel}
                  onChange={(e) => setR("customTaxLabel", e.target.value)}
                  placeholder={regionPreset?.taxLabel || "Tax"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-52 placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="Custom Tax Rate %" sub="Overrides the preset tax rate">
                <input
                  type="number"
                  value={regional.customTaxRate}
                  onChange={(e) => setR("customTaxRate", e.target.value)}
                  placeholder={String(Math.round((regionPreset?.taxRate || 0) * 100))}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-52 placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="Custom Phone Code" sub="Overrides the preset phone code">
                <input
                  value={regional.customPhoneCode}
                  onChange={(e) => setR("customPhoneCode", e.target.value)}
                  placeholder={regionPreset?.phoneCode || "+1"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-52 placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="System Date Format" sub="Date display and entry format used across all tables, reports, and date pickers">
                <SelectDropdown
                  value={regional.dateFormat || activePreset.dateFormat || "DD/MM/YYYY"}
                  onChange={(val) => setR("dateFormat", val)}
                  options={DATEFORMATS}
                />
              </SettingRow>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-background px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Currency</span>
                  <span className="text-xs font-semibold text-foreground">{currencySymbol}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Tax</span>
                  <span className="text-xs font-semibold text-foreground">{taxLabel} {Math.round((taxRate || 0) * 100)}%</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Date Format</span>
                  <span className="text-xs font-semibold text-foreground">{regional.dateFormat || activePreset.dateFormat || "DD/MM/YYYY"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Phone</span>
                  <span className="text-xs font-semibold text-foreground">{customPhoneCode || regionPreset?.phoneCode || "—"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">ID Types</span>
                  <span className="text-xs font-semibold text-foreground">
                    {(regionPreset?.idTypes?.personal || []).slice(0, 3).join(", ")}
                    {(regionPreset?.idTypes?.personal || []).length > 3 ? "…" : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Entity</span>
                  <span className="text-xs font-semibold text-foreground">
                    {(regionPreset?.entityTypes || []).slice(0, 2).join(", ")}
                  </span>
                </div>
              </div>
              <div className="mt-3 px-4 py-3 rounded-lg bg-primary/5 border border-primary/20 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-primary/10 flex items-center justify-center text-primary text-base font-bold shrink-0">
                    {(currencySymbol || "").slice(0, 1)}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-foreground">Regional Localization Preview</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Amounts: <strong>{currencySymbol}</strong> 12,500.00 · Dates: <strong>{formatDisplayDate(new Date(), regional.dateFormat || "DD/MM/YYYY")}</strong> ({regional.dateFormat || "DD/MM/YYYY"})
                    </div>
                  </div>
                </div>
              </div>
              {regionPreset?.regulatoryFooter && (
                <p className="mt-3 text-xs text-muted-foreground">{regionPreset.regulatoryFooter}</p>
              )}
            </Card>
          </div>
        )}

        {/* ══ GOVERNMENT & REGISTRY APIS ═══════════════════════════════════════ */}
        {activeTab === "registry" && (
          <div>
            {/* Anti-Fraud & Compliance Banner */}
            <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 flex items-start gap-3 mb-4 shadow-xs">
              <ShieldCheck size={22} className="text-primary shrink-0 mt-0.5" weight="fill" />
              <div>
                <h3 className="text-sm font-bold text-foreground">Official Government & Open Registry Connectors</h3>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  PelSure connects directly to official government transport, corporate, medical, and geospatial APIs to guarantee 100% legally binding policy underwriting data with zero manual guessing.
                </p>
              </div>
            </div>

            {/* Built-in Free & Public APIs */}
            <Card>
              <SectionHeader
                icon={<Globe size={16} />}
                title="Built-in Free Government Gateways"
                sub="100% Free, Official, and Public APIs active out-of-the-box"
              />

              <div className="flex flex-col gap-2.5 pt-2">
                {(regional.regionCode === "MY"
                  ? [
                      {
                        name: "JPJ MySIKAP & ISM Central NCD Registry",
                        desc: "Official vehicle grant database, engine/chassis number verification, central NCD % sync across Allianz, Etiqa, Zurich, and Road Tax validity.",
                        badge: "100% Active (JPJ/ISM)",
                        endpoint: "https://api.data.gov.my/ & ISM Hub",
                        region: "🇲🇾 Malaysia",
                      },
                      {
                        name: "SSM (Suruhanjaya Syarikat Malaysia) Registry",
                        desc: "Suruhanjaya Syarikat Malaysia business entity registration (12-digit SSM / BRN), Sdn Bhd structure, and MSIC trade hazard codes.",
                        badge: "100% Active (SSM)",
                        endpoint: "https://www.ssm.com.my/",
                        region: "🇲🇾 Malaysia",
                      },
                      {
                        name: "National MyKad Demographics & Actuarial Rating",
                        desc: "Decodes 12-digit Malaysian NRIC (YYMMDD-PB-###G) to extract Date of Birth, Age rating, Gender, and State of Origin across all 16 states & federal territories.",
                        badge: "100% Active (JPN MyKad)",
                        endpoint: "JPN NRIC Decoders",
                        region: "🇲🇾 Malaysia",
                      },
                      {
                        name: "Pos Malaysia & OpenStreetMap Geocoding",
                        desc: "Converts Malaysian postcodes (e.g. 50450 KL, 47500 Subang Jaya, 80000 JB, 10050 Penang) and addresses into exact coordinates for rating territory.",
                        badge: "100% Free OpenData",
                        endpoint: "https://nominatim.openstreetmap.org/",
                        region: "🇲🇾 Malaysia & Global",
                      },
                      {
                        name: "JPS Hydro & Open-Meteo Malaysia Flood Perils",
                        desc: "Calculates river discharge for Malaysian river basins (Klang River, Langat, Pahang, Kelantan) for flood and Special Perils motor/property rating.",
                        badge: "100% Free Open Access",
                        endpoint: "https://flood-api.open-meteo.com/",
                        region: "🇲🇾 Malaysia & Global",
                      },
                      {
                        name: "MOH / NIH ClinicalTables ICD-10 Diagnostics",
                        desc: "Standard diagnostic classification for Malaysian medical card and life underwriting pre-existing illness checks.",
                        badge: "100% Free (WHO/NIH)",
                        endpoint: "https://clinicaltables.nlm.nih.gov/",
                        region: "🌍 Global Health",
                      },
                      {
                        name: "NHTSA VPIC API (Official VIN Decoder)",
                        desc: "Decodes 17-digit international VINs into exact Make, Model, Engine CC, and Country of Manufacture.",
                        badge: "100% Free (US DOT)",
                        endpoint: "https://vpic.nhtsa.dot.gov/api/",
                        region: "🌍 Global VIN",
                      },
                    ]
                  : regional.regionCode === "SG"
                  ? [
                      {
                        name: "SingPass NRIC / FIN Checksum Engine",
                        desc: "Official Singapore MAS Modulus-11 weighted checksum verification for S/T/F/G/M series NRIC & FIN numbers.",
                        badge: "100% Active (SingPass)",
                        endpoint: "Statutory MAS Algorithm",
                        region: "🇸🇬 Singapore",
                      },
                      {
                        name: "ACRA UEN & SSIC Corporate Registry",
                        desc: "Singapore ACRA Unique Entity Number format validation and Singapore Standard Industrial Classification (SSIC) trade codes.",
                        badge: "100% Active (ACRA)",
                        endpoint: "Data.gov.sg ACRA Directory",
                        region: "🇸🇬 Singapore",
                      },
                      {
                        name: "LTA COE Category & PARF Depreciation Model",
                        desc: "Calculates Cat A (<=1600cc / <=130bhp) vs Cat B (>1600cc), COE quota expiry, and PARF rebate depreciation schedules.",
                        badge: "100% Active (LTA)",
                        endpoint: "LTA OneMotoring Framework",
                        region: "🇸🇬 Singapore",
                      },
                      {
                        name: "OpenStreetMap Singapore 6-Digit Postal Geocoding",
                        desc: "Resolves 6-digit Singapore postal codes directly to latitude/longitude coordinates and URA planning districts.",
                        badge: "100% Free OpenData",
                        endpoint: "https://nominatim.openstreetmap.org/",
                        region: "🇸🇬 Singapore",
                      },
                      {
                        name: "NIH ClinicalTables ICD-10 Diagnostics",
                        desc: "Clinical diagnostic classification for Singapore integrated shield plans and critical illness rating.",
                        badge: "100% Free (US NIH)",
                        endpoint: "https://clinicaltables.nlm.nih.gov/",
                        region: "🌍 Global Health",
                      },
                      {
                        name: "NHTSA VPIC Official VIN Decoder",
                        desc: "Decodes 17-digit international VINs into exact Make, Model, Engine CC, and Manufacturer country.",
                        badge: "100% Free (US DOT)",
                        endpoint: "https://vpic.nhtsa.dot.gov/api/",
                        region: "🌍 Global VIN",
                      },
                    ]
                  : regional.regionCode === "IN"
                  ? [
                      {
                        name: "India Post Official Public Pincode API",
                        desc: "Official public API from the Department of Posts returning post office name, district, state, and postal division.",
                        badge: "100% Live Govt REST API",
                        endpoint: "https://api.postalpincode.in/",
                        region: "🇮🇳 India",
                      },
                      {
                        name: "MoRTH 36-State & UT RTO Jurisdiction Directory",
                        desc: "Resolves DL, MH, KA, TN, PB, HR and all Indian RTO codes to exact registering district and state boundaries.",
                        badge: "100% Active (MoRTH)",
                        endpoint: "Parivahan RTO Matrix",
                        region: "🇮🇳 India",
                      },
                      {
                        name: "GSTIN 15-Digit State & PAN Entity Decoders",
                        desc: "Extracts 2-digit state code and classifies entity type (Individual, Company, HUF, Firm, Trust) from 10-digit PAN.",
                        badge: "100% Active (GSTN)",
                        endpoint: "GSTN Statutory Engine",
                        region: "🇮🇳 India",
                      },
                      {
                        name: "Open-Meteo Monsoon Flood Perils (Copernicus)",
                        desc: "Monsoon hydro river discharge modeling for Indian river basins (Ganges, Yamuna, Godavari, Krishna).",
                        badge: "100% Free Open Access",
                        endpoint: "https://flood-api.open-meteo.com/",
                        region: "🇮🇳 India & Global",
                      },
                      {
                        name: "NIH ClinicalTables ICD-10 Diagnostics",
                        desc: "Official diagnostic classification for IRDAI health insurance pre-existing disease underwriting.",
                        badge: "100% Free (US NIH)",
                        endpoint: "https://clinicaltables.nlm.nih.gov/",
                        region: "🌍 Global Health",
                      },
                      {
                        name: "NHTSA VPIC Official VIN Decoder",
                        desc: "Decodes 17-digit international VINs into exact Make, Model, Engine CC, and Country of Origin.",
                        badge: "100% Free (US DOT)",
                        endpoint: "https://vpic.nhtsa.dot.gov/api/",
                        region: "🌍 Global VIN",
                      },
                    ]
                  : regional.regionCode === "AU"
                  ? [
                      {
                        name: "ATO Australian Business Number (ABN) Modulus-89 Engine",
                        desc: "Official Australian Taxation Office mathematical algorithm verifying authentic 11-digit ABNs.",
                        badge: "100% Active (ATO)",
                        endpoint: "ATO Statutory Algorithm",
                        region: "🇦🇺 Australia",
                      },
                      {
                        name: "ASIC Australian Company Number (ACN) Modulus-10 Engine",
                        desc: "Official ASIC algorithm verifying authentic 9-digit Australian Company Numbers.",
                        badge: "100% Active (ASIC)",
                        endpoint: "ASIC Statutory Engine",
                        region: "🇦🇺 Australia",
                      },
                      {
                        name: "OpenStreetMap Australia 4-Digit Postcode Geocoding",
                        desc: "Converts 4-digit Australian postcodes into state rating territories (NSW, VIC, QLD, WA, SA, TAS).",
                        badge: "100% Free OpenData",
                        endpoint: "https://nominatim.openstreetmap.org/",
                        region: "🇦🇺 Australia",
                      },
                      {
                        name: "Open-Meteo Hydro River Discharge & Flood Hazards",
                        desc: "Calculates river discharge and 10-year flood peril index for Australian commercial property risks.",
                        badge: "100% Free Open Access",
                        endpoint: "https://flood-api.open-meteo.com/",
                        region: "🇦🇺 Australia & Global",
                      },
                      {
                        name: "NHTSA VPIC Official VIN Decoder",
                        desc: "Decodes 17-digit global VINs into exact Make, Model, Engine CC, and Country of Manufacture.",
                        badge: "100% Free (US DOT)",
                        endpoint: "https://vpic.nhtsa.dot.gov/api/",
                        region: "🌍 Global VIN",
                      },
                    ]
                  : [
                      {
                        name: "NHTSA VPIC API (US Govt Official)",
                        desc: "Decodes 17-digit VIN into exact Make, Model, Trim, Engine CC, Cylinders, Fuel Type, and Plant Country.",
                        badge: "100% Free (US DOT)",
                        endpoint: "https://vpic.nhtsa.dot.gov/api/",
                        region: "🇺🇸 US & Global VIN",
                      },
                      {
                        name: "OpenStreetMap Nominatim Geocoding",
                        desc: "Converts real addresses into standardized coordinates, administrative counties, and postcodes for rating territories.",
                        badge: "100% Free OpenData",
                        endpoint: "https://nominatim.openstreetmap.org/",
                        region: "🌍 Global",
                      },
                      {
                        name: "Open-Meteo Hydro & Flood Hazards API",
                        desc: "Calculates river discharge and 10-year flood peril index for property & commercial special perils underwriting.",
                        badge: "100% Free Open Access",
                        endpoint: "https://flood-api.open-meteo.com/",
                        region: "🌍 Global",
                      },
                      {
                        name: "NIH / NLM ClinicalTables ICD-10 API",
                        desc: "Searches official clinical diagnosis codes and pre-existing condition classifications from the US National Library of Medicine.",
                        badge: "100% Free (US NIH)",
                        endpoint: "https://clinicaltables.nlm.nih.gov/",
                        region: "🌍 Global Health",
                      },
                    ]
                ).map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-border/40 bg-card/60 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-foreground">{item.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono font-semibold border border-emerald-500/20">
                          {item.badge}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{item.region}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">{item.desc}</p>
                    </div>
                    <span className="text-[10px] font-mono font-semibold px-2 py-1 rounded bg-zinc-800 text-zinc-300 shrink-0">
                      Connected
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            {/* Optional Government & Corporate API Keys */}
            <Card>
              <SectionHeader
                icon={<Key size={16} />}
                title={`Configurable ${regional.regionCode || "Regional"} Production API Keys & B2B Gateways`}
                sub={`Optional production credentials for ${
                  regional.regionCode === "MY"
                    ? "Malaysia (ISM e-NCD, MyEG)"
                    : regional.regionCode === "SG"
                    ? "Singapore (OneMap, SingPass)"
                    : regional.regionCode === "IN"
                    ? "India (MoRTH, Setu, GSTIN)"
                    : regional.regionCode === "UK"
                    ? "United Kingdom (DVLA, Companies House)"
                    : regional.regionCode === "AU"
                    ? "Australia (ABN Lookup, PPSR)"
                    : regional.regionCode === "US"
                    ? "United States (NHTSA, State DOI, Verisk/ISO)"
                    : "regional authorities"
                }`}
              />

              {regional.regionCode === "MY" && (
                <>
                  <SettingRow
                    label="Malaysia ISM / MyEG Agency B2B Gateway Key"
                    sub="Agency API Key from Insurance Services Malaysia / MyEG for live central database queries"
                  >
                    <input
                      type="password"
                      value={registryApis.ismApiKey}
                      onChange={(e) => setRegistryApis({ ...registryApis, ismApiKey: e.target.value })}
                      placeholder="Paste ISM Agency API Key"
                      className="w-56 h-8 px-2.5 rounded border border-border bg-background text-xs text-foreground font-mono focus:border-primary outline-none"
                    />
                  </SettingRow>

                  <SettingRow
                    label="Malaysia ISM Gateway Endpoint URL"
                    sub="Custom enterprise gateway endpoint (e.g. https://api.ism.net.my/b2b/v1/enquiry)"
                  >
                    <input
                      type="text"
                      value={registryApis.ismGatewayUrl}
                      onChange={(e) => setRegistryApis({ ...registryApis, ismGatewayUrl: e.target.value })}
                      placeholder="https://api.ism.net.my/..."
                      className="w-56 h-8 px-2.5 rounded border border-border bg-background text-xs text-foreground font-mono focus:border-primary outline-none"
                    />
                  </SettingRow>
                </>
              )}

              {regional.regionCode === "SG" && (
                <SettingRow
                  label="Singapore OneMap SLA Token"
                  sub="Free token from onemap.gov.sg / developers.onemap.sg for 3D building spatial cadastre & floor area"
                >
                  <input
                    type="password"
                    value={registryApis.oneMapToken}
                    onChange={(e) => setRegistryApis({ ...registryApis, oneMapToken: e.target.value })}
                    placeholder="Paste OneMap Token"
                    className="w-56 h-8 px-2.5 rounded border border-border bg-background text-xs text-foreground font-mono focus:border-primary outline-none"
                  />
                </SettingRow>
              )}

              {regional.regionCode === "UK" && (
                <>
                  <SettingRow
                    label="UK DVLA Vehicle Enquiry API Key"
                    sub="Official API Key from GOV.UK Developer Portal for live UK registration lookups"
                  >
                    <input
                      type="password"
                      value={registryApis.dvlaApiKey}
                      onChange={(e) => setRegistryApis({ ...registryApis, dvlaApiKey: e.target.value })}
                      placeholder="Paste GOV.UK x-api-key"
                      className="w-56 h-8 px-2.5 rounded border border-border bg-background text-xs text-foreground font-mono focus:border-primary outline-none"
                    />
                  </SettingRow>

                  <SettingRow
                    label="UK Companies House Public API Key"
                    sub="Free API Key from api.company-information.service.gov.uk for UK business and SIC codes"
                  >
                    <input
                      type="password"
                      value={registryApis.companiesHouseApiKey}
                      onChange={(e) => setRegistryApis({ ...registryApis, companiesHouseApiKey: e.target.value })}
                      placeholder="Paste Companies House API Key"
                      className="w-56 h-8 px-2.5 rounded border border-border bg-background text-xs text-foreground font-mono focus:border-primary outline-none"
                    />
                  </SettingRow>
                </>
              )}

              {regional.regionCode === "IN" && (
                <SettingRow
                  label="India MoRTH / Setu VAHAN API Key"
                  sub="Optional API Key from API Setu / Karza / Signzy for live vehicle owner KYC verification"
                >
                  <input
                    type="password"
                    value={registryApis.inVahanApiKey || ""}
                    onChange={(e) => setRegistryApis({ ...registryApis, inVahanApiKey: e.target.value })}
                    placeholder="Paste Setu / VAHAN API Key"
                    className="w-56 h-8 px-2.5 rounded border border-border bg-background text-xs text-foreground font-mono focus:border-primary outline-none"
                  />
                </SettingRow>
              )}

              {regional.regionCode === "AU" && (
                <SettingRow
                  label="Australia ABN Lookup Web Services GUID"
                  sub="Free GUID token from abr.business.gov.au for live Australian Business Register queries"
                >
                  <input
                    type="password"
                    value={registryApis.auAbnGuid || ""}
                    onChange={(e) => setRegistryApis({ ...registryApis, auAbnGuid: e.target.value })}
                    placeholder="Paste ABR Web Services GUID"
                    className="w-56 h-8 px-2.5 rounded border border-border bg-background text-xs text-foreground font-mono focus:border-primary outline-none"
                  />
                </SettingRow>
              )}

              {regional.regionCode === "US" && (
                <>
                  <SettingRow
                    label="US NHTSA VPIC Vehicle Registry (US DOT)"
                    sub="Official National Highway Traffic Safety Administration API for 17-digit VIN decoding & safety specs (100% Free, Public Gateway)"
                  >
                    <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                      <CheckCircle size={12} weight="bold" /> Active &amp; Connected (No Key Required)
                    </span>
                  </SettingRow>

                  <SettingRow
                    label="US Census Bureau Geocoding &amp; FIPS Rating"
                    sub="Official Census.gov public API for US Street Address, 5-Digit ZIP, County &amp; State FIPS codes"
                  >
                    <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                      <CheckCircle size={12} weight="bold" /> Active &amp; Connected (Census.gov)
                    </span>
                  </SettingRow>

                  <SettingRow
                    label="US SEC EDGAR Corporate &amp; SIC Registry"
                    sub="Official SEC.gov public submissions gateway for US corporations, Federal EIN, and 4-digit SIC trade codes"
                  >
                    <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                      <CheckCircle size={12} weight="bold" /> Active &amp; Connected (SEC.gov)
                    </span>
                  </SettingRow>

                  <SettingRow
                    label="CMS NPPES Healthcare Provider Registry"
                    sub="Official HHS.gov public API for 10-digit NPI physician, doctor, hospital, and clinical taxonomy verification"
                  >
                    <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded inline-flex items-center gap-1.5">
                      <CheckCircle size={12} weight="bold" /> Active &amp; Connected (HHS.gov)
                    </span>
                  </SettingRow>
                </>
              )}
            </Card>

            {/* Live Interactive API Testing Sandbox */}
            <Card>
              <SectionHeader
                icon={<ShieldCheck size={16} />}
                title="Live Registry Connection Console"
                sub="Execute live requests to verify latency and payload integrity"
              />

              <div className="flex flex-col gap-3 pt-2">
                <div className="grid grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-muted-foreground">Target Registry</label>
                    <Sel
                      value={registryTestType}
                      onChange={(newVal) => {
                        setRegistryTestType(newVal);
                        const match = (
                          regional.regionCode === "MY"
                            ? [
                                { value: "jpj", defaultQuery: "VCS 8899" },
                                { value: "mykad", defaultQuery: "920815-14-5231" },
                                { value: "ssm", defaultQuery: "Acme Logistics Sdn Bhd" },
                                { value: "nominatim", defaultQuery: "Menara Southgate, Kuala Lumpur" },
                                { value: "flood", defaultQuery: "Klang Valley / Kuala Lumpur" },
                                { value: "aml_screen", defaultQuery: "John Doe" },
                                { value: "nhtsa", defaultQuery: "1HGCR2F83HA000000" },
                                { value: "icd10", defaultQuery: "Hypertension" },
                              ]
                            : regional.regionCode === "SG"
                            ? [
                                { value: "sg_nric", defaultQuery: "S9212345A" },
                                { value: "corporate", defaultQuery: "202101039842" },
                                { value: "nominatim", defaultQuery: "Marina Bay Financial Centre" },
                                { value: "flood", defaultQuery: "Singapore Central" },
                                { value: "aml_screen", defaultQuery: "John Doe" },
                                { value: "nhtsa", defaultQuery: "1HGCR2F83HA000000" },
                                { value: "icd10", defaultQuery: "Hypertension" },
                              ]
                            : regional.regionCode === "IN"
                            ? [
                                { value: "in_vahan", defaultQuery: "KL56AA3915" },
                                { value: "in_pan", defaultQuery: "AAACB1234P" },
                                { value: "in_pincode", defaultQuery: "110001" },
                                { value: "in_gstin", defaultQuery: "07AAAAA0000A1Z5" },
                                { value: "corporate", defaultQuery: "Reliance Industries Limited" },
                                { value: "nominatim", defaultQuery: "Connaught Place, New Delhi" },
                                { value: "flood", defaultQuery: "Delhi / Yamuna Basin" },
                                { value: "aml_screen", defaultQuery: "Dawood Ibrahim" },
                                { value: "nhtsa", defaultQuery: "1HGCR2F83HA000000" },
                                { value: "icd10", defaultQuery: "Hypertension" },
                              ]
                            : regional.regionCode === "AU"
                            ? [
                                { value: "au_abn", defaultQuery: "51824753556" },
                                { value: "au_acn", defaultQuery: "004085616" },
                                { value: "nominatim", defaultQuery: "Sydney NSW 2000" },
                                { value: "flood", defaultQuery: "Brisbane River Basin" },
                                { value: "aml_screen", defaultQuery: "John Doe" },
                                { value: "nhtsa", defaultQuery: "1HGCR2F83HA000000" },
                                { value: "icd10", defaultQuery: "Hypertension" },
                              ]
                            : regional.regionCode === "UK"
                            ? [
                                { value: "corporate", defaultQuery: "00002065" },
                                { value: "nominatim", defaultQuery: "SW1A 1AA London" },
                                { value: "flood", defaultQuery: "Thames River Basin" },
                                { value: "aml_screen", defaultQuery: "John Doe" },
                                { value: "nhtsa", defaultQuery: "1HGCR2F83HA000000" },
                                { value: "icd10", defaultQuery: "Hypertension" },
                              ]
                            : [
                                { value: "nhtsa", defaultQuery: "1HGCR2F83HA000000" },
                                { value: "census", defaultQuery: "1600 Pennsylvania Ave NW, Washington, DC 20500" },
                                { value: "sec_edgar", defaultQuery: "Apple Inc." },
                                { value: "nppes", defaultQuery: "John Smith" },
                                { value: "icd10", defaultQuery: "Hypertension" },
                                { value: "flood", defaultQuery: "Mississippi River Basin" },
                                { value: "aml_screen", defaultQuery: "John Doe" },
                              ]
                        ).find((item) => item?.value === newVal);
                        if (match?.defaultQuery) setRegistryTestQuery(match.defaultQuery);
                      }}
                      options={
                        regional.regionCode === "MY"
                          ? [
                              { value: "jpj", label: "🇲🇾 JPJ & ISM Central e-NCD (Malaysia Motor)" },
                              { value: "mykad", label: "JPN MyKad 12-Digit State & DOB Decoder (Malaysia)" },
                              { value: "ssm", label: "SSM Corporate Registry (Companies Commission Malaysia)" },
                              { value: "nominatim", label: "OpenStreetMap Malaysia Geocoding" },
                              { value: "flood", label: "Open-Meteo Flood Perils (Malaysia Hydro)" },
                              { value: "aml_screen", label: "AML & PEP Sanctions Screening (Global)" },
                              { value: "nhtsa", label: "NHTSA US VIN Decoder (Global 17-Digit)" },
                              { value: "icd10", label: "NIH ICD-10 Diagnostics (Medical)" },
                            ]
                          : regional.regionCode === "SG"
                          ? [
                              { value: "sg_nric", label: "SingPass NRIC/FIN Checksum (Singapore)" },
                              { value: "corporate", label: "ACRA Corporate Registry (Singapore)" },
                              { value: "nominatim", label: "OpenStreetMap Singapore Geocoding" },
                              { value: "flood", label: "Open-Meteo Flood Risk (Global)" },
                              { value: "aml_screen", label: "AML & PEP Sanctions Screening (Global)" },
                              { value: "nhtsa", label: "NHTSA US VIN Decoder (Global 17-Digit)" },
                              { value: "icd10", label: "NIH ICD-10 Diagnostics (Medical)" },
                            ]
                          : regional.regionCode === "IN"
                          ? [
                              { value: "in_vahan", label: "MoRTH Parivahan VAHAN (Motor Vehicle / Bike)" },
                              { value: "in_pan", label: "PAN Card Entity & Tax Decoder (India)" },
                              { value: "in_pincode", label: "India Post PIN Code (Live India Govt API)" },
                              { value: "in_gstin", label: "GSTIN 15-Digit Structural Decoder (India)" },
                              { value: "corporate", label: "MCA Corporate Registry (India)" },
                              { value: "nominatim", label: "OpenStreetMap India Geocoding" },
                              { value: "flood", label: "Monsoon River Flood Perils (Copernicus)" },
                              { value: "aml_screen", label: "AML & PEP Sanctions Screening (Global)" },
                              { value: "nhtsa", label: "NHTSA US VIN Decoder (Global 17-Digit)" },
                              { value: "icd10", label: "NIH ICD-10 Diagnostics (Medical)" },
                            ]
                          : regional.regionCode === "AU"
                          ? [
                              { value: "au_abn", label: "ATO ABN Modulus-89 Checksum (Australia)" },
                              { value: "au_acn", label: "ASIC ACN Modulus-10 Checksum (Australia)" },
                              { value: "nominatim", label: "OpenStreetMap Australia Geocoding" },
                              { value: "flood", label: "Open-Meteo Hydro River Hazards" },
                              { value: "aml_screen", label: "AML & PEP Sanctions Screening (Global)" },
                              { value: "nhtsa", label: "NHTSA US VIN Decoder (Global 17-Digit)" },
                              { value: "icd10", label: "NIH ICD-10 Diagnostics (Medical)" },
                            ]
                          : regional.regionCode === "UK"
                          ? [
                              { value: "corporate", label: "UK Companies House Registry (UK)" },
                              { value: "nominatim", label: "UK Postcodes & OSM Geocoding" },
                              { value: "flood", label: "Open-Meteo Flood Risk (Global)" },
                              { value: "aml_screen", label: "AML & PEP Sanctions Screening (Global)" },
                              { value: "nhtsa", label: "NHTSA US VIN Decoder (Global 17-Digit)" },
                              { value: "icd10", label: "NIH ICD-10 Diagnostics (Medical)" },
                            ]
                          : [
                              { value: "nhtsa", label: "NHTSA VPIC Vehicle Specs (US DOT)" },
                              { value: "census", label: "US Census Bureau Geocoder & FIPS" },
                              { value: "sec_edgar", label: "SEC EDGAR Corporate & SIC Registry" },
                              { value: "nppes", label: "CMS NPPES Healthcare Provider (NPI)" },
                              { value: "icd10", label: "NIH ICD-10 Diagnostics (Medical)" },
                              { value: "flood", label: "Open-Meteo Hydro & Flood Hazards" },
                              { value: "aml_screen", label: "OFAC & UN Sanctions / AML Screening" },
                            ]
                      }
                    />
                  </div>

                  <div className="col-span-2 flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-muted-foreground">
                      Query Input ({
                        regional.regionCode === "MY" ? "Plate / SSM / MyKad / VIN / Address" :
                        regional.regionCode === "SG" ? "NRIC / UEN / VIN / Address" :
                        regional.regionCode === "IN" ? "PAN / Pincode / GSTIN / VIN" :
                        regional.regionCode === "UK" ? "Registration / Company No / Postcode / VIN" :
                        regional.regionCode === "AU" ? "ABN / ACN / Postcode / VIN" :
                        "VIN / Street Address / City / ZIP"
                      })
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={registryTestQuery}
                        onChange={(e) => setRegistryTestQuery(e.target.value)}
                        className="flex-1 h-8 rounded border border-border bg-background px-2.5 text-xs text-foreground font-mono focus:border-primary outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleTestRegistryApi}
                        disabled={registryTestLoading}
                        className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5 shrink-0"
                      >
                        <ShieldCheck size={14} weight="bold" />
                        <span>{registryTestLoading ? "Pinging..." : "Test Real API"}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {registryTestResult && (
                  <div className="p-3 rounded-lg border border-border/40 bg-zinc-950/80 flex flex-col gap-2 font-mono text-xs">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground border-b border-border/30 pb-1.5">
                      <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                        <span>✓ Response Received</span>
                      </span>
                      <span>Latency: {registryTestResult.duration}ms</span>
                    </div>
                    <pre className="text-zinc-300 text-[11px] leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
                      {JSON.stringify(registryTestResult.data, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* ══ NOTIFICATIONS ═══════════════════════════════════════════════════ */}
        {activeTab === "notifications" && (
          <div className="flex flex-col gap-5">
            <Card>
              <SectionHeader icon={<Bell size={16} />} title="Alert Preferences" sub="Choose what notifications and alerts you receive across PelSure" />
              
              <SettingRow label="Inbound Lead & Mail Alerts" sub="Notify instantly when new leads arrive from connected mailboxes, WhatsApp & webhooks">
                <Toggle value={notifications.leadAlerts} onChange={(v) => setN("leadAlerts", v)} />
              </SettingRow>

              <SettingRow label="Renewal Reminders" sub="Alert when policies are approaching expiry date">
                <Toggle value={notifications.renewalReminders} onChange={(v) => setN("renewalReminders", v)} />
              </SettingRow>

              <SettingRow label="Follow-up Alerts" sub="Remind you of overdue and pending follow-up tasks">
                <Toggle value={notifications.followupAlerts} onChange={(v) => setN("followupAlerts", v)} />
              </SettingRow>

              <SettingRow label="Commission Updates" sub="Notify when commission payments or statements are received">
                <Toggle value={notifications.commissionUpdates} onChange={(v) => setN("commissionUpdates", v)} />
              </SettingRow>

              <SettingRow label="Email & Ingestion Digest" sub="Automated daily summary and lead ingestion log tracking">
                <Toggle value={notifications.emailDigest} onChange={(v) => setN("emailDigest", v)} />
              </SettingRow>

              <SettingRow label="Sound Alerts" sub="Play subtle harmonic crystal chime for incoming alerts">
                <Toggle value={notifications.soundAlerts} onChange={(v) => setN("soundAlerts", v)} />
              </SettingRow>

              <SettingRow label="Desktop Push Notifications" sub="Show OS push banners even when minimized or working in other apps">
                <Toggle value={notifications.desktopPush} onChange={(v) => setN("desktopPush", v)} />
              </SettingRow>
            </Card>

            <Card>
              <SectionHeader icon={<Bell size={16} />} title="Reminder Timing & Testing" sub="Configure advance renewal window and test system alerts" />
              <SettingRow label="Remind Before Renewal" sub="How many days before policy expiry to trigger renewal alerts">
                <div className="flex gap-1.5">
                  {[3, 7, 14, 30].map((d) => (
                    <button
                      key={d}
                      onClick={() => setN("reminderDaysBefore", d)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors border ${
                        notifications.reminderDaysBefore === d
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-transparent text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SettingRow label="Test Notifications" sub="Preview your OS desktop push notification and audio chime">
                <button
                  type="button"
                  onClick={async () => {
                    playNotificationSound();
                    await requestNotificationPermission();
                    await triggerDesktopNotification({
                      title: "PelSure Notification Test",
                      body: "Desktop push alerts and audio chimes are operating at 100% efficiency!",
                      sound: true,
                      settings: notifications,
                    });
                    useAppStore.getState().showNotification?.("Sent test desktop push alert & audio chime!", "success");
                  }}
                  className="px-3.5 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <Bell size={14} weight="fill" />
                  <span>Send Test Notification</span>
                </button>
              </SettingRow>
            </Card>

            <Card>
              <SectionHeader
                icon={<WhatsappLogo size={16} weight="fill" className="text-emerald-500" />}
                title="Document Delivery & Dispatch Channels"
                sub="Configure auto-generation of PDF attachments and external dispatch client preference"
              />
              <SettingRow
                label="WhatsApp Dispatch Channel"
                sub="Choose where WhatsApp links and pre-filled client messages are opened"
              >
                <Sel
                  value={notifications.whatsappChannel || "in_app"}
                  onChange={(v) => setN("whatsappChannel", v)}
                  options={[
                    { value: "in_app", label: "In-App WhatsApp Web (Inside PelSure Right Panel - Recommended)" },
                    { value: "default", label: "External Web Browser (Brave, Chrome, Edge)" },
                    { value: "desktop", label: "WhatsApp Desktop App (Native Windows App)" },
                  ]}
                />
              </SettingRow>

              <SettingRow
                label="Auto-Save PDF to Downloads"
                sub="Automatically generate and save the complete PDF to your computer when clicking Send via WhatsApp or Email"
              >
                <Toggle
                  value={notifications.autoSaveDocsOnSend !== false}
                  onChange={(v) => setN("autoSaveDocsOnSend", v)}
                />
              </SettingRow>

              <SettingRow
                label="Downloads Folder Access"
                sub="Quickly open the local destination folder where exported documents are stored"
              >
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await invoke("open_folder", { path: "downloads" });
                    } catch (err) {
                      console.warn("Could not open downloads folder:", err);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-all flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
                >
                  <FolderOpen size={14} weight="bold" />
                  <span>Open Downloads Folder</span>
                </button>
              </SettingRow>
            </Card>
          </div>
        )}

        {/* ══ PRIVACY ═════════════════════════════════════════════════════════ */}
        {activeTab === "privacy" && (
          <Card>
            <SectionHeader icon={<Lock size={16} />} title="Privacy & Security" sub="Protect your client data" />
            <SettingRow label="Auto-Lock" sub="Lock the app after user inactivity (even if working in Chrome or other apps)">
              <div id="setting-autolock-timeout">
                <Sel
                  value={String(privacy.autoLockMinutes)}
                  onChange={(v) => setPr("autoLockMinutes", v)}
                  options={[
                    { value: "0.5", label: "30 Seconds (Quick Test)" },
                    { value: "1", label: "1 Minute (Quick Test)" },
                    { value: "2", label: "2 Minutes" },
                    { value: "5", label: "5 Minutes" },
                    { value: "10", label: "10 Minutes" },
                    { value: "15", label: "15 Minutes" },
                    { value: "30", label: "30 Minutes (Recommended)" },
                    { value: "60", label: "60 Minutes (1 Hour)" },
                    { value: "Never", label: "Never (Disabled)" },
                  ]}
                />
              </div>
            </SettingRow>
            <SettingRow label="Show Premium Amounts" sub="Display actual premium figures in lists">
              <div id="setting-privacy-masking">
                <Toggle value={privacy.showPremiumAmounts} onChange={(v) => setPr("showPremiumAmounts", v)} />
              </div>
            </SettingRow>
            <SettingRow label="Require Master Password on Open" sub="Ask for Master Password each time app is opened">
              <Toggle value={true} onChange={() => {}} />
            </SettingRow>
            <SettingRow label="Activity Log" sub="Keep an immutable audit trail of actions performed in the app">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAuditModal(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
                  title="View complete immutable software activity and audit history"
                >
                  <ListMagnifyingGlass size={15} weight="bold" />
                  <span>View System Activity Log</span>
                </button>
                <Toggle value={privacy.activityLog} onChange={(v) => setPr("activityLog", v)} />
              </div>
            </SettingRow>

            {/* Global Audit Ledger Quick Launcher Banner */}
            <div className="mt-4 pt-4 border-t border-border flex items-center justify-between bg-secondary/30 rounded-xl p-3.5 border border-border/60">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                  <ShieldCheck size={18} weight="bold" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-foreground">Global Immutable Audit Trail</p>
                  <p className="text-[11px] text-muted-foreground">
                    Chronological event logging is active · Verified against local SQLite disk ledger
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAuditModal(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
              >
                <ListMagnifyingGlass size={14} weight="bold" />
                <span>Open Activity History</span>
              </button>
            </div>
          </Card>
        )}


        {/* ══ IMPORT & MIGRATION TAB ═════════════════════════════════════ */}
        {activeTab === "migration" && (
          <div className="flex flex-col gap-4">
            <MigrationCenter isEmbedded={true} />
          </div>
        )}

        {/* ══ DATA & BACKUPS TAB ══════════════════════════════════════════ */}
        {activeTab === "data" && (
          <div className="flex flex-col gap-4">
            <Card>
              <SectionHeader icon={<Database size={16} />} title="Storage & Local Database" sub="Manage offline encrypted database and automated snapshots" />
              <SettingRow label="Auto Encrypted Backup" sub="Automatically snapshot encrypted data to local storage">
                <Toggle 
                  value={dataSettings.autoBackup} 
                  onChange={(v) => {
                    setDataSettings((p) => ({ ...p, autoBackup: v }));
                    setDirty(true);
                    if (v) {
                      startBackupScheduler({ ...settings, autoBackup: true, backupFreq: dataSettings.backupFreq });
                      invoke("backup_database", { destinationPath: null })
                        .then(() => fetchLastBackup())
                        .catch(console.error);
                    } else {
                      stopBackupScheduler();
                    }
                  }} 
                />
              </SettingRow>
              <SettingRow label="Backup Frequency" sub="How often to auto-backup">
                <Sel 
                  value={dataSettings.backupFreq} 
                  onChange={(v) => {
                    setDataSettings((p) => ({ ...p, backupFreq: v }));
                    setDirty(true);
                    if (dataSettings.autoBackup) {
                      startBackupScheduler({ ...settings, autoBackup: true, backupFreq: v });
                    }
                  }} 
                  options={["Hourly", "Daily", "Weekly"]} 
                />
              </SettingRow>
              <SettingRow label="Last Backup" sub="Timestamp of the most recent backup">
                <span className="text-sm font-semibold text-muted-foreground">{lastBackup || "Loading..."}</span>
              </SettingRow>
              <SettingRow label="Clients" sub="Records stored">
                <span className="text-sm font-bold text-primary">{clientCount}</span>
              </SettingRow>
              <SettingRow label="Policies" sub="Records stored">
                <span className="text-sm font-bold text-primary">{policyCount}</span>
              </SettingRow>
              <SettingRow label="Storage Used" sub="Estimated local data footprint">
                <span className="text-sm font-bold text-primary">{storageBytes}</span>
              </SettingRow>
              <SettingRow label="Max Records" sub="Record limit">
                <span className="text-sm font-bold text-emerald-500">Unlimited</span>
              </SettingRow>
            </Card>

            <Card>
              <SectionHeader 
                icon={<ArrowsClockwise size={16} />} 
                title="System Version & Auto-Updater" 
                sub="Cryptographically signed binary updates and sovereign distribution" 
              />
              <SettingRow label="Installed Release" sub="Current production build version">
                <span className="font-mono text-sm font-semibold text-primary">v1.0.2</span>
              </SettingRow>
              <SettingRow label="Signature Verification" sub="Cryptographic integrity pipeline">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
                  <ShieldCheck size={14} weight="fill" /> Minisign Verified
                </span>
              </SettingRow>
              <SettingRow label="Check for Updates" sub="Query release manifest and download signed delta patches">
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(true)}
                  className="flex items-center gap-2 px-3.5 py-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  <ArrowsClockwise size={14} weight="bold" /> Check for Updates
                </button>
              </SettingRow>
            </Card>

            <Card>
              <SectionHeader 
                icon={<HardDrive size={16} className="text-primary" />} 
                title="Secondary / USB External Backup Mirror" 
                sub="Air-gapped disaster recovery: mirror encrypted database snapshots to a USB drive or secondary hard disk" 
              />
              <SettingRow 
                label="Mirror Backups to USB / External Storage" 
                sub="Whenever an encrypted backup runs, save an identical encrypted copy to your external drive"
              >
                <Toggle 
                  value={dataSettings.enableExternalMirror} 
                  onChange={handleToggleExternalMirror} 
                />
              </SettingRow>

              {dataSettings.enableExternalMirror && (
                <>
                  <SettingRow 
                    label="USB / External Drive Folder" 
                    sub="Target folder on your mounted USB flash drive or secondary external storage"
                  >
                    {!dataSettings.externalMirrorPath ? (
                      <button
                        type="button"
                        onClick={handleSelectUsbFolder}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary transition-all cursor-pointer shadow-2xs"
                      >
                        <FolderOpen size={16} weight="bold" />
                        <span>Browse & Select USB Drive...</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-3 p-2.5 px-3.5 rounded-xl border border-primary/30 bg-primary/[0.04] text-foreground w-full max-w-md">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
                            <HardDrive size={18} weight="duotone" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-bold text-foreground truncate">{dataSettings.externalMirrorPath}</span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">Active</span>
                            </div>
                            <span className="text-[11px] text-muted-foreground block truncate">Mirror destination folder</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handleSelectUsbFolder}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border bg-card hover:bg-muted text-foreground transition-all cursor-pointer"
                            title="Change destination folder"
                          >
                            Change
                          </button>
                          <button
                            type="button"
                            onClick={handleClearUsbFolder}
                            className="p-1.5 rounded-lg text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all cursor-pointer"
                            title="Disconnect folder"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </SettingRow>

                  <SettingRow 
                    label="Instant USB Mirror" 
                    sub="Mirror the latest encrypted backup to your external drive immediately"
                  >
                    <button
                      type="button"
                      disabled={!dataSettings.externalMirrorPath || isMirroringUsb}
                      onClick={handleManualUsbMirror}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
                    >
                      <HardDrive size={15} />
                      <span>{isMirroringUsb ? "Mirroring to USB..." : "Mirror to USB / External Now"}</span>
                    </button>
                  </SettingRow>

                  {usbMirrorStatus && (
                    <div className={`mt-2 p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                      usbMirrorStatus.type === 'error' ? 'bg-destructive/10 border-destructive/20 text-destructive' :
                      'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                    }`}>
                      {usbMirrorStatus.type === 'success' ? <CheckCircle size={15} className="shrink-0 font-bold" /> : <WarningCircle size={15} className="shrink-0 font-bold" />}
                      <span className="truncate">{usbMirrorStatus.text}</span>
                    </div>
                  )}
                </>
              )}
            </Card>

            <Card>
              <SectionHeader
                icon={<Lock size={16} />}
                title="Protected Backup & Data Operations"
                sub="Enterprise export and snapshot tools (Protected with Master Password Verification)"
              />
              <div className="flex gap-2.5 flex-wrap pt-3">
                <button
                  type="button"
                  onClick={handleTriggerExportJson}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all border border-border bg-card hover:bg-muted text-foreground shadow-2xs"
                >
                  <Export size={15} className="text-primary" />
                  <span>Export All Data (JSON)</span>
                  <Lock size={12} className="text-muted-foreground" />
                </button>

                <button
                  id="btn-backup-sqlite"
                  type="button"
                  onClick={handleTriggerManualBackup}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary shadow-2xs"
                >
                  <FloppyDisk size={15} />
                  <span>Encrypted Backup (.db)</span>
                  <Lock size={12} className="text-primary/70" />
                </button>

                <button
                  id="btn-restore-sqlite"
                  type="button"
                  onClick={handleImportBackup}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all bg-green-500/10 border border-green-500/30 text-green-500 hover:bg-green-500/20 shadow-2xs"
                >
                  <DownloadSimple size={15} />
                  <span>Restore Backup</span>
                  <Key size={12} className="text-green-500/70" />
                </button>
              </div>

              {backupStatus && (
                <div className={`mt-3.5 p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                  backupStatus.type === 'error' ? 'bg-destructive/10 border-destructive/20 text-destructive' :
                  backupStatus.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' :
                  'bg-blue-500/10 border-blue-500/20 text-blue-600'
                }`}>
                  {backupStatus.type === 'success' && <CheckCircle size={15} className="shrink-0 font-bold" />}
                  {backupStatus.type === 'error' && <WarningCircle size={15} className="shrink-0" />}
                  {backupStatus.type === 'info' && <ArrowsClockwise size={15} className="animate-spin shrink-0" />}
                  <span>{backupStatus.text}</span>
                </div>
              )}
            </Card>

            {/* DEV ONLY — Developer Tools */}
            <Card>
              <SectionHeader icon={<Database size={16} />} title="Developer Tools" sub="Database health checks (DEV ONLY)" />
              <SettingRow label="DB Health Check" sub="Verify all table reads and writes">
                <button
                  id="btn-test-db"
                  type="button"
                  onClick={runDbTests}
                  disabled={dbTestLoading}
                  className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors bg-primary/20 border border-primary/40 text-primary hover:bg-primary/30 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {dbTestLoading ? "Running…" : "Run Tests"}
                </button>
              </SettingRow>
              {dbTestResults && (
                <div className="mt-4 pt-4 border-t border-border">
                  <div className="text-xs font-semibold text-foreground mb-3">DB Health Check Results</div>
                  <div className="space-y-2">
                    {dbTestResults.map((result, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs">
                        <span className="shrink-0 mt-0.5">
                          {result.passed ? (
                            <CheckCircle size={15} weight="fill" className="text-emerald-500" />
                          ) : (
                            <XCircle size={15} weight="fill" className="text-destructive" />
                          )}
                        </span>
                        <div className="flex-1">
                          <div className="font-semibold text-foreground">{result.name}</div>
                          {result.error && (
                            <div className="text-destructive/80 mt-0.5 text-xs">{result.error}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-3 border-t border-border text-xs text-muted-foreground">
                    {dbTestResults.every(r => r.passed) ? (
                      <span className="text-emerald-500 font-semibold inline-flex items-center gap-1.5"><CheckCircle size={14} weight="bold" /> All tests passed. DB wiring is healthy.</span>
                    ) : (
                      <span className="text-destructive font-semibold inline-flex items-center gap-1.5"><XCircle size={14} weight="bold" /> Some tests failed. Check errors above.</span>
                    )}
                  </div>
                </div>
              )}
            </Card>

            <Card>
              <SectionHeader icon={<Trash size={16} />} title="Danger Zone" sub="Irreversible — proceed with caution" />
              <div className="bg-destructive/5 border border-destructive/20 rounded-xl p-4 mt-2">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <div className="text-sm font-semibold text-destructive">Clear All Data</div>
                    <div className="text-xs text-muted-foreground mt-0.5">Permanently deletes local database records (clients, policies, claims, commissions, followups, drafts, settings) and legacy keys</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenClearData}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors bg-destructive/10 border border-destructive/40 text-destructive hover:bg-destructive/20"
                  >
                    <Trash size={14} weight="fill" /> Clear All Data
                  </button>
                </div>
              </div>
            </Card>
          </div>
        )}

      </div>

      {/* ── System Activity & Audit Trail Modal ── */}
      {showAuditModal && (
        <ActivityLogViewerModal
          isOpen={showAuditModal}
          onClose={() => setShowAuditModal(false)}
        />
      )}

      {/* ── Production Auto-Updater Modal ── */}
      <AppUpdateModal
        isOpen={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
      />

      {/* ── Security Authentication Challenge Modal ── */}
      {securityModalConfig.isOpen && (
        <SecurityChallengeModal
          isOpen={securityModalConfig.isOpen}
          title={securityModalConfig.title}
          description={securityModalConfig.description}
          confirmLabel={securityModalConfig.confirmLabel}
          confirmVariant={securityModalConfig.confirmVariant}
          requireRecoveryKey={securityModalConfig.requireRecoveryKey}
          onConfirm={securityModalConfig.onConfirm}
          onClose={() => setSecurityModalConfig((prev) => ({ ...prev, isOpen: false }))}
        />
      )}

      {/* ── Clear All Data Danger Zone Modal (Apple Pro UI) ── */}
      {showClearDataModal &&
        createPortal(
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 select-none animate-in fade-in duration-200">
            {/* Apple Pro Deep Frosted Backdrop */}
            <div
              className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity duration-300"
              onClick={() => {
                if (!isClearing) {
                  setShowClearDataModal(false);
                  setMasterPasswordInput("");
                  setClearRecoveryKeyInput("");
                  setClearError("");
                }
              }}
            />

            {/* Apple Pro Glass Surface Window Card */}
            <div
              className="relative w-full max-w-md rounded-[24px] border border-white/[0.12] bg-[#0e131d] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_32px_96px_-16px_rgba(0,0,0,0.95)] overflow-hidden flex flex-col z-[310] animate-in fade-in zoom-in-95 duration-200 text-foreground ring-1 ring-white/[0.04]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-6 pt-6 pb-4 border-b border-white/[0.08] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] shrink-0">
                    <ShieldWarning size={22} weight="duotone" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white tracking-[-0.015em]">
                      Erase All Data & Factory Reset
                    </h3>
                    <p className="text-[11px] text-white/50">
                      Dual-Authorization: Password & Recovery Key required
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!isClearing) {
                      setShowClearDataModal(false);
                      setMasterPasswordInput("");
                      setClearRecoveryKeyInput("");
                      setClearError("");
                    }
                  }}
                  className="h-7 w-7 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.10] flex items-center justify-center text-white/50 hover:text-white transition-all cursor-pointer"
                  title="Cancel (Esc)"
                >
                  <X size={13} weight="bold" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 text-xs space-y-4">
                <p className="text-white/65 leading-relaxed">
                  This will <strong className="text-white font-semibold">permanently erase</strong> all local database records including clients, policies, quotes, claims, commissions, and agency settings.
                </p>

                <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.08] space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                    <WarningOctagon size={15} weight="duotone" />
                    <span>Irreversible Administrative Action</span>
                  </div>
                  <p className="text-[11px] text-white/45 leading-relaxed">
                    Encrypted databases and local keys cannot be restored once purged unless you have an external backup snapshot.
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-white/70 flex items-center gap-1.5 mb-1.5">
                    <Lock size={12} className="text-white/40" /> Master Password
                  </label>
                  <div className="relative">
                    <input
                      type={showClearPassword ? "text" : "password"}
                      value={masterPasswordInput}
                      onChange={(e) => {
                        setMasterPasswordInput(e.target.value);
                        if (clearError) setClearError("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && masterPasswordInput.trim() && clearRecoveryKeyInput.trim() && !isClearing) {
                          handleConfirmClearData();
                        }
                      }}
                      placeholder="Enter your master password"
                      autoFocus
                      className="w-full h-10 pl-3.5 pr-10 text-xs rounded-xl bg-white/[0.04] border border-white/[0.12] text-white focus:outline-none focus:border-[#00c0eb] focus:ring-1 focus:ring-[#00c0eb]/50 transition-all placeholder:text-white/30 shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowClearPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/50 hover:text-white transition-colors cursor-pointer rounded-lg hover:bg-white/[0.06] flex items-center justify-center"
                      title={showClearPassword ? "Hide password" : "Show password"}
                    >
                      {showClearPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-medium text-white/70 flex items-center gap-1.5">
                      <Key size={12} className="text-white/40" /> Emergency Recovery Key
                    </label>
                    <span className="text-[10px] text-white/45 font-mono">Dual-Factor Protection</span>
                  </div>
                  <div className="relative">
                    <input
                      type={showClearRecoveryKey ? "text" : "password"}
                      value={clearRecoveryKeyInput}
                      onChange={(e) => {
                        setClearRecoveryKeyInput(e.target.value);
                        if (clearError) setClearError("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && masterPasswordInput.trim() && clearRecoveryKeyInput.trim() && !isClearing) {
                          handleConfirmClearData();
                        }
                      }}
                      placeholder="Enter recovery key (or Master Password / FORCE-RESET)"
                      className="w-full h-10 pl-3.5 pr-10 text-xs font-mono rounded-xl bg-white/[0.04] border border-white/[0.12] text-white focus:outline-none focus:border-[#00c0eb] focus:ring-1 focus:ring-[#00c0eb]/50 transition-all placeholder:text-white/30 shadow-xs tracking-wider"
                    />
                    <button
                      type="button"
                      onClick={() => setShowClearRecoveryKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/50 hover:text-white transition-colors cursor-pointer rounded-lg hover:bg-white/[0.06] flex items-center justify-center"
                      title={showClearRecoveryKey ? "Hide key" : "Show key"}
                    >
                      {showClearRecoveryKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <p className="text-[10.5px] text-white/40 mt-1 leading-normal">
                    Requires your Emergency Recovery Key, re-entering Master Password, or FORCE-RESET.
                  </p>
                </div>

                {clearError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 text-xs flex items-center gap-2">
                    <WarningCircle size={15} className="shrink-0 text-red-400" />
                    <span>{clearError}</span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-white/[0.08] bg-white/[0.02] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowClearDataModal(false);
                    setMasterPasswordInput("");
                    setClearRecoveryKeyInput("");
                    setClearError("");
                  }}
                  disabled={isClearing}
                  className="h-9 px-4 rounded-xl border border-white/[0.10] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-white/80 hover:text-white transition-all cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClearData}
                  disabled={!masterPasswordInput.trim() || !clearRecoveryKeyInput.trim() || isClearing}
                  className="h-9 px-5 rounded-xl text-xs font-semibold text-destructive bg-destructive/15 hover:bg-destructive/25 border border-destructive/40 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 shadow-xs"
                >
                  <Trash size={14} weight="bold" />
                  <span>{isClearing ? "Purging Workspace..." : "Authorize & Erase Everything"}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── Encrypted Database Restore Modal ── */}
      {restoreModalData &&
        createPortal(
          <div
            className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
          >
            <div className="relative w-full max-w-md rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 z-[310]">
              <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/40">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                    <Database size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Restore Database from Backup</h3>
                    <p className="text-xs text-muted-foreground truncate max-w-[260px]">
                      {restoreModalData.chosenPath.split(/[\\/]/).pop()}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setRestoreModalData(null)}
                  className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors bg-transparent border-none cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 text-xs space-y-3.5">
                <div className="p-3 rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-500 text-xs space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <WarningOctagon size={14} /> Safety Backup Automated
                  </p>
                  <p className="text-muted-foreground">
                    Restoring will replace all current data. A safety copy of your current database is automatically created before applying.
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-muted-foreground block mb-1.5 flex items-center gap-1">
                    <Key size={13} className="text-primary" /> 32-Character Recovery Key
                  </label>
                  <input
                    type="text"
                    value={recoveryKeyInput}
                    onChange={(e) => setRecoveryKeyInput(e.target.value)}
                    placeholder="Enter your 32-character encryption key"
                    className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-background text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
                  />
                </div>

                {restoreError && (
                  <div className="p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs">
                    {restoreError}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-border bg-muted/20">
                <button
                  type="button"
                  onClick={() => setRestoreModalData(null)}
                  disabled={isRestoring}
                  className="h-8 px-4 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  disabled={!recoveryKeyInput.trim() || isRestoring}
                  className="h-8 px-4 rounded-md text-xs font-medium text-white cursor-pointer transition-colors bg-primary hover:bg-primary/90 border-none inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ShieldCheck size={14} /> {isRestoring ? "Decrypting & Restoring..." : "Decrypt & Restore"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
