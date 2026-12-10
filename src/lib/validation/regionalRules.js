/**
 * src/lib/validation/regionalRules.js — PelSure RAIVE Engine
 * Mathematical Checksums, Regional Regex Patterns, Strict Phone Validations & Fraud Checks
 * Supports: MY, SG, UAE, IN, US, UK, PH, GLOBAL
 */

import {
  normalizeDateToYmd,
  normalizeGender,
  extractFromUkDrivingLicence
} from "./idExtractors.js";
import { isCommercialFieldMandatory } from "../../config/quoteFieldHelper.js";

// ─── 1. Mathematical Checksum Engines ──────────────────────────────────────────

/**
 * Verhoeff Algorithm for India Aadhaar & National IDs
 */
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

export function validateVerhoeffChecksum(numStr) {
  const clean = String(numStr).replace(/\D/g, "");
  if (!clean || clean.length !== 12) return false;
  let c = 0;
  const reversed = clean.split("").reverse().map(Number);
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][reversed[i]]];
  }
  return c === 0;
}

/**
 * Singapore NRIC/FIN Modulo 11 Weighted Checksum
 */
export function validateSingaporeNricChecksum(nric) {
  const clean = String(nric).trim().toUpperCase();
  if (!/^[STFGMN]\d{7}[A-Z]$/.test(clean)) return false;

  const firstChar = clean[0];
  const digits = clean.slice(1, 8).split("").map(Number);
  const lastChar = clean[8];

  const weights = [2, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    sum += digits[i] * weights[i];
  }

  if (firstChar === "T" || firstChar === "G") {
    sum += 4;
  } else if (firstChar === "M") {
    sum += 3;
  }

  const remainder = sum % 11;

  const stMap = ["J", "Z", "I", "H", "G", "F", "E", "D", "C", "B", "A"];
  const fgMap = ["X", "W", "U", "T", "R", "Q", "P", "N", "M", "L", "K"];
  const mMap = ["X", "W", "U", "T", "R", "Q", "P", "N", "J", "L", "K"];

  if (firstChar === "S" || firstChar === "T") {
    return lastChar === stMap[remainder];
  }
  if (firstChar === "F" || firstChar === "G") {
    return lastChar === fgMap[remainder];
  }
  if (firstChar === "M") {
    return lastChar === mMap[remainder];
  }
  return true;
}

/**
 * Exact Gregorian Calendar Leap Year & Days-In-Month Validator
 */
export function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12) return false;
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  const daysInMonth = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > daysInMonth[month]) return false;
  return true;
}

/**
 * Malaysia MyKad Validation: Format, Century Shift, Leap Year & State Code Validity
 */
const VALID_MYKAD_PB_CODES = new Set([
  "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13", "14", "15", "16",
  "21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35",
  "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50",
  "51", "52", "53", "54", "55", "56", "57", "58", "59", "60", "61", "62", "63", "64", "65",
  "66", "67", "68", "71", "72", "74", "75", "76", "77", "78", "79", "82", "83", "84", "85",
  "86", "87", "88", "89", "90", "91", "92", "93", "98", "99"
]);

export function validateMalaysiaMyKad(mykad, dob = null, gender = null) {
  const clean = String(mykad).replace(/\D/g, "");
  if (clean.length !== 12) {
    return { valid: false, message: "MyKad must be exactly 12 numeric digits (e.g. 950812-14-5231)" };
  }

  const rawYy = parseInt(clean.slice(0, 2), 10);
  const mm = parseInt(clean.slice(2, 4), 10);
  const dd = parseInt(clean.slice(4, 6), 10);
  const pb = clean.slice(6, 8);

  const curYear = new Date().getFullYear();
  const cur2Digit = curYear % 100;
  const fullYear = rawYy <= cur2Digit ? 2000 + rawYy : 1900 + rawYy;

  if (mm < 1 || mm > 12) {
    return { valid: false, message: `Invalid month '${clean.slice(2, 4)}' in MyKad date of birth` };
  }

  // Exact Leap Year & Days-In-Month Verification across Century Shift (1900s vs 2000s)
  if (!isValidCalendarDate(fullYear, mm, dd)) {
    const isLeap = (fullYear % 4 === 0 && fullYear % 100 !== 0) || (fullYear % 400 === 0);
    if (mm === 2 && dd === 29 && !isLeap) {
      return { valid: false, message: `Invalid date: ${fullYear} is not a leap year (February only has 28 days)` };
    }
    return { valid: false, message: `Invalid calendar date '${clean.slice(4, 6)}/${clean.slice(2, 4)}/${fullYear}' in MyKad` };
  }

  if (!VALID_MYKAD_PB_CODES.has(pb)) {
    return { valid: false, message: `Invalid Place of Birth code '${pb}' in MyKad` };
  }

  // Cross-Field Parity Check: Date of Birth
  if (dob) {
    const normDob = normalizeDateToYmd(dob);
    if (normDob) {
      const mykadDob = `${fullYear}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
      if (normDob !== mykadDob) {
        return {
          valid: false,
          message: `MyKad birth date (${mykadDob}) does not match entered Date of Birth (${normDob})`
        };
      }
    }
  }

  // Cross-Field Parity Check: Gender
  if (gender) {
    const normGender = normalizeGender(gender);
    if (normGender && normGender !== "Other") {
      const lastDigit = parseInt(clean.slice(11, 12), 10);
      const mykadGender = lastDigit % 2 !== 0 ? "Male" : "Female";
      if (normGender !== mykadGender) {
        return {
          valid: false,
          message: `MyKad gender (${mykadGender}) does not match selected Gender (${normGender})`
        };
      }
    }
  }

  return { valid: true };
}

/**
 * Singapore NRIC / FIN Validation with Century Shift Rules (S vs T / F vs G vs M)
 */
export function validateSingaporeNricFin(nric, dob = null) {
  const clean = String(nric).trim().toUpperCase();
  if (!/^[STFGMN]\d{7}[A-Z]$/.test(clean)) {
    return { valid: false, message: "Invalid Singapore NRIC/FIN format (e.g. S1234567A or T0412345B)" };
  }

  const prefix = clean[0];
  const rawYy = parseInt(clean.slice(1, 3), 10);
  const curYear = new Date().getFullYear();
  const cur2Digit = curYear % 100;

  // 'T' series was introduced in 2000; two digits cannot exceed current year (e.g. T90 -> 2090 is invalid)
  if (prefix === "T" && rawYy > cur2Digit) {
    return {
      valid: false,
      message: `NRIC series 'T' is for individuals born 2000–${curYear}. If born in 19${String(rawYy).padStart(2, "0")}, NRIC series must start with 'S${String(rawYy).padStart(2, "0")}'`
    };
  }

  if (!validateSingaporeNricChecksum(clean)) {
    return { valid: false, message: "Invalid Singapore NRIC/FIN checksum" };
  }

  if (dob) {
    const normDob = normalizeDateToYmd(dob);
    if (normDob) {
      const birthYear = parseInt(normDob.slice(0, 4), 10);
      if (prefix === "T") {
        if (birthYear < 2000) {
          return { valid: false, message: `NRIC series 'T' is for individuals born in 2000 or later (DOB year is ${birthYear})` };
        }
        if (!isNaN(rawYy) && (birthYear % 100) !== rawYy) {
          return { valid: false, message: `NRIC 'T' series year (${String(rawYy).padStart(2, "0")}) does not match Date of Birth year (${birthYear})` };
        }
      }
      if (prefix === "S") {
        if (birthYear >= 2000) {
          return { valid: false, message: `NRIC series 'S' is for individuals born before 2000 (DOB year is ${birthYear})` };
        }
        if (rawYy >= 68 && rawYy <= 99 && (birthYear % 100) !== rawYy) {
          return { valid: false, message: `NRIC 'S' series year (19${String(rawYy).padStart(2, "0")}) does not match Date of Birth year (${birthYear})` };
        }
      }
    }
  }

  return { valid: true };
}

/**
 * UAE Emirates ID Validation (784-YYYY-XXXXXXX-Z) with 4-Digit Century & DOB Cross-Check
 */
export function validateEmiratesId(eid, dob = null) {
  const clean = String(eid).replace(/\D/g, "");
  if (clean.length !== 15) {
    return { valid: false, message: "Emirates ID must be exactly 15 digits (784-YYYY-XXXXXXX-Z)" };
  }
  if (!clean.startsWith("784")) {
    return { valid: false, message: "Emirates ID must begin with country code 784" };
  }
  const year = parseInt(clean.slice(3, 7), 10);
  const currentYear = new Date().getFullYear();
  if (year < 1900 || year > currentYear) {
    return { valid: false, message: `Invalid birth year '${year}' in Emirates ID (expected 1900-${currentYear})` };
  }
  if (dob) {
    const normDob = normalizeDateToYmd(dob);
    if (normDob) {
      const dobYear = parseInt(normDob.slice(0, 4), 10);
      if (dobYear !== year) {
        return { valid: false, message: `Birth year in Emirates ID (${year}) does not match Date of Birth year (${dobYear})` };
      }
    }
  }
  return { valid: true };
}

/**
 * UK Driving Licence Validation with Exact DOB & Gender Parity
 */
export function validateUkDrivingLicence(dl, dob = null, gender = null) {
  const clean = String(dl || "").replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z9]{5}\d{6}[A-Z9]{2}\d[A-Z]{2}$/.test(clean)) {
    return { valid: false, message: "UK Driving Licence must be 16 characters (e.g. SMITH811142AB9CD)" };
  }
  const extracted = extractFromUkDrivingLicence(clean);
  if (!extracted) {
    return { valid: false, message: "Invalid date or gender encoded in UK Driving Licence" };
  }
  if (dob) {
    const normDob = normalizeDateToYmd(dob);
    if (normDob && normDob !== extracted.dob) {
      return { valid: false, message: `UK Driving Licence birth date (${extracted.dob}) does not match Date of Birth (${normDob})` };
    }
  }
  if (gender) {
    const normGender = normalizeGender(gender);
    if (normGender && normGender !== "Other" && normGender !== extracted.gender) {
      return { valid: false, message: `UK Driving Licence gender (${extracted.gender}) does not match selected Gender (${normGender})` };
    }
  }
  return { valid: true };
}

/**
 * India Driving Licence Validation with Issue Year vs Age Check
 */
export function validateIndiaDl(dl, dob = null) {
  const clean = String(dl || "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}\d{4}\d{7}$/.test(clean)) {
    return { valid: false, message: "India Driving License must be format: SS-RR-YYYY-NNNNNNN (e.g. DL-01-2015-0012345)" };
  }
  if (dob) {
    const normDob = normalizeDateToYmd(dob);
    if (normDob) {
      const dobYear = parseInt(normDob.slice(0, 4), 10);
      const issueYear = parseInt(clean.slice(4, 8), 10);
      if (issueYear - dobYear < 18) {
        return { valid: false, message: `Driving License issue year (${issueYear}) is chronologically invalid for client born in ${dobYear} (driver must be at least 18 years old at issue)` };
      }
    }
  }
  return { valid: true };
}

/**
 * Philippines Driver License Validation with Issue Year vs Age Check
 */
export function validatePhilippinesDl(dl, dob = null) {
  const clean = String(dl || "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]\d{2}\d{2}\d{6}$/.test(clean)) {
    return { valid: false, message: "Philippines Driver License must be format: A01-YY-NNNNNN" };
  }
  if (dob) {
    const normDob = normalizeDateToYmd(dob);
    if (normDob) {
      const dobYear = parseInt(normDob.slice(0, 4), 10);
      const rawYy = parseInt(clean.slice(3, 5), 10);
      const curYear = new Date().getFullYear();
      const issueYear = rawYy <= (curYear % 100) ? 2000 + rawYy : 1900 + rawYy;
      if (issueYear - dobYear < 17) {
        return { valid: false, message: `Driver License issue year (${issueYear}) is chronologically invalid for client born in ${dobYear} (driver must be at least 17 years old at issue)` };
      }
    }
  }
  return { valid: true };
}


/**
 * US Social Security Number Anti-Fraud Validation
 */
export function validateUsSsn(ssn) {
  const clean = String(ssn).replace(/\D/g, "");
  if (clean.length !== 9) {
    return { valid: false, message: "SSN must be exactly 9 digits (XXX-XX-XXXX)" };
  }
  const area = clean.slice(0, 3);
  const group = clean.slice(3, 5);
  const serial = clean.slice(5, 9);

  if (area === "000" || area === "666" || parseInt(area, 10) >= 900) {
    return { valid: false, message: `Area number '${area}' is invalid under IRS rules` };
  }
  if (group === "00") {
    return { valid: false, message: "Group number '00' is invalid" };
  }
  if (serial === "0000") {
    return { valid: false, message: "Serial number '0000' is invalid" };
  }
  return { valid: true };
}

/**
 * India PAN Structure & Entity Type Cross-Validation
 */
export function validateIndiaPan(pan, isCommercial = false) {
  const clean = String(pan).trim().toUpperCase();
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(clean)) {
    return { valid: false, message: "PAN must be 10 alphanumeric characters (e.g. ABCDE1234F)" };
  }
  const entityChar = clean[3];
  if (!isCommercial && entityChar !== "P" && entityChar !== "H") {
    return {
      valid: false,
      message: `Individual PAN 4th character must be 'P' (Person) or 'H' (HUF), found '${entityChar}'`
    };
  }
  if (isCommercial && entityChar === "P") {
    return {
      valid: false,
      message: `Corporate PAN cannot have 'P' (Individual). Expected C (Company), F (Firm), or L (LLP)`
    };
  }
  return { valid: true };
}

/**
 * UK National Insurance Number (NIN)
 */
export function validateUkNin(nin) {
  const clean = String(nin).replace(/\s+/g, "").toUpperCase();
  const pattern = /^[A-CEGHJ-PR-TW-Z]{2}[0-9]{6}[A-D]$/;
  if (!pattern.test(clean)) {
    return { valid: false, message: "Invalid National Insurance Number (format: QQ 12 34 56 A)" };
  }
  const disallowed = ["BG", "GB", "KN", "NK", "NT", "TN", "ZZ"];
  if (disallowed.includes(clean.slice(0, 2))) {
    return { valid: false, message: `Prefix '${clean.slice(0, 2)}' is not permitted for UK NIN` };
  }
  return { valid: true };
}

// ─── 2. Advanced Gibberish & Keyboard-Mash Detection ──────────────────────────

export function isGibberishOrMash(input) {
  if (!input || typeof input !== "string") return false;
  const str = input.trim().toLowerCase();
  if (str.length < 3) return false;

  // 1. Digits mixed into names (e.g. "John23", "ag542545")
  if (/\d/.test(str)) return true;

  // 2. Repeated character streaks: "aaaaaa", "111111"
  if (/(.)\1{3,}/.test(str)) return true;

  // 3. Common keyboard mash sequences
  const mashSequences = [
    "asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl",
    "qwer", "wert", "erty", "rtyu", "tyui", "yuio", "uiop",
    "zxcv", "xcvb", "cvbn", "vbnm",
    "1234", "2345", "3456", "4567", "5678", "6789",
    "abcd", "bcde", "cdef", "defg", "efgh"
  ];
  for (const seq of mashSequences) {
    if (str.includes(seq)) return true;
  }

  // 4. Repetitive trigram/bigram patterns (e.g. "aggdgasbgoawfgegfgag" has repeated "gfg", "gag", "awf", "geg")
  const words = str.split(/\s+/);
  for (const word of words) {
    if (word.length >= 6) {
      // Check for 4+ consecutive consonants
      if (/[bcdfghjklmnpqrstvwxyz]{4,}/.test(word)) return true;

      // Check vowel ratio
      const vowels = (word.match(/[aeiou]/g) || []).length;
      if (vowels === 0) return true;
      const ratio = vowels / word.length;
      if (ratio < 0.20 || ratio > 0.80) return true;

      // Check unique character diversity
      const uniqueChars = new Set(word.split("")).size;
      if (word.length >= 10 && uniqueChars <= 4) return true;
    }
  }

  return false;
}

/**
 * General Keyboard Mash & Repetitive Pattern Checker (allows digits in context e.g. addresses, models)
 */
export function isTextMashOrRepetitive(input) {
  if (!input || typeof input !== "string") return false;
  const str = input.trim().toLowerCase();
  if (str.length < 4) return false;

  // 1. Repeated character streak of 4+ (e.g. "aaaa", "dddddddd")
  if (/(.)\1{3,}/.test(str)) return true;

  // 2. Repeated 2-char or 3-char cycle of 4+ (e.g. "abababab", "ksksksksks", "8787878787")
  if (/(.{2,3})\1{3,}/.test(str)) return true;

  // 3. Common keyboard mash sequences
  const mashSequences = [
    "asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl",
    "qwer", "wert", "erty", "rtyu", "tyui", "yuio", "uiop",
    "zxcv", "xcvb", "cvbn", "vbnm"
  ];
  for (const seq of mashSequences) {
    if (str.includes(seq)) return true;
  }

  // 4. Word-level consonant streaks or zero vowels for words >= 5 chars
  const words = str.split(/\s+/);
  for (const word of words) {
    const lettersOnly = word.replace(/[^a-z]/g, "");
    if (lettersOnly.length >= 5) {
      if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(lettersOnly)) return true;
      const vowels = (lettersOnly.match(/[aeiou]/g) || []).length;
      if (vowels === 0) return true;
      const ratio = vowels / lettersOnly.length;
      if (ratio < 0.15 || ratio > 0.85) return true;
      const uniqueChars = new Set(lettersOnly.split("")).size;
      if (lettersOnly.length >= 8 && uniqueChars <= 3) return true;
    }
  }

  return false;
}

// ─── 3. Field Specific Deep Validators ────────────────────────────────────────

/**
 * Validate Legal Name (Personal or Business)
 */
export function validateLegalName(name, isCommercial = false) {
  if (!name || !name.trim()) {
    return { valid: false, message: isCommercial ? "Business name is required" : "Full name is required" };
  }
  const clean = name.trim();
  if (clean.length < 2) {
    return { valid: false, message: "Name must be at least 2 characters" };
  }
  if (clean.length > 100) {
    return { valid: false, message: "Name cannot exceed 100 characters" };
  }
  if (!isCommercial) {
    if (/\d/.test(clean)) {
      return { valid: false, message: "Full name cannot contain numbers" };
    }
    if (!/^[a-zA-Z\s.'@\-\/]+$/.test(clean)) {
      return { valid: false, message: "Full name contains invalid special characters" };
    }
  }
  if (isGibberishOrMash(clean)) {
    return { valid: false, message: "Please enter a valid legal name (keyboard sequences or random characters detected)" };
  }
  return { valid: true };
}

/**
 * Validate Nationality (Must be clean alphabetic text)
 */
export function validateNationality(nat) {
  if (!nat || !nat.trim()) return { valid: true };
  const clean = nat.trim();
  if (/\d/.test(clean)) {
    return { valid: false, message: "Nationality cannot contain numbers" };
  }
  if (!/^[a-zA-Z\s.'-]+$/.test(clean) || clean.length < 2) {
    return { valid: false, message: "Please enter a valid nationality (e.g. Malaysian, Singaporean)" };
  }
  if (isGibberishOrMash(clean)) {
    return { valid: false, message: "Please enter a valid nationality" };
  }
  return { valid: true };
}

/**
 * Validate Occupation (Must be clean text, no digits)
 */
export function validateOccupation(occ) {
  if (!occ || !occ.trim()) return { valid: true };
  const clean = occ.trim();
  if (/\d/.test(clean)) {
    return { valid: false, message: "Occupation cannot contain numbers" };
  }
  if (!/^[a-zA-Z\s.'\-\/&]+$/.test(clean) || clean.length < 2) {
    return { valid: false, message: "Please enter a valid occupation (e.g. Engineer, Manager)" };
  }
  if (isGibberishOrMash(clean)) {
    return { valid: false, message: "Please enter a valid occupation" };
  }
  return { valid: true };
}

/**
 * Validate Social Fund / EPF / SOCSO / CPF / SSN
 */
export function validateSocialFundNo(num, regionCode = "MY") {
  if (!num || !num.trim()) return { valid: true };
  const clean = num.trim();

  if (regionCode === "US") {
    return validateUsSsn(clean);
  } else if (regionCode === "MY") {
    // Malaysian EPF is 8-10 digits, SOCSO is 12 digits
    if (!/^\d{7,12}$/.test(clean.replace(/\D/g, "")) || /[a-zA-Z]/.test(clean)) {
      return { valid: false, message: "EPF/SOCSO number must be numeric (7 to 12 digits)" };
    }
  } else if (regionCode === "SG") {
    // Singapore CPF
    if (/[^a-zA-Z0-9]/.test(clean) || clean.length > 12) {
      return { valid: false, message: "CPF number format is invalid" };
    }
  }
  return { valid: true };
}

/**
 * Validate Address Line 1
 */
export function validateAddressLine(address) {
  if (!address || !address.trim()) {
    return { valid: false, message: "Address is required" };
  }
  const clean = address.trim();
  if (clean.length < 5) {
    return { valid: false, message: "Address is too short (minimum 5 characters)" };
  }
  // Must contain at least some letters (not pure numbers like "45432")
  if (!/[a-zA-Z]/.test(clean)) {
    return { valid: false, message: "Address must include street/building name, not just numbers" };
  }
  return { valid: true };
}

/**
 * Validate Annual Income / Turnover
 */
export function validateIncome(amount) {
  if (amount === "" || amount == null) return { valid: true };
  const clean = String(amount).replace(/,/g, "");
  const num = Number(clean);
  if (isNaN(num) || num < 0) {
    return { valid: false, message: "Value must be a valid positive number" };
  }
  if (num > 999999999) {
    return { valid: false, message: "Value exceeds maximum allowed limit (999,999,999)" };
  }
  return { valid: true };
}

/**
 * Validate Website URL with Strict TLD verification
 */
export function validateWebsiteUrl(url) {
  if (!url || !url.trim()) return { valid: true };
  let clean = url.trim().toLowerCase();
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    clean = "https://" + clean;
  }
  try {
    const parsed = new URL(clean);
    const hostParts = parsed.hostname.split(".");
    if (hostParts.length < 2) {
      return { valid: false, message: "Website must include a valid domain (e.g. example.com)" };
    }
    const tld = hostParts[hostParts.length - 1];
    if (!VALID_TOP_LEVEL_DOMAINS.has(tld) && !/^[a-z]{2,4}$/.test(tld)) {
      return { valid: false, message: `Invalid website extension: '.${tld}' is not recognized` };
    }
    return { valid: true };
  } catch {
    return { valid: false, message: "Please enter a valid website URL (e.g. https://example.com)" };
  }
}

/**
 * Validate Designation / Job Title
 */
export function validateDesignation(title) {
  if (!title || !title.trim()) return { valid: true };
  const clean = title.trim();
  if (/\d/.test(clean)) {
    return { valid: false, message: "Designation cannot contain numbers" };
  }
  if (!/^[a-zA-Z\s.'\-\/&]+$/.test(clean) || clean.length < 2) {
    return { valid: false, message: "Please enter a valid designation (e.g. Director, Manager, Owner)" };
  }
  if (isGibberishOrMash(clean)) {
    return { valid: false, message: "Please enter a valid job title / designation" };
  }
  return { valid: true };
}

/**
 * Validate Insurer Name
 */
export function validateInsurerName(insurer) {
  if (!insurer || !insurer.trim()) return { valid: true };
  const clean = insurer.trim();
  if (/\d/.test(clean)) {
    return { valid: false, message: "Insurer name cannot contain numbers" };
  }
  if (!/^[a-zA-Z\s.'\-\/&]+$/.test(clean) || clean.length < 2) {
    return { valid: false, message: "Please enter a valid insurer name (e.g. Allianz, Zurich, Etiqa)" };
  }
  if (isGibberishOrMash(clean)) {
    return { valid: false, message: "Please enter a valid insurer name" };
  }
  return { valid: true };
}

/**
 * Validate Employee Count
 */
export function validateEmployeeCount(count) {
  if (count === "" || count == null) return { valid: true };
  const num = parseInt(count, 10);
  if (isNaN(num) || num < 0) {
    return { valid: false, message: "Employee count must be a positive integer" };
  }
  if (num > 250000) {
    return { valid: false, message: "Employee count exceeds realistic bounds (maximum 250,000)" };
  }
  return { valid: true };
}

/**
 * Validate Primary Business Registration Number (SSM, UEN, EIN, CRN, Trade License)
 */
export function validateBusinessRegistration(regNo, businessType = "", regionCode = "MY") {
  const clean = String(regNo || "").trim();
  const typeStr = String(businessType || "").toLowerCase();
  
  // Is this an incorporated legal entity that legally requires a corporate registration number?
  const isIncorporated = /sdn\s*bhd|bhd|llc|ltd|inc|pte|corp|corporation|public\s*limited|private\s*limited|llp/i.test(typeStr);

  if (isIncorporated && !clean) {
    return { valid: false, message: `${businessType} requires an official registered company number for commercial insurance` };
  }

  if (!clean) return { valid: true };

  if (regionCode === "MY") {
    // SSM 12-digit format (201901000001) or old format (123456-A or 123456A)
    const digitsOnly = clean.replace(/\s+/g, "");
    if (!/^\d{12}$/.test(digitsOnly) && !/^\d{5,7}-?[A-Z]$/i.test(digitsOnly)) {
      return { valid: false, message: "Invalid SSM number. Format: 12 digits (201901000001) or old format (123456-A)" };
    }
  } else if (regionCode === "SG") {
    // Singapore UEN: 9 or 10 alphanumeric
    const uen = clean.replace(/\s+/g, "").toUpperCase();
    if (!/^\d{8,9}[A-Z]$/.test(uen) && !/^\d{4}\d{5}[A-Z]$/.test(uen) && !/^[TSR]\d{2}[A-Z]{2}\d{4}[A-Z]$/.test(uen)) {
      return { valid: false, message: "Invalid Singapore UEN (e.g. 200812345K or T08LL1234A)" };
    }
  } else if (regionCode === "UAE") {
    // UAE Trade License
    if (clean.length < 5 || clean.length > 20) {
      return { valid: false, message: "Trade License / Commercial Registration number must be 5-20 characters" };
    }
  } else if (regionCode === "US") {
    // US EIN: 9 digits (XX-XXXXXXX)
    const ein = clean.replace(/\D/g, "");
    if (ein.length !== 9) {
      return { valid: false, message: "EIN must be 9 digits (XX-XXXXXXX)" };
    }
  } else if (regionCode === "UK") {
    // UK Companies House CRN: 8 alphanumeric
    const crn = clean.replace(/\s+/g, "").toUpperCase();
    if (!/^[0-9A-Z]{8}$/.test(crn)) {
      return { valid: false, message: "UK Company Number (CRN) must be 8 characters (e.g. 12345678 or OC123456)" };
    }
  } else if (regionCode === "IN") {
    // India CIN: 21 alphanumeric (e.g. U12345MH2020PTC123456), PAN (10 chars), or LLPIN
    const cin = clean.replace(/\s+/g, "").toUpperCase();
    if (!/^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(cin) && !/^[A-Z]{5}\d{4}[A-Z]$/.test(cin) && !/^[A-Z]{3}-?\d{4,6}$/.test(cin)) {
      return { valid: false, message: "Invalid Corporate CIN (21 chars), Corporate PAN (10 chars), or LLPIN" };
    }
  } else if (regionCode === "PH") {
    // Philippines SEC: CS202012345 or DTI
    const ph = clean.replace(/[\s-]/g, "").toUpperCase();
    if (ph.length < 5 || ph.length > 15) {
      return { valid: false, message: "SEC / DTI Registration number must be 5-15 characters (e.g. CS202012345)" };
    }
  } else if (regionCode === "GLOBAL") {
    if (clean.length > 30) {
      return { valid: false, message: "Company Registration number cannot exceed 30 characters" };
    }
  }

  return { valid: true };
}

/**
 * Validate Secondary Tax / VAT / SST Registration Number
 */
export function validateTaxRegistrationNo(taxRegNo, regionCode = "MY") {
  if (!taxRegNo || !taxRegNo.trim()) return { valid: true };
  const clean = String(taxRegNo).trim().toUpperCase();

  if (regionCode === "MY") {
    // Customs SST: W10-1808-12345678 or A01-1808-12345678 or 15 digits
    const formatted = clean.replace(/\s+/g, "");
    if (!/^[A-Z]\d{2}-\d{4}-\d{8}$/.test(formatted) && !/^\d{15}$/.test(formatted.replace(/\D/g, "")) && !/^[A-Z]\d{14}$/.test(formatted.replace(/[\s-]/g, ""))) {
      return { valid: false, message: "Invalid SST Registration No. (format: W10-1808-12345678)" };
    }
  } else if (regionCode === "SG") {
    // Singapore GST: M90369876X or 200812345K-01
    const gst = clean.replace(/\s+/g, "");
    if (!/^[M|R]\d{8}[A-Z]$/.test(gst) && !/^\d{8,10}[A-Z]-?\d{2}$/.test(gst)) {
      return { valid: false, message: "Invalid GST Registration No. (format: M90369876X)" };
    }
  } else if (regionCode === "UAE") {
    // UAE TRN: 15 digits starting with 100
    const trn = clean.replace(/\D/g, "");
    if (trn.length !== 15 || !trn.startsWith("100")) {
      return { valid: false, message: "UAE TRN must be 15 digits starting with 100" };
    }
  } else if (regionCode === "IN") {
    // GSTIN: 15 chars (e.g. 27AAPFU0939F1ZV)
    const gstin = clean.replace(/\s+/g, "");
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
      return { valid: false, message: "Invalid GSTIN format (e.g. 27AAPFU0939F1ZV)" };
    }
  } else if (regionCode === "UK") {
    // UK VAT: 9 digits (GB 123 4567 89 or 123456789)
    const vatDigits = clean.replace(/GB/i, "").replace(/\D/g, "");
    if (vatDigits.length !== 9 && vatDigits.length !== 12) {
      return { valid: false, message: "UK VAT Number must be 9 digits (e.g. 123 4567 89)" };
    }
  } else if (regionCode === "PH") {
    // Philippines BIR TIN: 9-12 digits
    const tinDigits = clean.replace(/\D/g, "");
    if (tinDigits.length < 9 || tinDigits.length > 12) {
      return { valid: false, message: "BIR TIN must be 9 to 12 digits (format: 123-456-789-000)" };
    }
  } else if (regionCode === "US") {
    // US State Sales & Use Tax ID (5 to 20 alphanumeric characters)
    if (clean.length < 5 || clean.length > 20) {
      return { valid: false, message: "State Sales Tax ID must be 5 to 20 characters" };
    }
  } else if (regionCode === "GLOBAL") {
    if (clean.length > 25) {
      return { valid: false, message: "Tax Registration ID cannot exceed 25 characters" };
    }
  }

  return { valid: true };
}

/**
 * Commercial Lines Quoting — Master Step 2 (Business Details) Validator
 */
export function validateCommercialBusinessStep(form = {}, regionCode = "MY", policyType = "") {
  const errors = {};
  const effectivePolicyType = policyType || form.policyType || form.policy_type || "";

  // 1. Business Name (Required)
  const bizNameCheck = validateLegalName(form.businessName, true);
  if (!bizNameCheck.valid) {
    errors.businessName = bizNameCheck.message;
  }

  // 2. Industry / Business Type (Required)
  const resolvedIndustry = form.industry || form.industryType || "";
  if (!resolvedIndustry || !String(resolvedIndustry).trim()) {
    errors.industry = "Industry / Business type is required";
  }

  // 3. Annual Revenue (Required if mandatory for policy line)
  const isRevenueMandatory = isCommercialFieldMandatory("annualRevenue", effectivePolicyType, regionCode);
  if (isRevenueMandatory) {
    if (form.annualRevenue === "" || form.annualRevenue == null) {
      errors.annualRevenue = "Annual revenue is required for underwriting";
    } else {
      const revCheck = validateIncome(form.annualRevenue);
      if (!revCheck.valid) {
        errors.annualRevenue = revCheck.message;
      }
    }
  } else if (form.annualRevenue !== "" && form.annualRevenue != null) {
    const revCheck = validateIncome(form.annualRevenue);
    if (!revCheck.valid) {
      errors.annualRevenue = revCheck.message;
    }
  }

  // 4. Employee Count (Required only if mandatory for policy line e.g. workforce / healthcare)
  const isEmpMandatory = isCommercialFieldMandatory("employeeCount", effectivePolicyType, regionCode);
  if (isEmpMandatory) {
    if (form.employeeCount === "" || form.employeeCount == null) {
      errors.employeeCount = "Employee count is required";
    } else {
      const empCheck = validateEmployeeCount(form.employeeCount);
      if (!empCheck.valid) {
        errors.employeeCount = empCheck.message;
      }
    }
  } else if (form.employeeCount !== "" && form.employeeCount != null) {
    const empCheck = validateEmployeeCount(form.employeeCount);
    if (!empCheck.valid) {
      errors.employeeCount = empCheck.message;
    }
  }

  // 5. Effective & Expiry Dates (Required)
  if (!form.effectiveDate) {
    errors.effectiveDate = "Effective date is required";
  }
  if (!form.expiryDate) {
    errors.expiryDate = "Expiry date is required";
  }
  if (form.effectiveDate && form.expiryDate) {
    const eff = new Date(form.effectiveDate);
    const exp = new Date(form.expiryDate);
    if (exp <= eff) {
      errors.expiryDate = "Expiry date must be after effective date";
    }
  }

  // 6. Business Registration (Required if incorporated or validated if entered)
  const regCheck = validateBusinessRegistration(
    form.businessRegistration || form.businessRegNo || form.taxId,
    form.businessType || form.entityType || form.industry || form.industryType || "",
    regionCode
  );
  if (!regCheck.valid) {
    errors.businessRegistration = regCheck.message;
  }

  // 7. Secondary Tax ID (Validated if entered)
  if (form.taxId && form.taxId.trim()) {
    const taxCheck = validateTaxRegistrationNo(form.taxId, regionCode);
    if (!taxCheck.valid) {
      errors.taxId = taxCheck.message;
    }
  }

  // 8. Risk Address (Required)
  if (!form.riskAddress || !String(form.riskAddress).trim()) {
    errors.riskAddress = "Risk address is required for property & liability coverage";
  } else {
    const addrCheck = validateAddressLine(form.riskAddress);
    if (!addrCheck.valid) {
      errors.riskAddress = addrCheck.message;
    }
  }

  // 9. Risk Postal Code (Required)
  if (!form.riskPostal || !String(form.riskPostal).trim()) {
    errors.riskPostal = "Risk postal code is required";
  } else {
    const postCheck = validatePostalCode(form.riskPostal, regionCode);
    if (!postCheck.valid) {
      errors.riskPostal = postCheck.message;
    }
  }

  // 10. Prior Insurer (Validated if entered)
  if (form.priorInsurer && form.priorInsurer.trim()) {
    const insCheck = validateInsurerName(form.priorInsurer);
    if (!insCheck.valid) {
      errors.priorInsurer = insCheck.message;
    }
  }

  // 11. Years Insured (Validated if entered)
  if (form.yearsInsured !== "" && form.yearsInsured != null) {
    const num = Number(form.yearsInsured);
    if (isNaN(num) || num < 0 || num > 99) {
      errors.yearsInsured = "Years insured must be between 0 and 99";
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Commercial Lines Quoting — Step 3 (Assets) Validator
 */
export function validateCommercialAssetsStep(data = {}, regionCode = "MY") {
  const errors = {};

  if (data.vehicles?.count) {
    const vCount = parseInt(data.vehicles.count, 10);
    if (isNaN(vCount) || vCount < 0) {
      errors.vehicleCount = "Vehicle count must be a positive number";
    }
  }
  if (data.vehicles?.totalValue) {
    const vVal = Number(String(data.vehicles.totalValue).replace(/,/g, ""));
    if (isNaN(vVal) || vVal < 0) {
      errors.vehicleValue = "Total fleet value must be a positive number";
    }
  }
  if (data.equipment?.value) {
    const eqVal = Number(String(data.equipment.value).replace(/,/g, ""));
    if (isNaN(eqVal) || eqVal < 0) {
      errors.equipmentValue = "Equipment value must be a positive number";
    }
  }
  if (data.stock?.value) {
    const stVal = Number(String(data.stock.value).replace(/,/g, ""));
    if (isNaN(stVal) || stVal < 0) {
      errors.stockValue = "Stock value must be a positive number";
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Commercial Lines Quoting — Step 4 (Liability) Validator
 */
export function validateCommercialLiabilityStep(data = {}, regionCode = "MY", policyType = "") {
  const errors = {};
  const pt = String(policyType || "").toLowerCase();
  const isMoney = pt.includes("money") || pt.includes("cash in transit") || pt.includes("cit") || pt.includes("burglary & money");
  const isCredit = pt.includes("trade credit") || pt.includes("credit insurance") || pt.includes("accounts receivable");
  if (isMoney || isCredit) {
    if (!data.deductible && !data.deductibleAmount) {
      errors.deductible = isCredit ? "Annual Aggregate Deductible (AAD) or NQL threshold is required" : "Deductible / Excess per loss is required";
    }
    return {
      valid: Object.keys(errors).length === 0,
      errors,
    };
  }

  const isMedMal = pt.includes("malpractice");
  const isPI = pt.includes("professional indemnity") || pt.includes("errors & omissions") || pt.includes("e&o") || pt.includes("professional liability");
  const isDO = pt.includes("directors & officers") || pt.includes("d&o") || pt.includes("directors and officers") || pt.includes("management liability");

  if (!data.glLimit || !String(data.glLimit).trim()) {
    errors.glLimit = isMedMal
      ? "Any One Claim (AOC) Indemnity limit is required"
      : isPI
      ? "Any One Claim (AOC) Limit of Indemnity is required"
      : isDO
      ? "Any One Claim (AOC) Wrongful Act Limit is required"
      : "General Liability occurrence limit is required";
  }

  if ((isMedMal || isPI || isDO) && (!data.retroactiveDate || !String(data.retroactiveDate).trim())) {
    errors.retroactiveDate = isMedMal
      ? "Retroactive date is mandatory for claims-made Medical Malpractice cover"
      : isPI
      ? "Retroactive date is mandatory for claims-made Professional Indemnity cover"
      : "Retroactive date is mandatory for claims-made Directors & Officers cover";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

// ─── 4. Strict Phone Number Rules per Region ──────────────────────────────────

export const REGIONAL_PHONE_RULES = {
  MY: {
    country: "Malaysia",
    dialCode: "+60",
    minLength: 9,
    maxLength: 10,
    prefixPattern: /^1[0-46-9]/,
    placeholder: "12-345 6789",
    formatHint: "9-10 digits starting with 1 (e.g. 12-345 6789)"
  },
  SG: {
    country: "Singapore",
    dialCode: "+65",
    minLength: 8,
    maxLength: 8,
    prefixPattern: /^[896]/,
    placeholder: "9123 4567",
    formatHint: "8 digits starting with 8, 9 (mobile) or 6 (landline)"
  },
  UAE: {
    country: "United Arab Emirates",
    dialCode: "+971",
    minLength: 9,
    maxLength: 9,
    prefixPattern: /^5[024568]|^[234679]/,
    placeholder: "50 123 4567",
    formatHint: "9 digits starting with 5 (e.g. 50 123 4567)"
  },
  IN: {
    country: "India",
    dialCode: "+91",
    minLength: 10,
    maxLength: 10,
    prefixPattern: /^[6-9]/,
    placeholder: "98765 43210",
    formatHint: "10 digits starting with 6, 7, 8, or 9"
  },
  US: {
    country: "United States",
    dialCode: "+1",
    minLength: 10,
    maxLength: 10,
    prefixPattern: /^[2-9]/,
    placeholder: "(415) 555-0199",
    formatHint: "10 digits with valid area code (e.g. (415) 555-0199)"
  },
  UK: {
    country: "United Kingdom",
    dialCode: "+44",
    minLength: 10,
    maxLength: 11,
    prefixPattern: /^7|^[12]/,
    placeholder: "7911 123456",
    formatHint: "10 digits mobile (starting with 7) or 10-11 national"
  },
  PH: {
    country: "Philippines",
    dialCode: "+63",
    minLength: 10,
    maxLength: 10,
    prefixPattern: /^9/,
    placeholder: "917 123 4567",
    formatHint: "10 digits starting with 9 (e.g. 917 123 4567)"
  },
  GLOBAL: {
    country: "Global",
    dialCode: "+",
    minLength: 7,
    maxLength: 15,
    prefixPattern: /^[1-9]/,
    placeholder: "1234567890",
    formatHint: "7 to 15 standard digits (E.164)"
  }
};

export function validateRegionalPhone(phone, regionCode = "MY") {
  if (!phone) return { valid: false, message: "Phone number is required" };
  const digits = String(phone).replace(/\D/g, "");
  const rule = REGIONAL_PHONE_RULES[regionCode] || REGIONAL_PHONE_RULES.GLOBAL;

  let nationalNumber = digits;
  const dialDigits = rule.dialCode.replace(/\D/g, "");
  if (dialDigits && nationalNumber.startsWith(dialDigits)) {
    nationalNumber = nationalNumber.slice(dialDigits.length);
  }

  if (nationalNumber.startsWith("0")) {
    nationalNumber = nationalNumber.slice(1);
  }

  if (nationalNumber.length < rule.minLength) {
    return {
      valid: false,
      message: `Too short: ${rule.country} phone numbers require at least ${rule.minLength} digits`
    };
  }
  if (nationalNumber.length > rule.maxLength) {
    return {
      valid: false,
      message: `Too long: ${rule.country} phone numbers cannot exceed ${rule.maxLength} digits`
    };
  }
  if (rule.prefixPattern && !rule.prefixPattern.test(nationalNumber)) {
    return {
      valid: false,
      message: `Invalid prefix: ${rule.formatHint}`
    };
  }

  return { valid: true, cleanNational: nationalNumber };
}

// ─── 5. Master ID Number Validator ────────────────────────────────────────────

export function validateIdNumber(idType, idNumber, regionCode = "MY", isCommercial = false, dob = null, gender = null) {
  if (!idNumber) return { valid: false, message: "ID Number is required" };
  const clean = String(idNumber).trim();
  const type = String(idType || "").toLowerCase();
  const reg = String(regionCode || "").toUpperCase();

  // Malaysia
  if (type.includes("mykad") || (reg === "MY" && (type.includes("identity card") || type.includes("nric")))) {
    return validateMalaysiaMyKad(clean, dob, gender);
  }
  if (type.includes("mypr") || type.includes("mykid")) {
    const d = clean.replace(/\D/g, "");
    if (d.length !== 12) return { valid: false, message: `${idType} must be exactly 12 digits` };
    return validateMalaysiaMyKad(clean, dob, gender);
  }
  if (type.includes("ssm")) {
    const d = clean.replace(/\s+/g, "");
    if (!/^\d{12}$/.test(d) && !/^\d{6,7}-[A-Z]$/i.test(d)) {
      return { valid: false, message: "SSM No. must be 12 digits (201901000001) or old format (123456-A)" };
    }
    return { valid: true };
  }

  // Singapore
  if (type.includes("nric") || type.includes("fin")) {
    return validateSingaporeNricFin(clean, dob);
  }
  if (type.includes("uen")) {
    const d = clean.replace(/\s+/g, "").toUpperCase();
    if (!/^\d{8,9}[A-Z]$/.test(d) && !/^\d{4}\d{5}[A-Z]$/.test(d) && !/^[TSR]\d{2}[A-Z]{2}\d{4}[A-Z]$/.test(d)) {
      return { valid: false, message: "Invalid Singapore UEN (e.g. 200812345K or T08LL1234A)" };
    }
    return { valid: true };
  }

  // UAE
  if (type.includes("emirates")) {
    return validateEmiratesId(clean, dob);
  }
  if (type.includes("trn")) {
    const d = clean.replace(/\D/g, "");
    if (d.length !== 15 || !d.startsWith("100")) {
      return { valid: false, message: "UAE TRN must be 15 digits starting with 100" };
    }
    return { valid: true };
  }

  // United Kingdom
  if (type.includes("driving licence") || type.includes("driver licence") || (reg === "UK" && (type.includes("licence") || type.includes("license")))) {
    return validateUkDrivingLicence(clean, dob, gender);
  }
  if (type.includes("nin") || type.includes("insurance number")) {
    return validateUkNin(clean);
  }

  // India
  if (type.includes("driving license") || type.includes("driver license") || (reg === "IN" && (type.includes("license") || type.includes("licence")))) {
    return validateIndiaDl(clean, dob);
  }
  if (type.includes("aadhaar")) {
    const d = clean.replace(/\D/g, "");
    if (d.length !== 12) return { valid: false, message: "Aadhaar must be exactly 12 digits" };
    if (!validateVerhoeffChecksum(d)) {
      return { valid: false, message: "Invalid Aadhaar number (checksum validation failed)" };
    }
    return { valid: true };
  }
  if (type.includes("pan")) {
    return validateIndiaPan(clean, isCommercial);
  }
  if (type.includes("gstin")) {
    const d = clean.replace(/\s+/g, "").toUpperCase();
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(d)) {
      return { valid: false, message: "Invalid GSTIN format (15 characters, e.g. 27AAPFU0939F1ZV)" };
    }
    return { valid: true };
  }

  // Philippines
  if (type.includes("philsys")) {
    const d = clean.replace(/\D/g, "");
    if (d.length !== 16) return { valid: false, message: "PhilSys ID must be exactly 16 digits" };
    return { valid: true };
  }
  if (type.includes("sss")) {
    const d = clean.replace(/\D/g, "");
    if (d.length !== 10) return { valid: false, message: "SSS No. must be 10 digits (XX-XXXXXXX-X)" };
    return { valid: true };
  }
  if (type.includes("driver license") || (reg === "PH" && (type.includes("license") || type.includes("licence")))) {
    return validatePhilippinesDl(clean, dob);
  }

  // United States
  if (type.includes("ssn")) {
    return validateUsSsn(clean);
  }
  if (type.includes("ein") || type.includes("fein")) {
    const d = clean.replace(/\D/g, "");
    if (d.length !== 9) return { valid: false, message: "EIN must be 9 digits (XX-XXXXXXX)" };
    return { valid: true };
  }

  // Passport (International)
  if (type.includes("passport")) {
    const d = clean.replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(d)) {
      return { valid: false, message: "Passport must be 6 to 12 alphanumeric characters" };
    }
    return { valid: true };
  }

  if (clean.length < 4) {
    return { valid: false, message: "ID number must be at least 4 characters" };
  }

  return { valid: true };
}

// ─── 6. Email & Postal Code Validators ────────────────────────────────────────

const VALID_TOP_LEVEL_DOMAINS = new Set([
  // Generic / Modern Tech
  "com", "org", "net", "edu", "gov", "mil", "int", "info", "biz", "name", "pro",
  "co", "io", "ai", "me", "app", "dev", "tech", "cloud", "agency", "digital",
  "online", "site", "store", "global", "live", "club", "xyz", "top", "vip", "icu",
  "expert", "solutions", "group", "consulting", "services", "company", "media",
  // Country-code TLDs (ccTLDs)
  "my", "sg", "ae", "in", "us", "uk", "ph", "ca", "au", "nz", "de", "fr", "jp",
  "cn", "hk", "tw", "id", "th", "vn", "za", "eu", "cc", "tv", "to", "fm", "so",
  "mobi", "asia", "ch", "it", "nl", "se", "no", "es", "br", "mx", "kr", "ru"
]);

export function validateEmailAddress(email) {
  if (!email) return { valid: false, message: "Email address is required" };
  const clean = String(email).trim().toLowerCase();

  // Basic RFC format
  const parts = clean.split("@");
  if (parts.length !== 2) {
    return { valid: false, message: "Please enter a valid email address (missing '@')" };
  }

  const [localPart, domainPart] = parts;
  if (!localPart || localPart.length > 64) {
    return { valid: false, message: "Invalid email username length" };
  }
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(localPart)) {
    return { valid: false, message: "Email username contains invalid characters" };
  }
  if (localPart.startsWith(".") || localPart.endsWith(".") || localPart.includes("..")) {
    return { valid: false, message: "Email cannot start, end, or contain consecutive dots" };
  }

  // Domain structure
  if (!domainPart || domainPart.length > 255 || !domainPart.includes(".")) {
    return { valid: false, message: "Email must include a valid domain (e.g. @example.com)" };
  }

  const domainLabels = domainPart.split(".");
  const tld = domainLabels[domainLabels.length - 1];

  // Common typo checks
  if (tld === "con" || tld === "cmo" || domainPart.endsWith("gmai.com") || domainPart.endsWith("gamil.com")) {
    return { valid: false, message: "Check domain for typos (e.g. .com instead of .con)" };
  }

  // TLD check: must be in recognized list or match standard 2-6 alphabetic valid ccTLD/gTLD
  if (!/^[a-z]{2,10}$/.test(tld) || (!VALID_TOP_LEVEL_DOMAINS.has(tld) && tld.length > 4)) {
    return { valid: false, message: `Invalid domain: '.${tld}' is not a recognized top-level domain` };
  }

  // Domain labels check
  for (const label of domainLabels) {
    if (!label || label.length > 63 || !/^[a-z0-9-]+$/.test(label) || label.startsWith("-") || label.endsWith("-")) {
      return { valid: false, message: "Email domain format is invalid" };
    }
  }

  return { valid: true };
}

export function validatePostalCode(postalCode, regionCode = "MY") {
  if (!postalCode) return { valid: true };
  const clean = String(postalCode).trim().toUpperCase();

  switch (regionCode) {
    case "MY":
      if (!/^\d{5}$/.test(clean)) return { valid: false, message: "Malaysian postcode must be exactly 5 digits (e.g. 50480)" };
      break;
    case "SG":
      if (!/^\d{6}$/.test(clean)) return { valid: false, message: "Singapore postal code must be exactly 6 digits (e.g. 238858)" };
      break;
    case "IN":
      if (!/^[1-9]\d{5}$/.test(clean)) return { valid: false, message: "Indian PIN code must be exactly 6 digits (e.g. 110001)" };
      break;
    case "US":
      if (!/^\d{5}(-\d{4})?$/.test(clean)) return { valid: false, message: "US ZIP code must be 5 digits (90210) or ZIP+4 (90210-1234)" };
      break;
    case "UK":
      if (!/^[A-Z]{1,2}[0-9R][0-9A-Z]?\s*[0-9][A-Z]{2}$/.test(clean)) {
        return { valid: false, message: "Invalid UK postcode (e.g. SW1A 1AA or EC1A 1BB)" };
      }
      break;
    case "PH":
      if (!/^\d{4}$/.test(clean)) return { valid: false, message: "Philippines postal ZIP code must be 4 digits (e.g. 1000)" };
      break;
    case "UAE":
      if (clean.length < 2 || clean.length > 15) {
        return { valid: false, message: "UAE Makani / P.O. Box must be 2 to 15 characters (e.g. 12345 67890 or P.O. Box 1234)" };
      }
      break;
    default:
      if (clean.length > 12) {
        return { valid: false, message: "Postal / ZIP code cannot exceed 12 characters" };
      }
      break;
  }
  return { valid: true };
}
