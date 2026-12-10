/**
 * src/lib/validation/masks.js — PelSure RAIVE Engine
 * Live Keystroke Masking & Smart Paste Normalizers
 */

/**
 * Apply input mask as user types
 * @param {string} value - Raw input
 * @param {string} type - ID type or field type ('mykad', 'emirates', 'phone', 'ssn', 'aadhaar', 'postcode')
 * @param {string} regionCode - Active region ('MY', 'SG', 'UAE', 'IN', 'US', 'UK', 'PH')
 * @returns {string} Formatted masked string
 */
export function applyInputMask(value, type, regionCode = "MY") {
  if (!value) return "";
  const raw = String(value);
  const t = String(type || "").toLowerCase();

  // 1. Malaysia MyKad: 000000-00-0000 (12 digits)
  if (t.includes("mykad") || (regionCode === "MY" && t.includes("idnumber"))) {
    const digits = raw.replace(/\D/g, "").slice(0, 12);
    if (digits.length <= 6) return digits;
    if (digits.length <= 8) return `${digits.slice(0, 6)}-${digits.slice(6)}`;
    return `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 12)}`;
  }

  // 2. UAE Emirates ID: 784-YYYY-XXXXXXX-Z (15 digits)
  if (t.includes("emirates") || (regionCode === "UAE" && t.includes("idnumber"))) {
    const digits = raw.replace(/\D/g, "").slice(0, 15);
    if (digits.length <= 3) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    if (digits.length <= 14) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 14)}-${digits.slice(14, 15)}`;
  }

  // Driver License / State ID: Clean alphanumeric, uppercase
  if (t.includes("driver") || t.includes("licence") || t.includes("license") || t.includes("state id")) {
    return raw.replace(/[^a-zA-Z0-9-]/g, "").toUpperCase().slice(0, 16);
  }

  // 3. US SSN: 000-00-0000 (9 digits)
  if (t.includes("ssn") || (regionCode === "US" && (t.includes("cpfepfno") || t.includes("socialfund")))) {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    if (digits.length <= 3) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5, 9)}`;
  }

  // 4. US EIN: 00-0000000 (9 digits)
  if (t.includes("ein") || t.includes("fein")) {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}-${digits.slice(2, 9)}`;
  }

  // 5. India Aadhaar: 0000 0000 0000 (12 digits)
  if (t.includes("aadhaar")) {
    const digits = raw.replace(/\D/g, "").slice(0, 12);
    if (digits.length <= 4) return digits;
    if (digits.length <= 8) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
  }

  // 6. India PAN: Uppercase alphanumeric (10 chars)
  if (t.includes("pan")) {
    return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 10);
  }

  // 7. Singapore NRIC/FIN: Uppercase 9 chars
  if (t.includes("nric") || t.includes("fin")) {
    return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 9);
  }

  // 8. Phone Number Live Masking per Region
  if (t.includes("phone") || t.includes("whatsapp")) {
    const digits = raw.replace(/\D/g, "");

    // Malaysia Phone: 12-345 6789 (9-10 digits)
    if (regionCode === "MY") {
      const clean = digits.startsWith("60") ? digits.slice(2) : digits.startsWith("0") ? digits.slice(1) : digits;
      const limited = clean.slice(0, 10);
      if (limited.length <= 2) return limited;
      if (limited.length <= 5) return `${limited.slice(0, 2)}-${limited.slice(2)}`;
      return `${limited.slice(0, 2)}-${limited.slice(2, 5)} ${limited.slice(5)}`;
    }

    // Singapore Phone: 9123 4567 (8 digits)
    if (regionCode === "SG") {
      const clean = digits.startsWith("65") ? digits.slice(2) : digits;
      const limited = clean.slice(0, 8);
      if (limited.length <= 4) return limited;
      return `${limited.slice(0, 4)} ${limited.slice(4)}`;
    }

    // UAE Phone: 50 123 4567 (9 digits)
    if (regionCode === "UAE") {
      const clean = digits.startsWith("971") ? digits.slice(3) : digits.startsWith("0") ? digits.slice(1) : digits;
      const limited = clean.slice(0, 9);
      if (limited.length <= 2) return limited;
      if (limited.length <= 5) return `${limited.slice(0, 2)} ${limited.slice(2)}`;
      return `${limited.slice(0, 2)} ${limited.slice(2, 5)} ${limited.slice(5)}`;
    }

    // India Phone: 98765 43210 (10 digits)
    if (regionCode === "IN") {
      const clean = digits.startsWith("91") ? digits.slice(2) : digits.startsWith("0") ? digits.slice(1) : digits;
      const limited = clean.slice(0, 10);
      if (limited.length <= 5) return limited;
      return `${limited.slice(0, 5)} ${limited.slice(5)}`;
    }

    // US Phone: (415) 555-0199 (10 digits)
    if (regionCode === "US") {
      const clean = digits.startsWith("1") ? digits.slice(1) : digits;
      const limited = clean.slice(0, 10);
      if (limited.length <= 3) return limited;
      if (limited.length <= 6) return `(${limited.slice(0, 3)}) ${limited.slice(3)}`;
      return `(${limited.slice(0, 3)}) ${limited.slice(3, 6)}-${limited.slice(6)}`;
    }

    // UK Phone: 7911 123456 (10-11 digits)
    if (regionCode === "UK") {
      const clean = digits.startsWith("44") ? digits.slice(2) : digits.startsWith("0") ? digits.slice(1) : digits;
      const limited = clean.slice(0, 11);
      if (limited.length <= 4) return limited;
      return `${limited.slice(0, 4)} ${limited.slice(4)}`;
    }

    // Philippines Phone: 917 123 4567 (10 digits)
    if (regionCode === "PH") {
      const clean = digits.startsWith("63") ? digits.slice(2) : digits.startsWith("0") ? digits.slice(1) : digits;
      const limited = clean.slice(0, 10);
      if (limited.length <= 3) return limited;
      if (limited.length <= 6) return `${limited.slice(0, 3)} ${limited.slice(3)}`;
      return `${limited.slice(0, 3)} ${limited.slice(3, 6)} ${limited.slice(6)}`;
    }

    return digits.slice(0, 15);
  }

  // 9. Postcode Live Masking per Region
  if (t.includes("postcode") || t.includes("postal")) {
    if (regionCode === "MY") return raw.replace(/\D/g, "").slice(0, 5);
    if (regionCode === "SG") return raw.replace(/\D/g, "").slice(0, 6);
    if (regionCode === "IN") return raw.replace(/\D/g, "").slice(0, 6);
    if (regionCode === "US") {
      const d = raw.replace(/\D/g, "").slice(0, 9);
      if (d.length <= 5) return d;
      return `${d.slice(0, 5)}-${d.slice(5)}`;
    }
    if (regionCode === "PH") return raw.replace(/\D/g, "").slice(0, 4);
    if (regionCode === "UK") return raw.replace(/[^a-zA-Z0-9\s]/g, "").toUpperCase().slice(0, 8);
    if (regionCode === "UAE") return raw.replace(/[^a-zA-Z0-9\s.\-]/g, "").slice(0, 15);
    return raw.replace(/[^a-zA-Z0-9\s-]/g, "").toUpperCase().slice(0, 12);
  }

  // 10. Business Registration Live Masking per Region
  if (t.includes("businessreg") || t.includes("taxid") || t.includes("ssm") || t.includes("uen") || t.includes("tradelicense") || t.includes("crn") || t.includes("cin")) {
    const clean = raw.trim().toUpperCase();
    if (regionCode === "MY") {
      return clean.replace(/[^0-9A-Z-]/g, "").slice(0, 14);
    }
    if (regionCode === "SG") {
      return clean.replace(/[^0-9A-Z]/g, "").slice(0, 10);
    }
    if (regionCode === "US") {
      const digits = clean.replace(/\D/g, "").slice(0, 9);
      if (digits.length <= 2) return digits;
      return `${digits.slice(0, 2)}-${digits.slice(2, 9)}`;
    }
    if (regionCode === "UK") {
      return clean.replace(/[^0-9A-Z]/g, "").slice(0, 8);
    }
    if (regionCode === "IN") {
      return clean.replace(/[^0-9A-Z-]/g, "").slice(0, 21);
    }
    if (regionCode === "UAE") {
      return clean.replace(/[^0-9A-Z-]/g, "").slice(0, 20);
    }
    if (regionCode === "PH") {
      return clean.replace(/[^0-9A-Z-]/g, "").slice(0, 15);
    }
    return clean.slice(0, 30);
  }

  // 11. Tax Registration (SST / GST / TRN / VAT) Live Masking per Region
  if (t.includes("sst") || t.includes("gst") || t.includes("trn") || t.includes("vat")) {
    const clean = raw.trim().toUpperCase();
    if (regionCode === "MY") {
      // Customs SST: W10-1808-12345678
      const alnum = clean.replace(/[^0-9A-Z]/g, "").slice(0, 15);
      if (alnum.length <= 3) return alnum;
      if (alnum.length <= 7) return `${alnum.slice(0, 3)}-${alnum.slice(3)}`;
      return `${alnum.slice(0, 3)}-${alnum.slice(3, 7)}-${alnum.slice(7, 15)}`;
    }
    if (regionCode === "UAE") {
      return clean.replace(/\D/g, "").slice(0, 15);
    }
    if (regionCode === "IN") {
      return clean.replace(/[^0-9A-Z]/g, "").slice(0, 15);
    }
    if (regionCode === "SG") {
      return clean.replace(/[^0-9A-Z-]/g, "").slice(0, 15);
    }
    if (regionCode === "UK") {
      return clean.replace(/[^0-9A-Z\s]/g, "").slice(0, 14);
    }
    if (regionCode === "PH") {
      const d = clean.replace(/\D/g, "").slice(0, 12);
      if (d.length <= 3) return d;
      if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
      if (d.length <= 9) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
      return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6, 9)}-${d.slice(9, 12)}`;
    }
    return clean.slice(0, 25);
  }

  return raw;
}

/**
 * Smart Paste Cleaner: Normalizes messy pasted strings (WhatsApp links, brackets, leading zeros)
 */
export function normalizePastedInput(pastedText, fieldType, regionCode = "MY") {
  if (!pastedText || typeof pastedText !== "string") return "";
  let text = pastedText.trim();

  // If phone, extract actual digits and strip country code if already represented
  if (fieldType === "phone" || fieldType === "whatsapp") {
    // Strip WhatsApp URL prefixes: e.g. "https://wa.me/60123456789"
    text = text.replace(/https?:\/\/wa\.me\//i, "").replace(/https?:\/\/api\.whatsapp\.com\S+/i, "");
    let digits = text.replace(/\D/g, "");

    const dialCodes = {
      MY: "60", SG: "65", UAE: "971", IN: "91", US: "1", UK: "44", PH: "63"
    };
    const code = dialCodes[regionCode];
    if (code && digits.startsWith(code)) {
      digits = digits.slice(code.length);
    }
    if (digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    return applyInputMask(digits, "phone", regionCode);
  }

  // If ID Number, apply appropriate mask
  if (fieldType === "idNumber" || fieldType === "id") {
    return applyInputMask(text, "idNumber", regionCode);
  }

  return text;
}
