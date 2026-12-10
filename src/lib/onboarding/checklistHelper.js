// src/lib/onboarding/checklistHelper.js — PelSure Flight Checklist Engine
import { REGION_PRESETS } from "../../config/regionPresets.js";

export const CHECKLIST_STEPS = [
  {
    id: "account_profile",
    title: "Account Profile & Regulator License",
    getSubtitle: (preset) =>
      `Set broker name, official email, ${preset.regulator || "DOI"} License #, and NPN credentials.`,
    category: "Identity & Licensing",
    actionLabel: "Configure Account",
    jumpPage: "AccountSettings",
    tabId: "account",
    checkAutoCompleted: (settings) => {
      const hasName = Boolean(settings?.brokerName || settings?.profile?.name);
      const hasLicense = Boolean(settings?.profile?.licenseNo || settings?.licenseNo);
      return hasName && hasLicense;
    },
  },
  {
    id: "hardware_vault",
    title: "Security Keyring & Hardware Vault",
    getSubtitle: () =>
      "Verify CPU-bound AES-256-GCM hardware encryption and store your 24-word recovery key offline.",
    category: "Security & Encryption",
    actionLabel: "Verify Vault",
    jumpPage: "AccountSettings",
    tabId: "security",
    checkAutoCompleted: (_settings, _clients, authState) => {
      return Boolean(authState?.isOwnerSetup);
    },
  },
  {
    id: "agency_studio",
    title: "Agency Studio & Document Standards",
    getSubtitle: (preset) =>
      preset.code === "US"
        ? "Configure US Letter (8.5 × 11 in) paper, POL-US-XXXX numbering, and ACORD 25 COI layout."
        : `Configure ${preset.paperFormat || "A4"} paper, statutory ${preset.regulator || "regulatory"} layout, and numbering.`,
    category: "Branding & Standards",
    actionLabel: "Open Agency Studio",
    jumpPage: "AgencyStudio",
    tabId: "documents",
    checkAutoCompleted: (settings) => {
      return Boolean(settings?.agencyName && settings.agencyName !== "PelSure" && settings.agencyName !== "PelSure");
    },
  },
  {
    id: "inbound_leads",
    title: "Inbound Email Lead Ingestion (IMAP)",
    getSubtitle: () =>
      "Connect business Gmail or Outlook via IMAP with a 16-character App Password to auto-sync RFQs.",
    category: "Lead Ingestion",
    actionLabel: "Connect Mailbox",
    jumpPage: "Leads",
    tabId: "leads",
    checkAutoCompleted: (settings) => {
      return Boolean(
        settings?.inboundEmailConfigured ||
        (Array.isArray(settings?.emailAccounts) && settings.emailAccounts.length > 0)
      );
    },
  },
  {
    id: "sqlite_backups",
    title: "Local SQLite & Daily Automated Backups",
    getSubtitle: () =>
      "Confirm local database location and designate an external folder for scheduled snapshots.",
    category: "Data Integrity",
    actionLabel: "Configure Backups",
    jumpPage: "Settings",
    tabId: "data",
    checkAutoCompleted: (settings) => {
      return Boolean(settings?.backupPath || settings?.lastBackupDate);
    },
  },
  {
    id: "local_ai",
    title: "Local AI Extraction Engine (Beta)",
    getSubtitle: () =>
      "Download Ollama with llama3.2 for 100% zero-cloud, privacy-compliant policy schedule extraction.",
    category: "Document Intelligence",
    actionLabel: "View AI Setup Guide",
    jumpPage: "AIInbox",
    tabId: "ai_guide",
    checkAutoCompleted: (settings) => {
      return Boolean(settings?.ollamaVerified || settings?.localAiConfigured);
    },
  },
  {
    id: "first_client",
    title: "Onboard First Client & Issue Policy",
    getSubtitle: (preset) =>
      preset.code === "US"
        ? "Create a client with Driver's License or EIN, draft an auto/commercial quote, and bind policy."
        : `Create a client with ${preset.idTypes?.personal?.[0] || "ID"} or ${preset.idTypes?.commercial?.[0] || "Business No"}, and bind policy.`,
    category: "Core Operations",
    actionLabel: "Create First Client",
    jumpPage: "AddClient",
    tabId: "clients",
    checkAutoCompleted: (_settings, clients) => {
      return Boolean(Array.isArray(clients) && clients.length > 0);
    },
  },
];

const STORAGE_KEY = "pelsure_flight_checklist_overrides_v1";

export function getManualOverrides() {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.error("[ChecklistHelper] Failed to read manual overrides:", e);
    return {};
  }
}

export function saveManualOverrides(overrides) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch (e) {
    console.error("[ChecklistHelper] Failed to save manual overrides:", e);
  }
}

export function toggleStepManual(stepId) {
  const current = getManualOverrides();
  current[stepId] = !current[stepId];
  saveManualOverrides(current);
  return current;
}

export function computeChecklistProgress(settings, clients, policies, authState) {
  const overrides = getManualOverrides();
  const regionCode = String(settings?.countryCode || settings?.regionCode || "US").toUpperCase();
  const preset = {
    code: regionCode,
    ...(REGION_PRESETS[regionCode] || REGION_PRESETS.US || {}),
  };

  const stepsWithStatus = CHECKLIST_STEPS.map((step) => {
    const autoDone = step.checkAutoCompleted(settings, clients, authState, policies);
    const isManuallyToggled = typeof overrides[step.id] === "boolean";
    const completed = isManuallyToggled ? overrides[step.id] : autoDone;

    return {
      ...step,
      subtitle: step.getSubtitle(preset),
      autoDone,
      completed,
    };
  });

  const completedCount = stepsWithStatus.filter((s) => s.completed).length;
  const totalCount = stepsWithStatus.length;
  const percentage = Math.round((completedCount / totalCount) * 100);

  return {
    steps: stepsWithStatus,
    completedCount,
    totalCount,
    percentage,
    preset,
    regionCode,
  };
}
