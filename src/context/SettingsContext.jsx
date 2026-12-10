import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { dbGetSettings, dbSaveSettings } from "../db/queries.ts";
import { REGION_PRESETS } from "../config/regionPresets.js";
import { formatCurrency as baseFormatCurrency } from "../utils/formatCurrency.js";
import { getDefaultCertificatePrefix, isDefaultCertificatePrefix } from "../lib/numbering.js";
import { showToast } from "../utils/showToast.js";

// Preserve context across Vite HMR Fast Refresh reloads so Provider/Consumer pairing never breaks
const SettingsContext =
  typeof window !== "undefined" && (window.__PELSURE_SETTINGS_CTX__ || window.__PELSURE_SETTINGS_CTX__)
    ? (window.__PELSURE_SETTINGS_CTX__ || window.__PELSURE_SETTINGS_CTX__)
    : createContext(null);

if (typeof window !== "undefined") {
  window.__PELSURE_SETTINGS_CTX__ = SettingsContext;
  window.__PELSURE_SETTINGS_CTX__ = SettingsContext;
}
const STORAGE_KEY = "pelsure_settings";
const LEGACY_STORAGE_KEY = "pelsure_settings";

const DEFAULT_GENERAL_SETTINGS = {
  brokerName: "",
  agencyName: "",
  email: "",
  phone: "",
  avatar: "",
  profile: {},
  theme: "dark",
  accentColor: "#00C0EB",
  fontSize: "large",
  sidebarCompact: false,
  animationsEnabled: true,
  timezone: "Asia/Kuala_Lumpur",
  language: "English",
  renewalReminders: true,
  followupAlerts: true,
  commissionUpdates: true,
  leadAlerts: true,
  emailDigest: true,
  soundAlerts: false,
  desktopPush: true,
  reminderDaysBefore: 7,
  autoLockMinutes: 30,
  showPremiumAmounts: true,
  requirePinOnOpen: false,
  activityLog: true,
  autoBackup: true,
  backupFreq: "Daily",
  enableExternalMirror: false,
  externalMirrorPath: "",
  whatsappChannel: "in_app", // "in_app" | "default" | "desktop"
  autoSaveDocsOnSend: true,
  customFieldDefinitions: [],
  customSections: [],
  customFieldTemplates: [],
  // Commission rules stored here to keep UI-driven defaults and persistence
  commissionRules: {
    defaultRates: {
      motorVehicle: 0.10,
      motorcycle: 0.10,
      dwellingFire: 0.15,
      commercial: 0.15,
      generic: 0.10,
    },
    insurerOverrides: [],
    taxLabel: "SST",
    taxRate: 0.08,
    commissionCalculatedOn: "grossPremium",
    expectedReceiveDays: 30,
    allowClientOverride: true,
  },
};

const DEFAULT_DOCUMENT_NUMBERING_SERIES = {
  prefix: "",
  suffix: "",
  startingNumber: 1,
  nextNumber: 1,
  paddingLength: 4,
  resetRule: "Never",
  includeYear: true,
  includeMonth: false,
  includeRegionCode: true,
};

const DEFAULT_DOCUMENT_NUMBERING_SETTINGS = {
  lead: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "LD" },
  policy: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "POL" },
  quote: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "QUO" },
  proforma: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "EST" },
  certificate: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "CN" },
  claim: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "CLM" },
  invoice: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "INV" },
  closingStatement: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "CS" },
  receipt: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "RCT" },
  client: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "CLI" },
  journal: { ...DEFAULT_DOCUMENT_NUMBERING_SERIES, prefix: "JRN", includeRegionCode: false },
};

const DEFAULT_DOC_INTEL_SETTINGS = {
  detectedTier: "lightweight",
  selectedTier: "lightweight",
  tierProfiles: {
    lightweight: { primaryModel: null, fallbackModel: null, timeoutMs: 15000 },
    balanced: { primaryModel: null, fallbackModel: null, timeoutMs: 60000 },
    bestQuality: { primaryModel: null, fallbackModel: null, timeoutMs: 120000 }
  }
};

const DEFAULT_REGION_CODE = "MY";

const FONT_SIZE_MAP = {
  small: "13.5px",
  medium: "14.5px",
  large: "16px",
  xlarge: "18px",
};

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

function applyToDom(settings) {
  const root = document.documentElement;
  root.classList.toggle("dark", settings.theme !== "light");
  if (settings.accentColor) {
    const hex = settings.accentColor.startsWith("#") ? settings.accentColor : `#${settings.accentColor}`;
    const hsl = hexToHsl(hex);
    root.style.setProperty("--primary", hsl);
    root.style.setProperty("--ring", hsl);
    root.style.setProperty("--sidebar-primary", hsl);
    root.style.setProperty("--sidebar-accent", hsl);
    root.style.setProperty("--sidebar-ring", hsl);
    root.style.setProperty("--accent", hsl);
  }
  root.style.fontSize = FONT_SIZE_MAP[settings.fontSize] ?? "16px";
  root.classList.toggle("sidebar-compact", !!settings.sidebarCompact);
  
  if (settings.animationsEnabled === false) {
    root.classList.add("disable-animations");
  } else {
    root.classList.remove("disable-animations");
  }

  if (typeof window !== "undefined") {
    window.__PELSURE_SETTINGS__ = settings;
  }
}

function cleanCode(value, fallback = DEFAULT_REGION_CODE) {
  let code = String(value || fallback || DEFAULT_REGION_CODE).toUpperCase().trim();
  if (code === "AUSTRALIA") code = "AU";
  if (code === "UNITED ARAB EMIRATES") code = "UAE";
  return REGION_PRESETS[code] ? code : fallback;
}

function normalizeTaxRate(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return parsed > 1 ? parsed / 100 : parsed;
}

function normalizeWholeNumber(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const normalized = Math.trunc(parsed);
  return normalized < 0 ? fallback : normalized;
}

function normalizeDocumentNumberingSeries(value = {}, fallbackPrefix = "") {
  const resetRule = ["Never", "Yearly", "Monthly"].includes(value.resetRule)
    ? value.resetRule
    : DEFAULT_DOCUMENT_NUMBERING_SERIES.resetRule;

  return {
    prefix: value.prefix ?? fallbackPrefix ?? DEFAULT_DOCUMENT_NUMBERING_SERIES.prefix,
    suffix: value.suffix ?? DEFAULT_DOCUMENT_NUMBERING_SERIES.suffix,
    startingNumber: normalizeWholeNumber(value.startingNumber, DEFAULT_DOCUMENT_NUMBERING_SERIES.startingNumber),
    nextNumber: normalizeWholeNumber(
      value.nextNumber,
      normalizeWholeNumber(value.startingNumber, DEFAULT_DOCUMENT_NUMBERING_SERIES.nextNumber),
    ),
    paddingLength: normalizeWholeNumber(value.paddingLength, DEFAULT_DOCUMENT_NUMBERING_SERIES.paddingLength),
    resetRule,
    includeYear: value.includeYear ?? DEFAULT_DOCUMENT_NUMBERING_SERIES.includeYear,
    includeMonth: value.includeMonth ?? DEFAULT_DOCUMENT_NUMBERING_SERIES.includeMonth,
    includeRegionCode: value.includeRegionCode ?? DEFAULT_DOCUMENT_NUMBERING_SERIES.includeRegionCode,
  };
}

function normalizeDocumentNumberingSettings(value = {}, regionCode = DEFAULT_REGION_CODE) {
  const defaultCertPrefix = getDefaultCertificatePrefix(regionCode);
  let certPrefix = value.certificate?.prefix;
  if (!certPrefix || isDefaultCertificatePrefix(certPrefix)) {
    certPrefix = defaultCertPrefix;
  }

  return {
    lead: normalizeDocumentNumberingSeries(value.lead, "LD"),
    policy: normalizeDocumentNumberingSeries(value.policy, "POL"),
    quote: normalizeDocumentNumberingSeries(value.quote, "QUO"),
    proforma: normalizeDocumentNumberingSeries(value.proforma, "EST"),
    certificate: normalizeDocumentNumberingSeries({ ...value.certificate, prefix: certPrefix }, defaultCertPrefix),
    claim: normalizeDocumentNumberingSeries(value.claim, "CLM"),
    invoice: normalizeDocumentNumberingSeries(value.invoice, "INV"),
    closingStatement: normalizeDocumentNumberingSeries(value.closingStatement, "CS"),
    receipt: normalizeDocumentNumberingSeries(value.receipt, "RCT"),
    client: normalizeDocumentNumberingSeries(value.client, "CLI"),
    journal: normalizeDocumentNumberingSeries(value.journal, "JRN"),
  };
}

let cachedGpu = null;
function getHardwareGpu() {
  if (cachedGpu !== null) return cachedGpu;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl");
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) cachedGpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "";
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch (e) {}
  if (!cachedGpu) cachedGpu = "";
  return cachedGpu;
}

function normalizeStoredSettings(stored = {}) {
  const regionCode = cleanCode(stored.regionCode || stored.countryCode || DEFAULT_REGION_CODE);
  const preset = REGION_PRESETS[regionCode] || REGION_PRESETS[DEFAULT_REGION_CODE];
  const customCurrencySymbol = stored.customCurrencySymbol ?? "";
  const customTaxLabel = stored.customTaxLabel ?? "";
  const customTaxRate = stored.customTaxRate ?? null;
  const customPhoneCode = stored.customPhoneCode ?? "";
  const taxRate = normalizeTaxRate(customTaxRate ?? stored.taxRate) ?? preset.taxRate;

  // Hardware heuristic for document intelligence
  let detectedTier = "lightweight";
  try {
    const mem = navigator.deviceMemory || 8;
    const gpu = getHardwareGpu();
    
    if (mem >= 16) {
      if (gpu.match(/RTX (40|30[89])/i)) {
        detectedTier = "bestQuality";
      } else if (!gpu.match(/Intel|AMD Radeon Graphics/i)) {
        detectedTier = "balanced";
      }
    }
  } catch(e) {}

  let docIntelSettings = stored.docIntelSettings;
  const isFirstRun = !docIntelSettings || !docIntelSettings.selectedTier;
  
  if (isFirstRun) {
    docIntelSettings = {
      ...DEFAULT_DOC_INTEL_SETTINGS,
      detectedTier,
      selectedTier: detectedTier
    };
  } else {
    const validTiers = ["lightweight", "balanced", "bestQuality"];
    const safeTier = validTiers.includes(docIntelSettings.selectedTier) ? docIntelSettings.selectedTier : "lightweight";
    docIntelSettings = {
      ...DEFAULT_DOC_INTEL_SETTINGS,
      ...docIntelSettings,
      detectedTier,
      selectedTier: safeTier,
      tierProfiles: {
         ...DEFAULT_DOC_INTEL_SETTINGS.tierProfiles,
         ...(docIntelSettings.tierProfiles || {})
      }
    };
  }

  const localEnableMirror = typeof window !== "undefined" ? localStorage.getItem("pelsure_enable_external_mirror") === "true" : false;
  const localMirrorPath = typeof window !== "undefined" ? (localStorage.getItem("pelsure_external_mirror_path") || "") : "";

  return {
    ...DEFAULT_GENERAL_SETTINGS,
    enableExternalMirror: stored.enableExternalMirror ?? localEnableMirror,
    externalMirrorPath: stored.externalMirrorPath || localMirrorPath,
    ...stored,
    regionCode,
    countryCode: regionCode,
    country: preset.name,
    currency: preset.currency,
    currencySymbol: customCurrencySymbol || preset.currencySymbol,
    taxLabel: customTaxLabel || preset.taxLabel,
    taxRate,
    phoneCode: customPhoneCode || preset.phoneCode,
    regulator: preset.regulator,
    dateFormat: stored.dateFormat || preset.dateFormat || "DD/MM/YYYY",
    taxAuthority: preset.taxAuthority,
    stampDuty: preset.stampDuty,
    idTypes: preset.idTypes,
    entityTypes: preset.entityTypes,
    states: preset.states,
    extraPersonalFields: preset.extraPersonalFields,
    extraCommercialFields: preset.extraCommercialFields,
    extraPolicyFields: preset.extraPolicyFields,
    motorFields: preset.motorFields,
    dwellingCoverages: preset.dwellingCoverages,
    dwellingPropertyTypes: preset.dwellingPropertyTypes,
    ncdOptions: preset.ncdOptions,
    regulatoryFooter: preset.regulatoryFooter,
    rtl: preset.rtl,
    rtlOptional: preset.rtlOptional ?? false,
    documentNumbering: normalizeDocumentNumberingSettings(stored.documentNumbering, regionCode),
    docIntelSettings
  };
}

function resolveRegionPreset(settings) {
  const regionCode = cleanCode(settings?.regionCode || settings?.countryCode || DEFAULT_REGION_CODE);
  return REGION_PRESETS[regionCode] || REGION_PRESETS[DEFAULT_REGION_CODE];
}

function sanitizeIncomingSettings(partial) {
  if (!partial || typeof partial !== "object") return partial;
  const next = { ...partial };
  if (next.regionCode || next.countryCode) {
    const regionCode = cleanCode(next.regionCode || next.countryCode);
    next.regionCode = regionCode;
    next.countryCode = regionCode;
  }
  if (next.customTaxRate !== undefined) next.customTaxRate = normalizeTaxRate(next.customTaxRate);
  if (next.taxRate !== undefined) next.taxRate = normalizeTaxRate(next.taxRate);
  if (next.commissionRules !== undefined) {
    // Ensure commissionRules shape is preserved; caller is responsible for valid shape
    next.commissionRules = next.commissionRules;
  }
  return next;
}

function buildEffectiveSettings(raw) {
  const normalized = normalizeStoredSettings(raw || {});
  const preset = resolveRegionPreset(normalized);
  const taxRate = normalized.customTaxRate != null ? normalized.customTaxRate : preset.taxRate;
  const resolvedCurrency = normalized.customCurrency || (normalized.customCurrencySymbol === "¥" ? "CNY" : (normalized.customCurrencySymbol === "€" ? "EUR" : (normalized.customCurrencySymbol === "£" ? "GBP" : (normalized.customCurrencySymbol === "₹" ? "INR" : (normalized.customCurrencySymbol ? normalized.customCurrencySymbol : preset.currency)))));
  const resolvedCurrencySymbol = normalized.customCurrencySymbol || preset.currencySymbol;

  const effective = {
    ...normalized,
    regionPreset: {
      ...preset,
      code: normalized.regionCode,
      currency: resolvedCurrency,
      currencySymbol: resolvedCurrencySymbol,
      taxLabel: normalized.customTaxLabel || preset.taxLabel,
      taxRate,
      phoneCode: normalized.customPhoneCode || preset.phoneCode,
    },
    regionCode: normalized.regionCode,
    countryCode: normalized.countryCode,
    country: preset.name,
    currency: resolvedCurrency,
    currencySymbol: resolvedCurrencySymbol,
    taxLabel: normalized.customTaxLabel || preset.taxLabel,
    taxRate,
    phoneCode: normalized.customPhoneCode || preset.phoneCode,
    regulator: preset.regulator,
    taxAuthority: preset.taxAuthority,
    stampDuty: preset.stampDuty,
    idTypes: preset.idTypes,
    entityTypes: preset.entityTypes,
    states: preset.states,
    extraPersonalFields: preset.extraPersonalFields,
    extraCommercialFields: preset.extraCommercialFields,
    extraPolicyFields: preset.extraPolicyFields,
    motorFields: preset.motorFields,
    dwellingCoverages: preset.dwellingCoverages,
    dwellingPropertyTypes: preset.dwellingPropertyTypes,
    ncdOptions: preset.ncdOptions,
    regulatoryFooter: preset.regulatoryFooter,
    rtl: preset.rtl,
    rtlOptional: preset.rtlOptional ?? false,
    documentNumbering: normalized.documentNumbering,
    commissionRules: normalized.commissionRules || DEFAULT_GENERAL_SETTINGS.commissionRules,
  };

  effective.formatCurrency = (amount) => baseFormatCurrency(amount, effective.currency);
  return effective;
}

export function SettingsProvider({ children }) {
  const [settings, setSettingsState] = useState(() => buildEffectiveSettings(DEFAULT_GENERAL_SETTINGS));

  useEffect(() => {
    let alive = true;

    async function loadSettings() {
      try {
        const fromDb = await dbGetSettings();
        if (fromDb && typeof fromDb === "object") {
          const merged = buildEffectiveSettings(fromDb);
          if (!alive) return;
          setSettingsState(merged);
          applyToDom(merged);
          // Mirror to hardware config vault for disaster protection
          invoke("save_hardware_config_vault", { configJson: JSON.stringify(merged) }).catch(() => {});
          return;
        }
      } catch (error) {
        console.error("[SettingsContext] Failed to load settings from DB", error);
      }

      // Note: Do NOT automatically restore hardware vault on boot when database is empty.
      // The user is given an explicit interactive choice via VaultRestorePromptModal to restore or start fresh.

      try {
        const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          const merged = buildEffectiveSettings(parsed);
          await dbSaveSettings(merged);
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(LEGACY_STORAGE_KEY);
          if (!alive) return;
          setSettingsState(merged);
          applyToDom(merged);
          return;
        }
      } catch (error) {
        console.error("[SettingsContext] Legacy settings migration failed", error);
      }

      if (!alive) return;
      const fallback = buildEffectiveSettings(DEFAULT_GENERAL_SETTINGS);
      setSettingsState(fallback);
      applyToDom(fallback);
    }

    loadSettings();

    return () => {
      alive = false;
    };
  }, []);

  function setSettings(partial) {
    setSettingsState((prev) => {
      const incoming = typeof partial === "function" ? partial(prev) : partial;
      const merged = buildEffectiveSettings({
        ...prev,
        ...sanitizeIncomingSettings(incoming),
      });
      applyToDom(merged);
      if (merged.enableExternalMirror !== undefined) {
        try {
          localStorage.setItem("pelsure_enable_external_mirror", String(merged.enableExternalMirror));
          if (merged.externalMirrorPath) {
            localStorage.setItem("pelsure_external_mirror_path", String(merged.externalMirrorPath));
          }
        } catch {}
      }
      dbSaveSettings(merged).catch((error) => {
        console.error("[SettingsContext] Failed to persist settings", error);
        showToast("Settings could not be saved to local database. Your changes may be lost.", "error");
      });
      // Also mirror to isolated encrypted hardware config vault
      try {
        invoke("save_hardware_config_vault", { configJson: JSON.stringify(merged) }).catch(() => {});
      } catch {}
      return merged;
    });
  }

  function syncSettingsFromDb(newSettings) {
    setSettingsState((prev) => {
      const merged = buildEffectiveSettings({
        ...prev,
        ...sanitizeIncomingSettings(newSettings),
      });
      applyToDom(merged);
      // Explicitly DO NOT call dbSaveSettings here to avoid race conditions!
      return merged;
    });
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.__PELSURE_SET_SETTINGS__ = setSettings;
      window.__PELSURE_SYNC_SETTINGS__ = syncSettingsFromDb;
      window.__PELSURE_SET_SETTINGS__ = setSettings;
      window.__PELSURE_SYNC_SETTINGS__ = syncSettingsFromDb;
    }
  }, []);

  const contextValue = useMemo(() => ({
    settings,
    setSettings,
    syncSettingsFromDb,
    regionPreset: settings.regionPreset,
    regionCode: settings.regionCode,
    currencySymbol: settings.currencySymbol,
    taxLabel: settings.taxLabel,
    taxRate: settings.taxRate,
    formatCurrency: settings.formatCurrency,
    dateFormat: settings.dateFormat || settings.regionPreset?.dateFormat || "DD/MM/YYYY",
    customCurrencySymbol: settings.customCurrencySymbol || "",
    customTaxLabel: settings.customTaxLabel || "",
    customTaxRate: settings.customTaxRate ?? "",
    customPhoneCode: settings.customPhoneCode || "",
    documentNumbering: settings.documentNumbering,
    commissionRules: settings.commissionRules || DEFAULT_GENERAL_SETTINGS.commissionRules,
  }), [settings]);

  // Keep a global reference so non-React modules can read/update settings synchronously
  // This mirrors the pattern used when reading settings from localStorage elsewhere.
  if (typeof window !== "undefined") {
    // eslint-disable-next-line no-undef
    window.__PELSURE_SETTINGS__ = settings;
    // eslint-disable-next-line no-undef
    window.__PELSURE_SET_SETTINGS__ = setSettings;
    // eslint-disable-next-line no-undef
    window.__PELSURE_SETTINGS__ = settings;
    // eslint-disable-next-line no-undef
    window.__PELSURE_SET_SETTINGS__ = setSettings;
  }

  return <SettingsContext.Provider value={contextValue}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    if (typeof window !== "undefined" && (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__)) {
      const s = window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__;
      return {
        settings: s,
        setSettings: window.__PELSURE_SET_SETTINGS__ || window.__PELSURE_SET_SETTINGS__ || (() => {}),
        syncSettingsFromDb: window.__PELSURE_SYNC_SETTINGS__ || window.__PELSURE_SYNC_SETTINGS__ || (async () => s),
        regionPreset: s.regionPreset || REGION_PRESETS.MY,
        regionCode: s.regionCode || "MY",
        currencySymbol: s.currencySymbol || "$",
        taxLabel: s.taxLabel || "Tax",
        taxRate: s.taxRate ?? 0,
        formatCurrency: s.formatCurrency || ((v) => String(v)),
        dateFormat: s.dateFormat || s.regionPreset?.dateFormat || "DD/MM/YYYY",
        customCurrencySymbol: s.customCurrencySymbol || "",
        customTaxLabel: s.customTaxLabel || "",
        customTaxRate: s.customTaxRate ?? "",
        customPhoneCode: s.customPhoneCode || "",
        documentNumbering: s.documentNumbering,
        commissionRules: s.commissionRules || DEFAULT_GENERAL_SETTINGS.commissionRules,
      };
    }
    const fallbackPreset = REGION_PRESETS.MY;
    return {
      settings: { ...DEFAULT_GENERAL_SETTINGS, regionPreset: fallbackPreset },
      setSettings: () => {},
      syncSettingsFromDb: async () => {},
      regionPreset: fallbackPreset,
      regionCode: "MY",
      currencySymbol: "$",
      taxLabel: "Tax",
      taxRate: 0,
      formatCurrency: (v) => String(v),
      dateFormat: fallbackPreset.dateFormat || "DD/MM/YYYY",
      customCurrencySymbol: "",
      customTaxLabel: "",
      customTaxRate: "",
      customPhoneCode: "",
      documentNumbering: {},
      commissionRules: DEFAULT_GENERAL_SETTINGS.commissionRules,
    };
  }
  return ctx;
}