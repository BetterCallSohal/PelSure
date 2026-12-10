// src/utils/formatDate.js — PelSure Enterprise Regional Date Engine
// Respects active SettingsContext / regionPresets dynamically across all tables, forms, and datepickers.

export const DATE_FORMATS = {
  DMY: "DD/MM/YYYY",
  MDY: "MM/DD/YYYY",
  YMD: "YYYY-MM-DD",
  HUMAN_DMY: "DD MMM YYYY",
  HUMAN_MDY: "MMM DD, YYYY",
};

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

const MONTH_NAMES_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/**
 * Get the active system date format from global settings or region presets
 */
export function getSystemDateFormat() {
  if (typeof window !== "undefined" && window.__PELSURE_SETTINGS__) {
    const s = window.__PELSURE_SETTINGS__;
    if (s.dateFormat) return s.dateFormat;
    if (s.regionPreset?.dateFormat) return s.regionPreset.dateFormat;
  }
  return "DD/MM/YYYY";
}

/**
 * Get active region code (SG, MY, US, UK, etc.)
 */
export function getSystemRegionCode() {
  if (typeof window !== "undefined" && window.__PELSURE_SETTINGS__) {
    const s = window.__PELSURE_SETTINGS__;
    return s.regionCode || s.countryCode || "SG";
  }
  return "SG";
}

/**
 * Parse any date input into a clean { year, month, day } object
 * Correctly distinguishes DD-MM-YYYY vs YYYY-MM-DD vs ISO timestamps
 */
export function parseDateParts(val, preferredFormat) {
  if (!val) return null;

  // Already a valid Date
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    return {
      year: val.getFullYear(),
      month: val.getMonth() + 1,
      day: val.getDate()
    };
  }

  const s = String(val).trim();
  if (!s) return null;

  // 1. ISO format with timestamp (e.g., 2024-04-11T00:00:00.000Z or 2024-04-11 14:30:00)
  const isoMatch = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: y, month: m, day: d };
    }
  }

  // 2. Format with separators: check DD-MM-YYYY vs MM-DD-YYYY
  const partsMatch = s.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{4})$/);
  if (partsMatch) {
    const first = parseInt(partsMatch[1], 10);
    const second = parseInt(partsMatch[2], 10);
    const year = parseInt(partsMatch[3], 10);

    const activeFormat = preferredFormat || getSystemDateFormat();
    const isMdy = activeFormat === "MM/DD/YYYY";

    // Disambiguate if one number is > 12 (impossible to be a month)
    if (first > 12 && second <= 12) {
      // Must be Day-Month-Year
      return { year, month: second, day: first };
    }
    if (second > 12 && first <= 12) {
      // Must be Month-Day-Year
      return { year, month: first, day: second };
    }

    // Both <= 12: rely on active format
    if (isMdy) {
      return { year, month: first, day: second };
    } else {
      return { year, month: second, day: first };
    }
  }

  // 3. Fallback standard Date parsing
  try {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear();
      if (year >= 1900 && year <= 2100) {
        return {
          year,
          month: d.getMonth() + 1,
          day: d.getDate()
        };
      }
    }
  } catch {}

  return null;
}

/**
 * Format date for table display and ledger export according to active regional settings
 * @param {string|number|Date} value - Raw date input
 * @param {Object|string} [optionsOrFormat] - Optional format override or options { human: boolean, format: string }
 * @returns {string} Formatted date string or "—"
 */
export function formatDisplayDate(value, optionsOrFormat) {
  if (!value) return "—";

  let options = {};
  if (typeof optionsOrFormat === "string") {
    options = { format: optionsOrFormat };
  } else if (typeof optionsOrFormat === "object" && optionsOrFormat !== null) {
    options = optionsOrFormat;
  }

  const format = options.format || getSystemDateFormat();
  const parts = parseDateParts(value, format);
  if (!parts) return String(value).slice(0, 10) || "—";

  const { year, month, day } = parts;
  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const mmm = MONTH_NAMES_SHORT[month - 1] || mm;
  const yyyy = String(year);

  if (options.human) {
    if (format === "MM/DD/YYYY") {
      return `${mmm} ${dd}, ${yyyy}`;
    }
    return `${dd} ${mmm} ${yyyy}`;
  }

  switch (format) {
    case "MM/DD/YYYY":
      return `${mm}/${dd}/${yyyy}`;
    case "YYYY-MM-DD":
      return `${yyyy}-${mm}-${dd}`;
    case "DD MMM YYYY":
      return `${dd} ${mmm} ${yyyy}`;
    case "DD/MM/YYYY":
    default:
      return `${dd}/${mm}/${yyyy}`;
  }
}

/**
 * Format date in human-friendly short format (e.g. 10 Jun 2026 or Jun 10, 2026 based on region)
 */
export function formatDateHuman(value, overrideFormat) {
  return formatDisplayDate(value, { human: true, format: overrideFormat });
}

/**
 * Convert any valid date into strict standard ISO YYYY-MM-DD for storage / database
 */
export function toStorageIsoDate(value, preferredFormat) {
  const parts = parseDateParts(value, preferredFormat);
  if (!parts) return "";
  const { year, month, day } = parts;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
