/**
 * src/lib/validation/idExtractors.js — PelSure RAIVE Engine
 * Cross-Field Intelligence & Auto-Extraction of DOB & Gender from National IDs
 * Comprehensive Regional Coverage: MY, UAE, SG, UK, IN, PH, US, GLOBAL
 */

/**
 * Universal date normalizer returning canonical YYYY-MM-DD
 */
export function normalizeDateToYmd(value) {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;

  // ISO with timestamp e.g. 1998-11-04T00:00:00.000Z
  const isoTime = s.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (isoTime) {
    const y = parseInt(isoTime[1], 10);
    if (y >= 1900 && y <= 2100) return `${isoTime[1]}-${isoTime[2]}-${isoTime[3]}`;
  }

  // 1. Strict Match ISO: YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const isoMatch = s.match(/^(\d{4})[\/\-.](0?[1-9]|1[0-2])[\/\-.](0?[1-9]|[12]\d|3[01])$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    if (y >= 1900 && y <= 2100) {
      return `${y}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
    }
  }

  // 2. Strict Match DMY: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY or DD MM YYYY
  const dmyMatch = s.match(/^(0?[1-9]|[12]\d|3[01])[\/\-. ](0?[1-9]|1[0-2])[\/\-. ](\d{4})$/);
  if (dmyMatch) {
    const y = parseInt(dmyMatch[3], 10);
    if (y >= 1900 && y <= 2100) {
      return `${y}-${dmyMatch[2].padStart(2, "0")}-${dmyMatch[1].padStart(2, "0")}`;
    }
  }

  // 3. Compact 8-digit without separators: YYYYMMDD
  if (/^\d{8}$/.test(s)) {
    const first4 = parseInt(s.slice(0, 4), 10);
    if (first4 >= 1900 && first4 <= 2100) {
      const m = s.slice(4, 6);
      const d = s.slice(6, 8);
      const mNum = parseInt(m, 10);
      const dNum = parseInt(d, 10);
      if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
        return `${first4}-${m}-${d}`;
      }
    }
  }

  return null;
}

/**
 * Universal gender normalizer returning "Male", "Female", or "Other"
 */
export function normalizeGender(genderStr) {
  if (!genderStr) return null;
  const g = String(genderStr).trim().toLowerCase();
  if (g.startsWith("m")) return "Male";
  if (g.startsWith("f")) return "Female";
  if (g.startsWith("o")) return "Other";
  return genderStr;
}

/**
 * 1. Extract DOB and Gender from Malaysian MyKad / MyPR / MyKID (YYMMDD-PB-###G)
 * Standard JPN century calculation:
 * - YY <= Current 2-digit Year (e.g. 26 in 2026) -> 2000 + YY
 * - YY > Current 2-digit Year (e.g. 95)          -> 1900 + YY
 */
export function extractFromMyKad(mykad) {
  const clean = String(mykad || "").replace(/\D/g, "");
  if (clean.length < 6) return null;

  const rawYy = parseInt(clean.slice(0, 2), 10);
  const mm = clean.slice(2, 4);
  const dd = clean.slice(4, 6);

  const mmNum = parseInt(mm, 10);
  const ddNum = parseInt(dd, 10);
  if (mmNum < 1 || mmNum > 12) return null;
  if (ddNum < 1 || ddNum > 31) return null;

  const curYear = new Date().getFullYear();
  const cur2Digit = curYear % 100;
  const yyyy = rawYy <= cur2Digit ? 2000 + rawYy : 1900 + rawYy;
  const isoDob = `${yyyy}-${mm}-${dd}`;

  let gender = null;
  if (clean.length === 12) {
    const lastDigit = parseInt(clean.slice(11, 12), 10);
    // Odd = Male, Even = Female
    gender = lastDigit % 2 !== 0 ? "Male" : "Female";
  }

  const pb = clean.length >= 8 ? clean.slice(6, 8) : null;

  return {
    dob: isoDob,
    gender,
    birthYear: yyyy,
    placeOfBirth: pb,
    extracted: true,
  };
}

/**
 * 2. Extract Birth Year from UAE Emirates ID (784-YYYY-XXXXXXX-Z)
 */
export function extractFromEmiratesId(eid) {
  const clean = String(eid || "").replace(/\D/g, "");
  if (clean.length < 7 || !clean.startsWith("784")) return null;
  const birthYear = parseInt(clean.slice(3, 7), 10);
  const curYear = new Date().getFullYear();
  if (birthYear >= 1900 && birthYear <= curYear) {
    return {
      birthYear,
      dobYear: `${birthYear}-01-01`,
      extracted: true,
    };
  }
  return null;
}

/**
 * 3. Extract Century / Year from Singapore NRIC / FIN (@0000000#)
 * S: Born before 2000
 * T: Born 2000 onwards; first 2 numeric digits represent 2-digit birth year (T04 -> 2004)
 * F: Pass issued before 2000
 * G: Pass issued 2000-2021
 * M: Pass issued 2022 onwards; first 2 digits represent issue year (M22 -> 2022)
 */
export function extractFromSingaporeNric(nric) {
  const clean = String(nric || "").trim().toUpperCase();
  if (!/^[STFGMN]\d{7}[A-Z]$/.test(clean)) return null;

  const prefix = clean[0];
  const digits = clean.slice(1, 8);
  const rawYy = parseInt(digits.slice(0, 2), 10);
  const curYear = new Date().getFullYear();
  const cur2Digit = curYear % 100;

  if (prefix === "T") {
    // If digits indicate a future year (e.g. T90 -> 2090), flag as invalid future series
    if (rawYy > cur2Digit) {
      return {
        series: "T",
        invalidFutureYear: true,
        extracted: true,
        hint: `'T${String(rawYy).padStart(2, "0")}' is a future year (20${String(rawYy).padStart(2, "0")}). For 19${String(rawYy).padStart(2, "0")}, use 'S${String(rawYy).padStart(2, "0")}'`,
      };
    }
    const birthYear = 2000 + rawYy;
    return {
      series: "T",
      birthYear,
      extracted: true,
      hint: `Born in ${birthYear}`,
    };
  }

  if (prefix === "S") {
    // In Singapore, for births registered between 1968 and 1999, the first 2 digits represent the birth year
    const isStandardBirthYear = rawYy >= 68 && rawYy <= 99;
    const birthYear = isStandardBirthYear ? 1900 + rawYy : null;
    return {
      series: "S",
      before2000: true,
      birthYear,
      extracted: true,
      hint: birthYear ? `Born in ${birthYear}` : "Born before 2000",
    };
  }

  if (prefix === "M") {
    const issueYear = 2000 + parseInt(digits.slice(0, 2), 10);
    return {
      series: "M",
      passIssueYear: issueYear,
      extracted: true,
      hint: `Pass issued in ${issueYear}`,
    };
  }

  return {
    series: prefix,
    extracted: true,
  };
}

/**
 * 4. Extract Exact DOB and Gender from UK Driving Licence (SSSSS-YYMMDD-II-C-CC)
 * GB driving licence encodes:
 * - Chars 1-5: First 5 letters of surname (padded with 9s)
 * - Char 6: Decade of birth year (e.g. 8 for 1985)
 * - Chars 7-8: Month of birth (01-12 for Male, 51-62 for Female)
 * - Chars 9-10: Day of birth (01-31)
 * - Char 11: Single year digit of birth year (e.g. 5 for 1985 -> decade 8, year 5)
 */
export function extractFromUkDrivingLicence(dl) {
  const clean = String(dl || "").replace(/\s+/g, "").toUpperCase();
  if (clean.length < 16) return null;

  const decade = parseInt(clean[5], 10);
  const rawMonth = parseInt(clean.slice(6, 8), 10);
  const day = parseInt(clean.slice(8, 10), 10);
  const yearDigit = parseInt(clean[10], 10);

  if (isNaN(decade) || isNaN(rawMonth) || isNaN(day) || isNaN(yearDigit)) return null;

  let gender = "Male";
  let month = rawMonth;
  if (rawMonth >= 51 && rawMonth <= 62) {
    gender = "Female";
    month = rawMonth - 50;
  } else if (rawMonth < 1 || rawMonth > 12) {
    return null;
  }

  if (day < 1 || day > 31) return null;

  const curYear = new Date().getFullYear();
  const cur2Digit = curYear % 100;
  const twoDigitYear = decade * 10 + yearDigit;
  const fullYear = twoDigitYear <= cur2Digit ? 2000 + twoDigitYear : 1900 + twoDigitYear;

  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const isoDob = `${fullYear}-${mm}-${dd}`;

  return {
    dob: isoDob,
    gender,
    birthYear: fullYear,
    extracted: true,
  };
}

/**
 * 5. Extract Issue Year from India Driving Licence (SS-RR-YYYY-NNNNNNN)
 * Age at issue must be at least 18
 */
export function extractFromIndiaDl(dl) {
  const clean = String(dl || "").replace(/[\s-]/g, "").toUpperCase();
  const match = clean.match(/^[A-Z]{2}\d{2}(\d{4})\d{7}$/);
  if (!match) return null;

  const issueYear = parseInt(match[1], 10);
  const curYear = new Date().getFullYear();
  if (issueYear >= 1950 && issueYear <= curYear) {
    return {
      issueYear,
      minBirthYear: issueYear - 18,
      extracted: true,
    };
  }
  return null;
}

/**
 * 6. Extract Issue Year from Philippines Driver License (A01-YY-NNNNNN)
 * Age at issue must be at least 17
 */
export function extractFromPhilippinesDl(dl) {
  const clean = String(dl || "").replace(/[\s-]/g, "").toUpperCase();
  const match = clean.match(/^[A-Z]\d{2}(\d{2})\d{6}$/);
  if (!match) return null;

  const rawYy = parseInt(match[1], 10);
  const curYear = new Date().getFullYear();
  const cur2Digit = curYear % 100;
  const issueYear = rawYy <= cur2Digit ? 2000 + rawYy : 1900 + rawYy;

  return {
    issueYear,
    minBirthYear: issueYear - 17,
    extracted: true,
  };
}

/**
 * Master Smart Extractor
 */
export function extractIdentityMetadata(idType, idNumber, regionCode = "MY") {
  if (!idNumber) return null;
  const type = String(idType || "").toLowerCase();
  const reg = String(regionCode || "").toUpperCase();

  // Malaysia
  if (reg === "MY" || type.includes("mykad") || type.includes("mypr") || type.includes("mykid")) {
    if (!type.includes("passport") && !type.includes("ssm")) {
      return extractFromMyKad(idNumber);
    }
  }

  // UAE
  if (reg === "UAE" || type.includes("emirates")) {
    return extractFromEmiratesId(idNumber);
  }

  // Singapore
  if (reg === "SG" || type.includes("nric") || type.includes("fin")) {
    return extractFromSingaporeNric(idNumber);
  }

  // United Kingdom
  if (reg === "UK" || type.includes("driving licence") || type.includes("driver licence")) {
    if (type.includes("licence") || type.includes("license")) {
      return extractFromUkDrivingLicence(idNumber);
    }
  }

  // India
  if (reg === "IN" || (type.includes("driving license") && reg === "IN")) {
    return extractFromIndiaDl(idNumber);
  }

  // Philippines
  if (reg === "PH" && (type.includes("driver license") || type.includes("license"))) {
    return extractFromPhilippinesDl(idNumber);
  }

  return null;
}

/**
 * Bi-Directional Cross-Match Verifier
 * Verifies parity between ID Number, Date of Birth, and Gender
 * Returns: { valid: boolean, errors: { dob?, gender?, idNumber? }, extracted: any }
 */
export function verifyIdentityCrossMatch({ idType, idNumber, dob = null, gender = null, regionCode = "MY" }) {
  const extracted = extractIdentityMetadata(idType, idNumber, regionCode);
  if (!extracted || !idNumber) {
    return { valid: true, errors: {}, extracted: null };
  }

  const errors = {};
  const normDob = normalizeDateToYmd(dob);
  const normGender = normalizeGender(gender);
  const label = idType || "Government ID";

  // 1. DOB Cross-Check
  if (normDob) {
    // Exact Date Check (Malaysia MyKad, UK Driving Licence)
    if (extracted.dob && normDob !== extracted.dob) {
      const msg = `Date of birth (${normDob}) does not match ${label} birth date (${extracted.dob})`;
      errors.dob = msg;
      errors.idNumber = msg;
    }

    // Exact Birth Year Check (UAE Emirates ID)
    if (extracted.birthYear && !extracted.dob && extracted.series !== "S" && extracted.series !== "T") {
      const dobYear = parseInt(normDob.slice(0, 4), 10);
      if (dobYear !== extracted.birthYear) {
        const msg = `Birth year in ${label} (${extracted.birthYear}) does not match Date of Birth year (${dobYear})`;
        errors.dob = msg;
        errors.idNumber = msg;
      }
    }

    // Singapore Century & Series Year Check
    if (extracted.series === "T") {
      const dobYear = parseInt(normDob.slice(0, 4), 10);
      if (dobYear < 2000) {
        const msg = `NRIC series 'T' is for individuals born in 2000 or later (DOB year is ${dobYear})`;
        errors.dob = msg;
        errors.idNumber = msg;
      } else if (extracted.birthYear && (dobYear % 100) !== (extracted.birthYear % 100)) {
        const msg = `NRIC 'T' series digits (${String(extracted.birthYear % 100).padStart(2, "0")}) do not match DOB year (${dobYear})`;
        errors.dob = msg;
        errors.idNumber = msg;
      }
    } else if (extracted.series === "S") {
      const dobYear = parseInt(normDob.slice(0, 4), 10);
      if (dobYear >= 2000) {
        const msg = `NRIC series 'S' is for individuals born before 2000 (DOB year is ${dobYear})`;
        errors.dob = msg;
        errors.idNumber = msg;
      } else if (extracted.birthYear && dobYear !== extracted.birthYear) {
        const msg = `NRIC 'S' series year (${extracted.birthYear}) does not match DOB year (${dobYear})`;
        errors.dob = msg;
        errors.idNumber = msg;
      }
    }

    // Chronological Driving Licence Issue Age Check (India, Philippines)
    if (extracted.minBirthYear != null && extracted.issueYear != null) {
      const dobYear = parseInt(normDob.slice(0, 4), 10);
      if (dobYear > extracted.minBirthYear) {
        const minAge = extracted.issueYear - extracted.minBirthYear;
        const msg = `${label} issue year (${extracted.issueYear}) is chronologically invalid for client born in ${dobYear} (driver must be at least ${minAge} years old at issue)`;
        errors.dob = msg;
        errors.idNumber = msg;
      }
    }
  }

  // 2. Gender Cross-Check (Malaysia MyKad, UK Driving Licence)
  if (normGender && normGender !== "Other" && extracted.gender) {
    if (normGender !== extracted.gender) {
      const msg = `Selected gender (${normGender}) does not match ${label} gender (${extracted.gender})`;
      errors.gender = msg;
      if (!errors.idNumber) {
        errors.idNumber = msg;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    extracted,
  };
}
