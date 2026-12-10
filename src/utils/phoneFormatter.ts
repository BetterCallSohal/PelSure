/**
 * PelSure Universal Multi-Region Phone Number Formatter
 * 
 * Formats raw, messy, or unpunctuated phone numbers into clean, visually
 * consistent national telecommunications standards across all supported regions:
 * MY (Malaysia), SG (Singapore), IN (India), UAE (United Arab Emirates),
 * US (United States), UK (United Kingdom), PH (Philippines), and GLOBAL.
 * 
 * Strictly a display/presentation formatter - never mutates underlying stored data.
 */

export interface PhoneFormatOptions {
  /** Optional region code override (e.g. 'MY', 'SG', 'IN', 'UAE', 'US', 'UK', 'PH') */
  regionCode?: string;
  /** Whether to always include the international country code prefix (e.g. +60) */
  includeCountryCode?: boolean;
}

/**
 * Strips formatting to return pure dialable digits.
 * If number starts with '+', preserves the leading '+'.
 */
export function getCleanPhoneDigits(phone: string | null | undefined): string {
  if (!phone) return "";
  let s = String(phone).trim();
  // Strip leading Excel formula artifacts (e.g. -, ', ")
  s = s.replace(/^[-'"`\s]+|['"`\s]+$/g, "").trim();
  const hasPlus = s.startsWith("+");
  const digits = s.replace(/\D/g, "");
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Country code to region mapping dictionary for automatic detection
 */
const COUNTRY_CODE_TO_REGION: Record<string, string> = {
  "60": "MY",
  "65": "SG",
  "91": "IN",
  "971": "UAE",
  "1": "US",
  "44": "UK",
  "63": "PH",
};

/**
 * Format a phone number according to Malaysian telecommunications standards.
 * Standardizes:
 * - Mobile 010/012/013/014/016/017/018/019: +60 12-345 6789 (7 subscriber digits)
 * - Mobile 011: +60 11-1234 5678 (8 subscriber digits)
 * - Landline 03 (KL/Selangor): +60 3-7890 1234 (8 subscriber digits)
 * - Landlines 04, 05, 06, 07, 09: +60 4-123 4567 (7 or 8 subscriber digits)
 * - Landlines 082, 088 (East Malaysia): +60 82-12 3456
 */
function formatMalaysianPhone(digits: string, rawHasPlus: boolean, includeCountryCode: boolean): string {
  let d = digits;
  // If starts with country code 60, strip for parsing
  if (d.startsWith("60")) {
    d = d.slice(2);
  }
  // Strip leading zero if present
  if (d.startsWith("0")) {
    d = d.slice(1);
  }

  const cc = includeCountryCode ? "+60 " : "";

  // Mobile 011 (8 digits following 11)
  if (d.startsWith("11")) {
    const subscriber = d.slice(2);
    if (subscriber.length >= 7) {
      return `${cc}11-${subscriber.slice(0, 4)} ${subscriber.slice(4, 8)}`.trim();
    }
    return `${cc}11-${subscriber}`.trim();
  }

  // Mobile 010, 012-019 (7 digits following 1X)
  if (/^1[02-9]/.test(d)) {
    const prefix = d.slice(0, 2);
    const subscriber = d.slice(2);
    if (subscriber.length >= 7) {
      return `${cc}${prefix}-${subscriber.slice(0, 3)} ${subscriber.slice(3, 7)}`.trim();
    }
    return `${cc}${prefix}-${subscriber}`.trim();
  }

  // Landline Klang Valley (03 -> 3 followed by 8 digits)
  if (d.startsWith("3")) {
    const subscriber = d.slice(1);
    if (subscriber.length >= 8) {
      return `${cc}3-${subscriber.slice(0, 4)} ${subscriber.slice(4, 8)}`.trim();
    }
    return `${cc}3-${subscriber}`.trim();
  }

  // Landline 1-digit area codes: 4 (Penang/Kedah), 5 (Perak), 6 (Melaka/NS), 7 (Johor), 9 (Pahang/Terengganu/Kelantan)
  if (/^[45679]/.test(d)) {
    const prefix = d.slice(0, 1);
    const subscriber = d.slice(1);
    if (subscriber.length >= 7) {
      return `${cc}${prefix}-${subscriber.slice(0, 3)} ${subscriber.slice(3, 7)}`.trim();
    }
    return `${cc}${prefix}-${subscriber}`.trim();
  }

  // East Malaysia (082 Kuching, 088 KK, etc.)
  if (d.startsWith("8") && d.length >= 8) {
    const area = d.slice(0, 2);
    const subscriber = d.slice(2);
    return `${cc}${area}-${subscriber.slice(0, 2)} ${subscriber.slice(2, 6)}`.trim();
  }

  // Fallback for non-standard lengths
  if (d.length >= 8) {
    return `${cc}${d.slice(0, 3)}-${d.slice(3, 6)} ${d.slice(6)}`.trim();
  }
  return `${cc}${d}`.trim();
}

/**
 * Format a phone number according to Singapore standards.
 * All SG numbers are 8 digits: +65 XXXX XXXX
 */
function formatSingaporePhone(digits: string, rawHasPlus: boolean, includeCountryCode: boolean): string {
  let d = digits;
  if (d.startsWith("65")) d = d.slice(2);
  const cc = includeCountryCode ? "+65 " : "";
  if (d.length === 8) {
    return `${cc}${d.slice(0, 4)} ${d.slice(4)}`.trim();
  }
  return `${cc}${d}`.trim();
}

/**
 * Format a phone number according to India standards.
 * Standard mobile: +91 XXXXX XXXXX (10 digits)
 * Landline: +91 STD XXXX XXXX
 */
function formatIndiaPhone(digits: string, rawHasPlus: boolean, includeCountryCode: boolean): string {
  let d = digits;
  if (d.startsWith("91") && d.length > 10) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  const cc = includeCountryCode ? "+91 " : "";

  // 10-digit numbers: Check if Mobile or Metro Landline
  if (d.length === 10) {
    // Metro landlines: 11 (Delhi), 22 (Mumbai), 33 (Kolkata), 44 (Chennai), 80 (Bangalore), 40 (Hyderabad), 20 (Pune)
    if (/^(11|22|33|44|80|40|20)/.test(d)) {
      return `${cc}${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`.trim();
    }
    // Mobile numbers: Starts with 6, 7, 8, 9 (or standard 5+5 grouping)
    return `${cc}${d.slice(0, 5)} ${d.slice(5)}`.trim();
  }

  // 11-digit landline with leading 0 or non-stripped 3-digit STD
  if (d.length === 11 && /^(11|22|33|44|80|40|20)/.test(d.slice(1))) {
    return `${cc}${d.slice(1, 3)} ${d.slice(3, 7)} ${d.slice(7)}`.trim();
  }

  return `${cc}${d}`.trim();
}

/**
 * Format a phone number according to UAE standards.
 * Mobile: +971 5X XXX XXXX (e.g. +971 50 123 4567)
 * Landline (Dubai 04, Abu Dhabi 02, etc.): +971 4 XXX XXXX
 */
function formatUaePhone(digits: string, rawHasPlus: boolean, includeCountryCode: boolean): string {
  let d = digits;
  if (d.startsWith("971")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  const cc = includeCountryCode ? "+971 " : "";

  // Mobile: 50, 52, 54, 55, 56, 58 + 7 digits
  if (/^5[024568]/.test(d) && d.length === 9) {
    return `${cc}${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`.trim();
  }

  // Landline 1-digit area code: 2 (Abu Dhabi), 4 (Dubai), 6 (Sharjah), 7 (RAK), 9 (Fujairah) + 7 digits
  if (/^[234679]/.test(d) && d.length === 8) {
    return `${cc}${d.slice(0, 1)} ${d.slice(1, 4)} ${d.slice(4)}`.trim();
  }

  return `${cc}${d}`.trim();
}

/**
 * Format a phone number according to US / Canada (NANP) standards:
 * +1 (AAA) PPP-LLLL
 */
function formatUsPhone(digits: string, rawHasPlus: boolean, includeCountryCode: boolean): string {
  let d = digits;
  if (d.startsWith("1") && d.length === 11) d = d.slice(1);
  const cc = includeCountryCode ? "+1 " : "";

  if (d.length === 10) {
    return `${cc}(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`.trim();
  }
  return `${cc}${d}`.trim();
}

/**
 * Format a phone number according to UK standards:
 * Mobile: +44 7XXX XXXXXX (e.g. +44 7123 456789)
 * Landline: +44 20 XXXX XXXX or +44 XXXX XXXXXX
 */
function formatUkPhone(digits: string, rawHasPlus: boolean, includeCountryCode: boolean): string {
  let d = digits;
  if (d.startsWith("44")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  const cc = includeCountryCode ? "+44 " : "";

  // Mobile: 7XXX XXXXXX
  if (d.startsWith("7") && d.length === 10) {
    return `${cc}${d.slice(0, 4)} ${d.slice(4)}`.trim();
  }

  // London 20 + 8 digits
  if (d.startsWith("20") && d.length === 10) {
    return `${cc}20 ${d.slice(2, 6)} ${d.slice(6)}`.trim();
  }

  // General UK
  if (d.length === 10) {
    return `${cc}${d.slice(0, 4)} ${d.slice(4)}`.trim();
  }

  return `${cc}${d}`.trim();
}

/**
 * Format a phone number according to Philippines standards:
 * Mobile: +63 9XX XXX XXXX (10 digits)
 * Landline: +63 2 XXXX XXXX
 */
function formatPhilippinesPhone(digits: string, rawHasPlus: boolean, includeCountryCode: boolean): string {
  let d = digits;
  if (d.startsWith("63")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  const cc = includeCountryCode ? "+63 " : "";

  if (d.startsWith("9") && d.length === 10) {
    return `${cc}${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`.trim();
  }
  if (d.startsWith("2") && d.length === 8) {
    return `${cc}2 ${d.slice(1, 5)} ${d.slice(5)}`.trim();
  }
  return `${cc}${d}`.trim();
}

/**
 * Master phone formatting function.
 * Automatically handles existing country codes, local numbers, and region defaults.
 */
export function formatPhoneNumber(
  phone: string | null | undefined,
  regionCode: string = "MY",
  options?: PhoneFormatOptions
): string {
  if (!phone) return "";
  let raw = String(phone).trim();

  // Strip leading/trailing quote or formula marks (Excel artifacts like '-1831163', "'+6012...")
  raw = raw.replace(/^[-'"`\s]+|['"`\s]+$/g, "").trim();
  if (!raw) return "";

  const digits = raw.replace(/\D/g, "");
  if (digits.length < 5) return raw; // Return as-is if too short to be a valid phone

  const hasPlus = raw.startsWith("+");
  const includeCountryCode = options?.includeCountryCode ?? true;

  // 1. Check if the digits explicitly begin with a known country code
  let targetRegion = (options?.regionCode || regionCode || "MY").toUpperCase();

  // Country code auto-detection from explicit prefix
  if (hasPlus || digits.startsWith("60") || digits.startsWith("65") || digits.startsWith("91") || digits.startsWith("971") || digits.startsWith("63") || digits.startsWith("44")) {
    if (digits.startsWith("60") && (digits.length === 11 || digits.length === 12 || digits.length === 10)) {
      targetRegion = "MY";
    } else if (digits.startsWith("65") && digits.length === 10) {
      targetRegion = "SG";
    } else if (digits.startsWith("91") && digits.length === 12) {
      targetRegion = "IN";
    } else if (digits.startsWith("971") && (digits.length === 12 || digits.length === 11)) {
      targetRegion = "UAE";
    } else if (digits.startsWith("63") && (digits.length === 12 || digits.length === 10)) {
      targetRegion = "PH";
    } else if (digits.startsWith("44") && (digits.length === 12 || digits.length === 11)) {
      targetRegion = "UK";
    } else if (digits.startsWith("1") && digits.length === 11) {
      targetRegion = "US";
    }
  }

  // 2. Dispatch to the appropriate regional formatter
  switch (targetRegion) {
    case "MY":
      return formatMalaysianPhone(digits, hasPlus, includeCountryCode);
    case "SG":
      return formatSingaporePhone(digits, hasPlus, includeCountryCode);
    case "IN":
      return formatIndiaPhone(digits, hasPlus, includeCountryCode);
    case "UAE":
      return formatUaePhone(digits, hasPlus, includeCountryCode);
    case "US":
      return formatUsPhone(digits, hasPlus, includeCountryCode);
    case "UK":
      return formatUkPhone(digits, hasPlus, includeCountryCode);
    case "PH":
      return formatPhilippinesPhone(digits, hasPlus, includeCountryCode);
    case "GLOBAL":
    default:
      // If starts with +, preserve with standard spacing
      if (hasPlus) {
        if (digits.length >= 10) {
          return `+${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
        }
        return `+${digits}`;
      }
      return raw;
  }
}
