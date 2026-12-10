/**
 * Strips all non-numeric characters except a leading '+'
 */
export function normalizePhone(raw: string, regionCode: string = "MY"): string {
  if (!raw) return "";
  const cleaned = String(raw).trim();
  if (!cleaned) return "";

  const hasPlus = cleaned.startsWith("+");
  const digits = cleaned.replace(/\D/g, "");
  
  if (digits.length === 0) return "";
  
  if (hasPlus) return "+" + digits;

  // Extremely basic heuristic for local numbers missing country code
  if (regionCode === "MY" && digits.startsWith("0")) return "+60" + digits.substring(1);
  if (regionCode === "SG" && /^[89]\d{7}$/.test(digits)) return "+65" + digits;
  if (regionCode === "IN" && /^[6789]\d{9}$/.test(digits)) return "+91" + digits;

  return digits;
}

/**
 * Normalizes dates to ISO YYYY-MM-DD
 * Handles MM/DD/YYYY and DD/MM/YYYY heuristically.
 */
export function normalizeDate(raw: string, formatHint?: "dmy" | "mdy" | "ymd"): string | null {
  if (!raw) return null;
  const str = String(raw).trim();
  
  if (str === "0000-00-00" || str.startsWith("0000-00-00") || str === "00/00/0000" || str === "00.00.0000") {
    return null;
  }

  // Excel serial numbers
  const numVal = Number(str);
  if (!isNaN(numVal) && /^\d{5}$/.test(str) && numVal > 20000 && numVal < 80000) {
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + numVal * 86400000);
    return !isNaN(date.getTime()) ? date.toISOString().split("T")[0] : null;
  }

  // Already ISO
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const y = parseInt(str.substring(0, 4), 10);
    if (y < 1900) return null;
    return str.substring(0, 10);
  }
  
  // Extract parts
  const match = str.match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})$/);
  if (!match) return null;

  let year, month, day;

  if (match[1].length === 4) {
    // YYYY-MM-DD
    year = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    day = parseInt(match[3], 10);
  } else if (match[3].length === 4 || match[3].length === 2) {
    year = parseInt(match[3], 10);
    if (year < 100) year += 2000;

    const p1 = parseInt(match[1], 10);
    const p2 = parseInt(match[2], 10);

    if (formatHint === "dmy") {
      day = p1; month = p2;
    } else if (formatHint === "mdy") {
      month = p1; day = p2;
    } else {
      // Heuristic fallback
      if (p1 > 12) {
        day = p1; month = p2;
      } else if (p2 > 12) {
        month = p1; day = p2;
      } else {
        // Ambiguous, assume DMY as default for non-US regions
        day = p1; month = p2;
      }
    }
  } else {
    return null;
  }

  // Validate bounds
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;

  return `${year}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

export function normalizeCurrency(raw: string): number | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

export function normalizeStatus(raw: string): "Active" | "Inactive" {
  if (!raw) return "Active";
  const str = String(raw).toLowerCase().trim();
  if (["inactive", "expired", "closed", "lapsed", "cancelled"].includes(str)) {
    return "Inactive";
  }
  return "Active";
}
