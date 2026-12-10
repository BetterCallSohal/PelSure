/**
 * Quote Form & Client Helpers & Region-Aware Dynamic Adapters
 * Maintains 100% backward compatibility for Malaysia (MY) while dynamically
 * adapting labels, currency prefixes, NCD bands, carriers, and placeholders for all regions.
 */

export const CARRIERS_BY_REGION = {
  MY: [
    { id: "allianz", name: "Allianz Malaysia", enabled: true, isCustom: false },
    { id: "etiqa", name: "Etiqa Insurance", enabled: false, isCustom: false },
    { id: "zurich", name: "Zurich Insurance", enabled: false, isCustom: false },
    { id: "msig", name: "MSIG Malaysia", enabled: false, isCustom: false },
    { id: "tokio-marine", name: "Tokio Marine Malaysia", enabled: false, isCustom: false },
    { id: "berjaya-sompo", name: "Berjaya Sompo", enabled: false, isCustom: false },
    { id: "kurnia", name: "Kurnia / AmGeneral", enabled: false, isCustom: false },
    { id: "takaful-malaysia", name: "Takaful Malaysia", enabled: false, isCustom: false },
    { id: "rhb-insurance", name: "RHB Insurance", enabled: false, isCustom: false },
    { id: "lonpac", name: "Lonpac Insurance", enabled: false, isCustom: false },
  ],
  SG: [
    { id: "ntuc-income", name: "NTUC Income", enabled: true, isCustom: false },
    { id: "great-eastern", name: "Great Eastern", enabled: false, isCustom: false },
    { id: "aia-sg", name: "AIA Singapore", enabled: false, isCustom: false },
    { id: "singlife", name: "Singlife with Aviva", enabled: false, isCustom: false },
    { id: "msig-sg", name: "MSIG Singapore", enabled: false, isCustom: false },
    { id: "direct-asia", name: "DirectAsia", enabled: false, isCustom: false },
    { id: "etiqa-sg", name: "Etiqa Singapore", enabled: false, isCustom: false },
    { id: "prudential-sg", name: "Prudential Singapore", enabled: false, isCustom: false },
    { id: "tokio-marine-sg", name: "Tokio Marine SG", enabled: false, isCustom: false },
    { id: "aig-sg", name: "AIG Singapore", enabled: false, isCustom: false },
  ],
  UAE: [
    { id: "sukoon", name: "Sukoon (Oman Insurance)", enabled: true, isCustom: false },
    { id: "orient", name: "Orient Insurance", enabled: false, isCustom: false },
    { id: "adnic", name: "Abu Dhabi National (ADNIC)", enabled: false, isCustom: false },
    { id: "gig-gulf", name: "GIG Gulf (AXA)", enabled: false, isCustom: false },
    { id: "daman", name: "Daman National Health", enabled: false, isCustom: false },
    { id: "emirates-ins", name: "Emirates Insurance", enabled: false, isCustom: false },
    { id: "qatar-ins", name: "Qatar Insurance (QIC)", enabled: false, isCustom: false },
    { id: "al-sagr", name: "Al Sagr National", enabled: false, isCustom: false },
  ],
  AE: [
    { id: "sukoon", name: "Sukoon (Oman Insurance)", enabled: true, isCustom: false },
    { id: "orient", name: "Orient Insurance", enabled: false, isCustom: false },
    { id: "adnic", name: "Abu Dhabi National (ADNIC)", enabled: false, isCustom: false },
    { id: "gig-gulf", name: "GIG Gulf (AXA)", enabled: false, isCustom: false },
    { id: "daman", name: "Daman National Health", enabled: false, isCustom: false },
    { id: "emirates-ins", name: "Emirates Insurance", enabled: false, isCustom: false },
    { id: "qatar-ins", name: "Qatar Insurance (QIC)", enabled: false, isCustom: false },
    { id: "al-sagr", name: "Al Sagr National", enabled: false, isCustom: false },
  ],
  AU: [
    { id: "qbe", name: "QBE Insurance", enabled: true, isCustom: false },
    { id: "suncorp", name: "Suncorp Insurance", enabled: false, isCustom: false },
    { id: "iag", name: "IAG (NRMA / CGU)", enabled: false, isCustom: false },
    { id: "allianz-au", name: "Allianz Australia", enabled: false, isCustom: false },
    { id: "youi", name: "Youi", enabled: false, isCustom: false },
    { id: "aami", name: "AAMI", enabled: false, isCustom: false },
    { id: "zurich-au", name: "Zurich Australia", enabled: false, isCustom: false },
    { id: "chubb-au", name: "Chubb Australia", enabled: false, isCustom: false },
  ],
  IN: [
    { id: "lic", name: "LIC of India", enabled: true, isCustom: false },
    { id: "hdfc-ergo", name: "HDFC ERGO", enabled: false, isCustom: false },
    { id: "icici-lombard", name: "ICICI Lombard", enabled: false, isCustom: false },
    { id: "bajaj-allianz", name: "Bajaj Allianz", enabled: false, isCustom: false },
    { id: "new-india", name: "New India Assurance", enabled: false, isCustom: false },
    { id: "star-health", name: "Star Health", enabled: false, isCustom: false },
    { id: "tata-aig", name: "Tata AIG", enabled: false, isCustom: false },
    { id: "sbi-general", name: "SBI General Insurance", enabled: false, isCustom: false },
  ],
  PH: [
    { id: "pioneer", name: "Pioneer Insurance", enabled: true, isCustom: false },
    { id: "malayan", name: "Malayan Insurance", enabled: false, isCustom: false },
    { id: "bpi-ms", name: "BPI / MS Insurance", enabled: false, isCustom: false },
    { id: "fpg", name: "FPG Insurance", enabled: false, isCustom: false },
    { id: "prudential-guarantee", name: "Prudential Guarantee", enabled: false, isCustom: false },
    { id: "standard-ins", name: "Standard Insurance", enabled: false, isCustom: false },
    { id: "sunlife-ph", name: "Sun Life Philippines", enabled: false, isCustom: false },
    { id: "aia-ph", name: "AIA Philippines", enabled: false, isCustom: false },
  ],
  US: [
    { id: "statefarm", name: "State Farm", enabled: true, isCustom: false },
    { id: "geico", name: "GEICO", enabled: false, isCustom: false },
    { id: "progressive", name: "Progressive", enabled: false, isCustom: false },
    { id: "allstate", name: "Allstate", enabled: false, isCustom: false },
    { id: "travelers", name: "Travelers", enabled: false, isCustom: false },
    { id: "nationwide", name: "Nationwide", enabled: false, isCustom: false },
    { id: "liberty-mutual", name: "Liberty Mutual", enabled: false, isCustom: false },
    { id: "farmers", name: "Farmers Insurance", enabled: false, isCustom: false },
  ],
  UK: [
    { id: "aviva", name: "Aviva", enabled: true, isCustom: false },
    { id: "directline", name: "Direct Line", enabled: false, isCustom: false },
    { id: "admiral", name: "Admiral", enabled: false, isCustom: false },
    { id: "axa-uk", name: "AXA UK", enabled: false, isCustom: false },
    { id: "rsa", name: "RSA Insurance", enabled: false, isCustom: false },
    { id: "churchill", name: "Churchill", enabled: false, isCustom: false },
    { id: "hastings", name: "Hastings Direct", enabled: false, isCustom: false },
    { id: "lv", name: "LV= General Insurance", enabled: false, isCustom: false },
  ],
  GLOBAL: [
    { id: "allianz-global", name: "Allianz Global", enabled: true, isCustom: false },
    { id: "axa-global", name: "AXA", enabled: false, isCustom: false },
    { id: "zurich-global", name: "Zurich", enabled: false, isCustom: false },
    { id: "chubb", name: "Chubb", enabled: false, isCustom: false },
    { id: "aig-global", name: "AIG", enabled: false, isCustom: false },
    { id: "generali", name: "Generali", enabled: false, isCustom: false },
  ]
};

export function getCarriersForCountry(countryCode = "MY") {
  const code = (countryCode || "MY").toUpperCase();
  return CARRIERS_BY_REGION[code] || CARRIERS_BY_REGION["MY"];
}

export function getCurrencyPrefix(settings, fallback = "RM") {
  if (settings?.currencySymbol) return settings.currencySymbol;
  return fallback;
}

export function getMotorNcdOptions(preset, countryCode) {
  if (preset?.ncdOptions && Array.isArray(preset.ncdOptions) && preset.ncdOptions.length > 0) {
    return preset.ncdOptions.map(String);
  }
  const code = (countryCode || preset?.countryCode || preset?.code || "MY").toUpperCase();
  switch (code) {
    case "SG":
      return ["0", "10", "20", "30", "40", "50"];
    case "IN":
      return ["0", "20", "25", "35", "45", "50"];
    case "UK":
      return ["0", "1", "2", "3", "4", "5", "9+ Years"];
    case "US":
      return ["Standard", "Preferred", "Clean Record", "Accident Forgiveness"];
    default:
      return ["0", "25", "30", "38.33", "45", "55"];
  }
}

export function getNcdLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "IN":
      return "NCB % (No Claim Bonus)";
    case "US":
      return "Rating Tier / Clean Record";
    case "UK":
      return "NCD (Years No Claims)";
    default:
      return "NCD % (No Claim Discount)";
  }
}

export function getDriverIdLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "IC / MyKad No";
    case "SG":
      return "NRIC / FIN";
    case "UAE":
      return "Emirates ID";
    case "IN":
      return "Aadhaar / PAN";
    case "US":
      return "SSN (Social Security)";
    case "UK":
      return "National Insurance No (NIN)";
    case "PH":
      return "PhilSys ID / TIN";
    default:
      return "National ID / Passport";
  }
}

export function getDriverIdPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. 901231-14-5678";
    case "SG":
      return "e.g. S1234567A";
    case "UAE":
      return "e.g. 784-1990-1234567-1";
    case "IN":
      return "e.g. 1234 5678 9012";
    case "US":
      return "e.g. 123-45-6789";
    case "UK":
      return "e.g. QQ 12 34 56 A";
    case "PH":
      return "e.g. 1234-5678-9012-3456";
    default:
      return "e.g. ID / Document Number";
  }
}

export function getSocialFundLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "EPF / SOCSO No";
    case "SG":
      return "CPF No";
    case "IN":
      return "EPFO / UAN";
    case "US":
      return "SSN (Social Security)";
    case "UK":
      return "National Insurance No";
    case "PH":
      return "SSS / GSIS No";
    case "UAE":
      return "Social Security / EGPF";
    default:
      return "Social Security / Fund No";
  }
}

export function getSocialFundHint(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "US":
      return "Numbers only (9 digits SSN, e.g. 123-45-6789)";
    case "MY":
      return "Numbers only (EPF / SOCSO / Fund No, max 12 digits)";
    case "SG":
      return "Alphanumeric (CPF No, max 12 chars)";
    case "IN":
      return "Numbers only (EPFO / UAN 12 digits)";
    case "UK":
      return "Alphanumeric (National Insurance Number)";
    case "PH":
      return "Numbers only (SSS / GSIS No, 10-11 digits)";
    case "UAE":
      return "Numbers only (Social Security / EGPF No)";
    default:
      return "Social Security / Retirement fund identification number";
  }
}

export function getSocialFundMaxLength(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "US":
      return 11; // Formatted 123-45-6789
    case "MY":
      return 12;
    case "SG":
      return 12;
    case "IN":
      return 12;
    case "UK":
      return 13;
    case "PH":
      return 12;
    default:
      return 15;
  }
}

export function getSocialFundPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "US":
      return "e.g. 123-45-6789";
    case "MY":
      return "e.g. 12345678";
    case "SG":
      return "e.g. S1234567A";
    case "IN":
      return "e.g. 100123456789";
    case "UK":
      return "e.g. QQ 12 34 56 A";
    default:
      return "Optional";
  }
}

export function getDefaultNationality(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "Malaysian";
    case "SG":
      return "Singaporean";
    case "UAE":
    case "AE":
      return "Emirati";
    case "IN":
      return "Indian";
    case "US":
      return "American";
    case "UK":
    case "GB":
      return "British";
    case "PH":
      return "Filipino";
    case "AU":
      return "Australian";
    case "NZ":
      return "New Zealander";
    case "CA":
      return "Canadian";
    case "SA":
      return "Saudi";
    case "ID":
      return "Indonesian";
    case "TH":
      return "Thai";
    case "VN":
      return "Vietnamese";
    default:
      return "Malaysian";
  }
}

export function getNationalityPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. Malaysian";
    case "SG":
      return "e.g. Singaporean";
    case "UAE":
      return "e.g. Emirati / Resident";
    case "IN":
      return "e.g. Indian";
    case "US":
      return "e.g. American";
    case "UK":
      return "e.g. British";
    case "PH":
      return "e.g. Filipino";
    default:
      return "e.g. Citizen / Resident";
  }
}

export function getNamePlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. Tan Ah Kow";
    case "SG":
      return "e.g. Lim Soo Heng";
    case "UAE":
      return "e.g. Ahmed Al-Maktoum";
    case "IN":
      return "e.g. Rahul Sharma";
    case "US":
      return "e.g. John Smith";
    case "UK":
      return "e.g. James Wilson";
    case "PH":
      return "e.g. Juan dela Cruz";
    default:
      return "e.g. Full Name";
  }
}

export function getTaxRegLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "SST Registration No (Customs)";
    case "SG":
      return "GST Registration No";
    case "UAE":
      return "Tax Registration No (TRN)";
    case "IN":
      return "GSTIN (GST Number)";
    case "US":
      return "State Sales Tax ID";
    case "UK":
      return "VAT Registration No";
    case "PH":
      return "BIR TIN (Tax ID No)";
    default:
      return "Tax / VAT Registration No";
  }
}

export function getTaxRegPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. W10-1808-12345678";
    case "SG":
      return "e.g. M90369876X";
    case "UAE":
      return "e.g. 100234567800003";
    case "IN":
      return "e.g. 27AAPFU0939F1ZV";
    case "US":
      return "e.g. State Sales Tax ID";
    case "UK":
      return "e.g. GB 123 4567 89";
    case "PH":
      return "e.g. 123-456-789-000";
    default:
      return "e.g. Tax / VAT ID";
  }
}

export function getTaxRegHint(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "Letters & Numbers with hyphens (e.g. W10-1808-12345678)";
    case "SG":
      return "Letter + 8 digits + Letter (e.g. M90369876X or 200812345K-01)";
    case "UAE":
      return "Numbers only (15 digits strictly starting with 100, e.g. 100234567800003)";
    case "IN":
      return "15 alphanumeric chars (format: 27AAPFU0939F1ZV)";
    case "US":
      return "State-issued Sales & Use Tax ID (Numbers & Letters)";
    case "UK":
      return "Numbers only (9 digits, e.g. 123 4567 89 or GB prefix)";
    case "PH":
      return "Numbers only with hyphens (9–12 digits, e.g. 123-456-789-000)";
    default:
      return "Tax / VAT identification number (Numbers & Letters)";
  }
}

export function getTaxRegMaxLength(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return 17; // W10-1808-12345678
    case "SG":
      return 15;
    case "UAE":
      return 15; // Exactly 15 digits
    case "IN":
      return 15; // Exactly 15 alphanumeric
    case "US":
      return 20;
    case "UK":
      return 14;
    case "PH":
      return 16;
    default:
      return 25;
  }
}

export function getTaxRegCharType(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "Letters & Numbers";
    case "SG":
      return "Letters & Numbers";
    case "UAE":
      return "Numbers Only";
    case "IN":
      return "Letters & Numbers";
    case "US":
      return "Letters & Numbers";
    case "UK":
      return "Numbers Only";
    case "PH":
      return "Numbers Only";
    default:
      return "Letters & Numbers";
  }
}

export function getBusinessIdLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "SSM / Company Reg No";
    case "SG":
      return "UEN (Unique Entity Number)";
    case "UAE":
      return "Trade License / CR No";
    case "IN":
      return "CIN / Corporate PAN";
    case "US":
      return "EIN / Federal Tax ID";
    case "UK":
      return "Company Registration No (CRN)";
    case "PH":
      return "SEC / DTI Registration No";
    default:
      return "Company / Business Reg No";
  }
}

export function getBusinessIdPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. 201901000001 or 123456-A";
    case "SG":
      return "e.g. 200812345K or T08LL1234A";
    case "UAE":
      return "e.g. 123456 / TL-2024-987";
    case "IN":
      return "e.g. U12345MH2020PTC123456";
    case "US":
      return "e.g. 12-3456789";
    case "UK":
      return "e.g. 12345678 or OC123456";
    case "PH":
      return "e.g. CS202012345";
    default:
      return "e.g. Official Registration No";
  }
}

export function getBusinessIdHint(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "Numbers only (12 digits, e.g. 201901000001) or old format (e.g. 123456-A)";
    case "SG":
      return "Numbers & Letters (9–10 chars: e.g. 200812345K or T08LL1234A)";
    case "UAE":
      return "Numbers & Letters (5–20 chars: e.g. 123456 or CN-1234567)";
    case "IN":
      return "Numbers & Letters (21-char CIN e.g. U12345MH2020PTC123456 or 10-char PAN)";
    case "US":
      return "Numbers only (9 digits, format XX-XXXXXXX e.g. 12-3456789)";
    case "UK":
      return "8 characters: 8 digits or 2 letters + 6 digits (e.g. 12345678 or OC123456)";
    case "PH":
      return "Numbers & Letters (5–15 chars SEC/DTI Reg No, e.g. CS202012345)";
    default:
      return "Numbers & Letters: Official company / business registration number";
  }
}

export function getBusinessIdMaxLength(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return 14;
    case "SG":
      return 10;
    case "UAE":
      return 20;
    case "IN":
      return 21;
    case "US":
      return 10;
    case "UK":
      return 8;
    case "PH":
      return 15;
    default:
      return 30;
  }
}

export function getBusinessIdCharType(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "Numbers / Old Mix";
    case "US":
      return "Numbers Only";
    case "UK":
      return "8 Chars (Alpha-Num)";
    case "SG":
      return "Numbers & Letters";
    case "UAE":
      return "Numbers & Letters";
    case "IN":
      return "Numbers & Letters";
    case "PH":
      return "Numbers & Letters";
    default:
      return "Numbers & Letters";
  }
}

export function getStateProvinceLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "State / Negeri";
    case "SG":
      return "Planning Region / Area";
    case "UAE":
      return "Emirate";
    case "IN":
      return "State / UT";
    case "US":
      return "State";
    case "UK":
      return "County / Country";
    case "PH":
      return "Province / Region";
    default:
      return "State / Province / Region";
  }
}

export function getPostalCodeLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "Postcode";
    case "SG":
      return "Postal Code";
    case "UAE":
      return "Makani No / P.O. Box";
    case "IN":
      return "PIN Code";
    case "US":
      return "ZIP Code";
    case "UK":
      return "Postcode";
    case "PH":
      return "ZIP Code";
    default:
      return "Postal / ZIP Code";
  }
}

export function getPostalCodePlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. 50480";
    case "SG":
      return "e.g. 238858 (6-digit)";
    case "UAE":
      return "e.g. Makani 12345 67890 / P.O. Box 1234";
    case "IN":
      return "e.g. 141001 (6-digit)";
    case "US":
      return "e.g. 90210";
    case "UK":
      return "e.g. SW1A 1AA";
    case "PH":
      return "e.g. 1000";
    default:
      return "e.g. Postal / ZIP code";
  }
}

export function getPostalCodeHint(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "Numbers only (5 digits, e.g. 50480)";
    case "SG":
      return "Numbers only (6 digits, e.g. 238858)";
    case "IN":
      return "Numbers only (6 digits PIN code, e.g. 141001)";
    case "US":
      return "Numbers only (5 or 9 digits ZIP, e.g. 90210)";
    case "UK":
      return "Letters & Numbers (6–8 chars, e.g. SW1A 1AA)";
    case "UAE":
      return "Numbers only (10-digit Makani or P.O. Box)";
    case "PH":
      return "Numbers only (4 digits ZIP, e.g. 1000)";
    default:
      return "Postal / ZIP code (up to 12 characters)";
  }
}

export function getPostalCodeMaxLength(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return 5;
    case "SG":
      return 6;
    case "IN":
      return 6;
    case "US":
      return 10;
    case "UK":
      return 8;
    case "UAE":
      return 15;
    case "PH":
      return 4;
    default:
      return 12;
  }
}

export function getPostalCodeCharType(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "UK":
    case "GLOBAL":
      return "Letters & Numbers";
    default:
      return "Numbers Only";
  }
}

export function getPersonalIdHint(idType, countryCode) {
  const type = String(idType || "").toLowerCase();
  const code = (countryCode || "MY").toUpperCase();
  if (type.includes("mykad")) return "Numbers only (12 digits, format YYMMDD-PB-###G)";
  if (type.includes("nric") || type.includes("fin")) return "1 Letter + 7 Digits + 1 Letter (e.g. S1234567A)";
  if (type.includes("emirates")) return "Numbers only (15 digits, format 784-YYYY-#######-#)";
  if (type.includes("aadhaar")) return "Numbers only (12 digits, e.g. 1234 5678 9012)";
  if (type.includes("pan")) return "5 Letters + 4 Digits + 1 Letter (e.g. ABCDE1234F)";
  if (type.includes("ssn")) return "Numbers only (9 digits, format XXX-XX-XXXX)";
  if (type.includes("driver") || type.includes("licence") || type.includes("license")) {
    return code === "US" ? "State-issued Driver License (Letters & Numbers, e.g. D1234567)" : "Official driving licence number";
  }
  if (type.includes("state id")) return "State-issued Identification Card number";
  if (type.includes("nin")) return "2 Letters + 6 Digits + 1 Letter (e.g. QQ 12 34 56 A)";
  if (type.includes("philsys")) return "Numbers only (16 digits)";
  if (type.includes("passport")) return "Letters & Numbers (6–12 chars)";
  return "Official identification document number";
}

export function getPersonalIdPlaceholder(idType, countryCode) {
  const type = String(idType || "").toLowerCase();
  const code = (countryCode || "MY").toUpperCase();
  if (type.includes("mykad")) return "e.g. 901231-14-5678";
  if (type.includes("nric") || type.includes("fin")) return "e.g. S1234567A";
  if (type.includes("emirates")) return "e.g. 784-1988-1234567-1";
  if (type.includes("aadhaar")) return "e.g. 1234 5678 9012";
  if (type.includes("pan")) return "e.g. ABCDE1234F";
  if (type.includes("ssn")) return "e.g. 123-45-6789";
  if (type.includes("driver") || type.includes("licence") || type.includes("license")) {
    return code === "US" ? "e.g. D1234567" : "e.g. Driving Licence No";
  }
  if (type.includes("state id")) return "e.g. S12345678";
  if (type.includes("nin")) return "e.g. QQ 12 34 56 A";
  if (type.includes("philsys")) return "e.g. 1234-5678-9012-3456";
  if (type.includes("passport")) return "e.g. A12345678";
  if (code === "US") return "e.g. D1234567 / 123-45-6789";
  return "e.g. ID Document Number";
}

export function getPersonalIdMaxLength(idType, countryCode) {
  const type = String(idType || "").toLowerCase();
  if (type.includes("mykad")) return 14;
  if (type.includes("nric") || type.includes("fin")) return 9;
  if (type.includes("emirates")) return 18;
  if (type.includes("aadhaar")) return 14;
  if (type.includes("pan")) return 10;
  if (type.includes("ssn")) return 11;
  if (type.includes("driver") || type.includes("licence") || type.includes("license") || type.includes("state id")) return 16;
  if (type.includes("nin")) return 13;
  if (type.includes("philsys")) return 19;
  if (type.includes("passport")) return 12;
  return 20;
}

export function getPersonalIdCharType(idType, countryCode) {
  const type = String(idType || "").toLowerCase();
  if (type.includes("mykad") || type.includes("emirates") || type.includes("aadhaar") || type.includes("ssn") || type.includes("philsys")) {
    return "Numbers Only";
  }
  return "Letters & Numbers";
}

export function getAddressPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. No. 12, Jalan Telawi 3, Bangsar Baru";
    case "SG":
      return "e.g. Blk 123 Toa Payoh Lor 1, #08-45";
    case "UAE":
      return "e.g. Villa 12, Al Wasl Road, Jumeirah 1";
    case "IN":
      return "e.g. 402, Shanti Heights, MG Road";
    case "US":
      return "e.g. 123 Main St, Suite 400";
    case "UK":
      return "e.g. 10 Downing Street";
    case "PH":
      return "e.g. 123 Rizal Ave, Brgy. San Antonio";
    default:
      return "Street / Building / House number";
  }
}

export function getPlatePlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. WXX 1234";
    case "SG":
      return "e.g. SBA1234A";
    case "UAE":
      return "e.g. A 12345";
    case "IN":
      return "e.g. MH 01 AB 1234";
    case "US":
      return "e.g. 7XYZ123";
    case "UK":
      return "e.g. AB12 CDE";
    case "PH":
      return "e.g. ABC 1234";
    default:
      return "e.g. WXX 1234";
  }
}

export function getGeoLimitPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. Malaysia only";
    case "SG":
      return "e.g. Singapore & West Malaysia";
    case "UAE":
      return "e.g. UAE & GCC";
    case "IN":
      return "e.g. India only";
    case "US":
      return "e.g. US & Canada";
    case "UK":
      return "e.g. UK & EU";
    case "PH":
      return "e.g. Philippines only";
    default:
      return "e.g. Domestic Territory only";
  }
}

export function getAnnualRevenueLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "US":
    case "SG":
      return "Annual Revenue";
    case "UK":
    case "MY":
    case "IN":
      return "Annual Turnover";
    default:
      return "Annual Revenue";
  }
}

export function getJobTitleLabel(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "US":
      return "Job Title";
    case "UK":
      return "Job Title";
    case "SG":
      return "Designation / Role";
    case "IN":
    case "MY":
      return "Designation";
    default:
      return "Job Title";
  }
}

export function getPreferredInsurerPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "US":
      return "e.g. Travelers, State Farm, Progressive, Chubb";
    case "MY":
      return "e.g. Allianz, MSIG, Zurich, Etiqa";
    case "SG":
      return "e.g. Income, Great Eastern, AIA, Singlife";
    case "IN":
      return "e.g. HDFC ERGO, ICICI Lombard, Bajaj Allianz";
    case "UK":
      return "e.g. Aviva, AXA, Direct Line, RSA";
    case "UAE":
      return "e.g. Sukoon, Orient, ADNIC, GIG Gulf";
    default:
      return "e.g. Preferred Carrier / Insurer";
  }
}

export function getCurrentInsurerPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "US":
      return "e.g. Travelers, State Farm, Progressive, Chubb, or none";
    case "MY":
      return "e.g. Allianz, MSIG, Zurich, or none";
    case "SG":
      return "e.g. Income, Great Eastern, AIA, or none";
    case "IN":
      return "e.g. HDFC ERGO, ICICI Lombard, or none";
    case "UK":
      return "e.g. Aviva, AXA, Direct Line, or none";
    default:
      return "e.g. Existing carrier name or none";
  }
}

export function getReferralLabel(countryCode, isCommercial = false) {
  const code = (countryCode || "MY").toUpperCase();
  if (code === "US") {
    return isCommercial ? "Referred By / Referral Source" : "Referred By";
  }
  return isCommercial ? "Referred By / Introducer" : "Referred By";
}

export function getReferralHint(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  if (code === "US") {
    return "Referred by or referral source name (max 70 chars)";
  }
  return "Referred by or introducer name (max 70 chars)";
}

// ── DWELLING & PROPERTY REGIONAL HELPERS ──

export function getDwellingPolicyTypes(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return ["Houseowner", "Householder", "Houseowner & Householder", "Dwelling Fire", "Fire Tariff", "Fire Only", "Others"];
    case "SG":
      return ["HDB Fire Insurance", "Home Building & Contents", "Private Residential Fire", "Dwelling Fire", "Commercial Property Fire", "Others"];
    case "IN":
      return ["Bharat Griha Raksha", "Standard Fire & Special Perils (SFSP)", "Dwelling Fire", "Bharat Sookshma Udyam", "Bharat Laghu Udyam", "Others"];
    case "UK":
      return ["Buildings Insurance", "Contents Insurance", "Combined Buildings & Contents", "Dwelling Fire", "Landlord Property Insurance", "Others"];
    case "US":
      return ["HO-3 (Homeowners Special)", "HO-4 (Renters / Contents)", "HO-6 (Condo)", "DP-3 (Dwelling Fire / Landlord)", "Dwelling Fire", "Others"];
    case "UAE":
      return ["Home Building & Contents", "Tenant Contents Cover", "Dwelling Fire", "Property All Risks (PAR)", "Commercial Fire & Allied Perils", "Others"];
    default:
      return ["Building Coverage", "Contents Coverage", "Combined Building & Contents", "Dwelling Fire", "Fire & Allied Perils", "Others"];
  }
}

export function getDwellingPropertyTypes(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
    case "SG":
      return ["Terrace", "Semi-Detached", "Bungalow", "Condo", "Apartment", "Shop Office", "Industrial"];
    case "UK":
      return ["Detached House", "Semi-Detached", "Terraced / Townhouse", "Flat / Apartment", "Maisonette", "Commercial Premises"];
    case "US":
      return ["Single Family Home", "Townhouse", "Condominium", "Multi-Family (2-4 Units)", "Apartment Unit", "Commercial Building"];
    case "IN":
      return ["Independent House / Villa", "Residential Apartment / Flat", "Row House / Builder Floor", "Commercial Shop / Office", "Industrial Shed / Factory"];
    case "UAE":
      return ["Villa / Independent House", "Apartment / Flat", "Townhouse", "Commercial Office / Retail", "Industrial Warehouse"];
    default:
      return ["Single Family / Detached", "Semi-Detached", "Townhouse / Terraced", "Condo / Apartment", "Commercial Property"];
  }
}

export function getConstructionClasses(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return ["Class 1A (Concrete/Brick & Non-Combustible)", "Class 1B (Brick & Timber Frame)", "Class 2 (Timber Walls & Tile Roof)", "Class 3 (Entirely Timber)"];
    case "IN":
      return ["Class 1 (Pucca - RCC/Brick)", "Class 2 (Kutcha - Timber/Thatch)", "Class 3 (Industrial Shed)"];
    case "US":
      return ["Frame (Wood/Vinyl)", "Joisted Masonry (Brick/Stone)", "Non-Combustible (Steel)", "Masonry Non-Combustible"];
    case "UK":
      return ["Standard (Brick/Stone & Tile)", "Non-Standard (Timber Frame/Thatch)", "Modern Modular"];
    default:
      return ["Class 1 (Standard Non-Combustible)", "Class 2 (Partially Combustible)", "Class 3 (Timber Frame)"];
  }
}

export function getPriorInsurerPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. Allianz, Etiqa, Zurich, MSIG";
    case "SG":
      return "e.g. NTUC Income, Great Eastern, MSIG, Singlife";
    case "IN":
      return "e.g. New India, HDFC ERGO, ICICI Lombard, Bajaj Allianz";
    case "UK":
      return "e.g. Aviva, AXA, Direct Line, RSA";
    case "US":
      return "e.g. State Farm, Allstate, Travelers, Liberty Mutual";
    case "UAE":
      return "e.g. Oman Insurance / Sukoon, Daman, Orient Insurance";
    default:
      return "e.g. Existing carrier name or none";
  }
}

export function getCityPlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. Kuala Lumpur, Petaling Jaya";
    case "SG":
      return "e.g. Singapore";
    case "IN":
      return "e.g. Mumbai, New Delhi, Ludhiana";
    case "UK":
      return "e.g. London, Manchester";
    case "US":
      return "e.g. Austin, New York, Los Angeles";
    case "UAE":
      return "e.g. Dubai, Abu Dhabi";
    default:
      return "e.g. City / Town";
  }
}

export function getStatePlaceholder(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return "e.g. W.P. Kuala Lumpur, Selangor, Johor";
    case "SG":
      return "e.g. Central, East, West";
    case "IN":
      return "e.g. Maharashtra, Delhi, Punjab";
    case "UK":
      return "e.g. Greater London, West Midlands";
    case "US":
      return "e.g. Texas, California, Florida";
    case "UAE":
      return "e.g. Dubai, Abu Dhabi";
    default:
      return "e.g. State / Region / Province";
  }
}


export function getMortgageeBanks(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return ["Maybank", "CIMB Bank", "Public Bank", "RHB Bank", "Hong Leong Bank", "AmBank", "Bank Islam", "UOB Malaysia", "OCBC Malaysia"];
    case "SG":
      return ["DBS / POSB", "OCBC Bank", "UOB", "Standard Chartered", "Citibank Singapore", "HSBC Singapore"];
    case "IN":
      return ["State Bank of India (SBI)", "HDFC Bank", "ICICI Bank", "Axis Bank", "Punjab National Bank (PNB)", "Bank of Baroda"];
    case "UK":
      return ["Barclays", "HSBC UK", "Lloyds Bank", "NatWest", "Santander UK", "Nationwide Building Society"];
    case "US":
      return ["Chase Bank", "Bank of America", "Wells Fargo", "Citibank", "U.S. Bank", "PNC Bank", "Truist"];
    case "UAE":
      return ["Emirates NBD", "First Abu Dhabi Bank (FAB)", "ADCB", "Dubai Islamic Bank", "Mashreq", "Abu Dhabi Islamic Bank (ADIB)"];
    default:
      return ["Standard Chartered", "HSBC", "Citibank", "BNP Paribas"];
  }
}

export function isBuildingRequired(policyType) {
  const pt = String(policyType || "").toLowerCase().trim();
  if (!pt) return true;
  // If explicitly contents-only, building is NOT required
  if (pt === "householder" || pt === "contents insurance" || pt === "contents coverage" || pt === "ho-4 (renters / contents)" || pt === "tenant contents cover") {
    return false;
  }
  return true;
}

export function isContentsRequired(policyType) {
  const pt = String(policyType || "").toLowerCase().trim();
  if (!pt) return false;
  // Contents is mandatory for Householder, Renters, or Combined policies
  return (
    pt === "householder" ||
    pt.includes("householder") ||
    pt === "contents insurance" ||
    pt === "contents coverage" ||
    pt.includes("renter") ||
    pt.includes("tenant") ||
    pt.includes("combined") ||
    pt.includes("bharat griha") ||
    pt.includes("ho-3") ||
    pt.includes("ho-4") ||
    pt.includes("ho-6") ||
    pt.includes("building & contents")
  );
}

export const COMMERCIAL_CATEGORIES_CONFIG = [
  {
    id: "property_package",
    label: "Property & Multi-Peril",
    iconName: "Buildings",
    description: "Combined commercial packages, fire, perils, and asset protection",
  },
  {
    id: "liability",
    label: "Casualty & General Liability",
    iconName: "ShieldCheck",
    description: "Public & product liability, third-party bodily injury and property damage",
  },
  {
    id: "professional",
    label: "Financial & Professional Lines",
    iconName: "Briefcase",
    description: "Professional indemnity, directors & officers, and medical malpractice",
  },
  {
    id: "credit",
    label: "Trade Credit & Receivables",
    iconName: "TrendUp",
    description: "Commercial credit default protection and insolvency coverage",
  },
  {
    id: "money_crime",
    label: "Crime & Financial Loss",
    iconName: "Coins",
    description: "Cash in transit, safe burglary, money, and commercial crime",
  },
  {
    id: "workforce",
    label: "Workforce & Statutory Protection",
    iconName: "UsersFour",
    description: "Workers' compensation, employer's liability, and foreign worker schemes",
  },
  {
    id: "healthcare",
    label: "Corporate Health & Benefits",
    iconName: "Heartbeat",
    description: "Group hospitalization, surgical, dental, and employee benefits",
  },
  {
    id: "engineering",
    label: "Construction & Engineering Risks",
    iconName: "Hammer",
    description: "Contractor all-risk, erection all-risk, and project works",
  },
  {
    id: "bonds",
    label: "Bonds & Financial Guarantees",
    iconName: "Certificate",
    description: "Performance bonds, tender guarantees, and surety bonds",
  },
  {
    id: "marine",
    label: "Marine Cargo & Logistics",
    iconName: "Anchor",
    description: "Ocean/inland marine transit, cargo, freight, and commercial fleet",
  },
];

export function getCommercialPolicyCategories(countryCode) {
  const code = (countryCode || "MY").toUpperCase();
  switch (code) {
    case "MY":
      return [
        {
          id: "property_package",
          category: "Property & Multi-Peril",
          iconName: "Buildings",
          items: [
            "Commercial Combined Package",
            "Commercial Fire & Allied Perils",
            "Industrial All Risk (IAR)",
            "Burglary & Theft",
          ],
        },
        {
          id: "liability",
          category: "Casualty & General Liability",
          iconName: "ShieldCheck",
          items: [
            "Public & Products Liability",
          ],
        },
        {
          id: "professional",
          category: "Financial & Professional Lines",
          iconName: "Briefcase",
          items: [
            "Professional Indemnity (PI)",
            "Directors & Officers (D&O)",
            "Medical Malpractice Liability",
          ],
        },
        {
          id: "credit",
          category: "Trade Credit & Receivables",
          iconName: "TrendUp",
          items: [
            "Trade Credit Insurance",
          ],
        },
        {
          id: "money_crime",
          category: "Crime & Financial Loss",
          iconName: "Coins",
          items: [
            "Money Insurance",
          ],
        },
        {
          id: "workforce",
          category: "Workforce & Statutory Protection",
          iconName: "UsersFour",
          items: [
            "Foreign Workers (FWCS / SKHPPA)",
            "Workmen's Compensation",
            "Employer's Liability",
          ],
        },
        {
          id: "healthcare",
          category: "Corporate Health & Benefits",
          iconName: "Heartbeat",
          items: [
            "Corporate Group Medical (GHS/GTL)",
          ],
        },
        {
          id: "engineering",
          category: "Construction & Engineering Risks",
          iconName: "Hammer",
          items: [
            "Contractor's All Risk (CAR)",
            "Erection All Risks (EAR)",
          ],
        },
        {
          id: "bonds",
          category: "Bonds & Financial Guarantees",
          iconName: "Certificate",
          items: [
            "Performance Bond",
          ],
        },
        {
          id: "marine",
          category: "Marine Cargo & Logistics",
          iconName: "Anchor",
          items: [
            "Marine Cargo",
          ],
        },
      ];
    case "SG":
      return [
        {
          id: "property_package",
          category: "Property & Multi-Peril",
          iconName: "Buildings",
          items: [
            "Commercial Combined Package",
            "Commercial Property & Fire",
            "Industrial All Risks (IAR)",
          ],
        },
        {
          id: "liability",
          category: "Casualty & General Liability",
          iconName: "ShieldCheck",
          items: [
            "Public & Products Liability",
          ],
        },
        {
          id: "professional",
          category: "Financial & Professional Lines",
          iconName: "Briefcase",
          items: [
            "Professional Indemnity",
            "Directors & Officers (D&O)",
            "Medical Malpractice Liability",
          ],
        },
        {
          id: "credit",
          category: "Trade Credit & Receivables",
          iconName: "TrendUp",
          items: [
            "Trade Credit Insurance",
          ],
        },
        {
          id: "money_crime",
          category: "Crime & Financial Loss",
          iconName: "Coins",
          items: [
            "Burglary & Money",
          ],
        },
        {
          id: "workforce",
          category: "Workforce & Statutory Protection",
          iconName: "UsersFour",
          items: [
            "Work Injury Compensation (WICA)",
          ],
        },
        {
          id: "healthcare",
          category: "Corporate Health & Benefits",
          iconName: "Heartbeat",
          items: [
            "Corporate Group Medical (GHS/GTL)",
          ],
        },
        {
          id: "engineering",
          category: "Construction & Engineering Risks",
          iconName: "Hammer",
          items: [
            "Contractor's All Risk (CAR)",
            "Erection All Risks (EAR)",
          ],
        },
        {
          id: "bonds",
          category: "Bonds & Financial Guarantees",
          iconName: "Certificate",
          items: [
            "Performance Bond",
          ],
        },
        {
          id: "marine",
          category: "Marine Cargo & Logistics",
          iconName: "Anchor",
          items: [
            "Marine Cargo",
          ],
        },
      ];
    case "IN":
      return [
        {
          id: "property_package",
          category: "Property & Multi-Peril",
          iconName: "Buildings",
          items: [
            "Commercial Combined Package",
            "Standard Fire & Special Perils (SFSP)",
            "Bharat Sookshma Udyam Suraksha",
            "Bharat Laghu Udyam Suraksha",
            "Industrial All Risks (IAR)",
            "Burglary Insurance",
          ],
        },
        {
          id: "liability",
          category: "Casualty & General Liability",
          iconName: "ShieldCheck",
          items: [
            "Commercial General Liability (CGL)",
          ],
        },
        {
          id: "professional",
          category: "Financial & Professional Lines",
          iconName: "Briefcase",
          items: [
            "Directors & Officers (D&O)",
            "Professional Indemnity",
            "Medical Malpractice Liability",
          ],
        },
        {
          id: "credit",
          category: "Trade Credit & Receivables",
          iconName: "TrendUp",
          items: [
            "Trade Credit Insurance",
          ],
        },
        {
          id: "workforce",
          category: "Workforce & Statutory Protection",
          iconName: "UsersFour",
          items: [
            "Workmen's / Employee's Compensation",
          ],
        },
        {
          id: "healthcare",
          category: "Corporate Health & Benefits",
          iconName: "Heartbeat",
          items: [
            "Corporate Group Medical (GHS/GTL)",
          ],
        },
        {
          id: "engineering",
          category: "Construction & Engineering Risks",
          iconName: "Hammer",
          items: [
            "Contractor's All Risk (CAR)",
            "Erection All Risks (EAR)",
          ],
        },
        {
          id: "bonds",
          category: "Bonds & Financial Guarantees",
          iconName: "Certificate",
          items: [
            "Surety Bond",
          ],
        },
        {
          id: "marine",
          category: "Marine Cargo & Logistics",
          iconName: "Anchor",
          items: [
            "Marine Cargo / Inland Transit",
          ],
        },
      ];
    case "US":
      return [
        {
          id: "property_package",
          category: "Property & Multi-Peril",
          iconName: "Buildings",
          items: [
            "Commercial Package Policy (CPP)",
            "Business Owner's Policy (BOP)",
            "Commercial Property",
          ],
        },
        {
          id: "liability",
          category: "Casualty & General Liability",
          iconName: "ShieldCheck",
          items: [
            "Commercial General Liability (CGL)",
          ],
        },
        {
          id: "professional",
          category: "Financial & Professional Lines",
          iconName: "Briefcase",
          items: [
            "Professional Liability (E&O)",
            "Directors & Officers (D&O)",
            "Medical Malpractice Liability",
          ],
        },
        {
          id: "credit",
          category: "Trade Credit & Receivables",
          iconName: "TrendUp",
          items: [
            "Trade Credit Insurance",
          ],
        },
        {
          id: "money_crime",
          category: "Crime & Financial Loss",
          iconName: "Coins",
          items: [
            "Commercial Crime",
          ],
        },
        {
          id: "workforce",
          category: "Workforce & Statutory Protection",
          iconName: "UsersFour",
          items: [
            "Workers' Compensation",
          ],
        },
        {
          id: "healthcare",
          category: "Corporate Health & Benefits",
          iconName: "Heartbeat",
          items: [
            "Corporate Group Health & Dental",
          ],
        },
        {
          id: "engineering",
          category: "Construction & Engineering Risks",
          iconName: "Hammer",
          items: [
            "Builder's Risk / CAR",
          ],
        },
        {
          id: "bonds",
          category: "Bonds & Financial Guarantees",
          iconName: "Certificate",
          items: [
            "Surety Bond",
          ],
        },
        {
          id: "marine",
          category: "Marine Cargo & Logistics",
          iconName: "Anchor",
          items: [
            "Inland Marine",
            "Ocean Marine",
            "Commercial Auto",
          ],
        },
      ];
    case "UK":
      return [
        {
          id: "property_package",
          category: "Property & Multi-Peril",
          iconName: "Buildings",
          items: [
            "Commercial Combined Package",
            "Commercial Property & Business Interruption",
          ],
        },
        {
          id: "liability",
          category: "Casualty & General Liability",
          iconName: "ShieldCheck",
          items: [
            "Public & Products Liability",
          ],
        },
        {
          id: "professional",
          category: "Financial & Professional Lines",
          iconName: "Briefcase",
          items: [
            "Professional Indemnity",
            "Directors & Officers (D&O)",
            "Medical Malpractice Liability",
          ],
        },
        {
          id: "credit",
          category: "Trade Credit & Receivables",
          iconName: "TrendUp",
          items: [
            "Trade Credit Insurance",
          ],
        },
        {
          id: "money_crime",
          category: "Crime & Financial Loss",
          iconName: "Coins",
          items: [
            "Commercial Crime",
          ],
        },
        {
          id: "workforce",
          category: "Workforce & Statutory Protection",
          iconName: "UsersFour",
          items: [
            "Employers' Liability",
          ],
        },
        {
          id: "healthcare",
          category: "Corporate Health & Benefits",
          iconName: "Heartbeat",
          items: [
            "Corporate Group Medical / Healthcare",
          ],
        },
        {
          id: "engineering",
          category: "Construction & Engineering Risks",
          iconName: "Hammer",
          items: [
            "Contractor's All Risk (CAR)",
            "Erection All Risks (EAR)",
          ],
        },
        {
          id: "bonds",
          category: "Bonds & Financial Guarantees",
          iconName: "Certificate",
          items: [
            "Performance Bond",
          ],
        },
        {
          id: "marine",
          category: "Marine Cargo & Logistics",
          iconName: "Anchor",
          items: [
            "Marine Cargo",
          ],
        },
      ];
    case "UAE":
      return [
        {
          id: "property_package",
          category: "Property & Multi-Peril",
          iconName: "Buildings",
          items: [
            "Commercial Combined Package",
            "Property All Risks (PAR)",
            "Commercial Fire & Allied Perils",
          ],
        },
        {
          id: "liability",
          category: "Casualty & General Liability",
          iconName: "ShieldCheck",
          items: [
            "Commercial General Liability (CGL)",
          ],
        },
        {
          id: "professional",
          category: "Financial & Professional Lines",
          iconName: "Briefcase",
          items: [
            "Professional Indemnity",
            "Directors & Officers (D&O)",
            "Medical Malpractice Liability",
          ],
        },
        {
          id: "credit",
          category: "Trade Credit & Receivables",
          iconName: "TrendUp",
          items: [
            "Trade Credit Insurance",
          ],
        },
        {
          id: "money_crime",
          category: "Crime & Financial Loss",
          iconName: "Coins",
          items: [
            "Money Insurance",
          ],
        },
        {
          id: "workforce",
          category: "Workforce & Statutory Protection",
          iconName: "UsersFour",
          items: [
            "Workmen's Compensation & Employer's Liability",
          ],
        },
        {
          id: "healthcare",
          category: "Corporate Health & Benefits",
          iconName: "Heartbeat",
          items: [
            "Corporate Group Medical (DHA/DoH)",
          ],
        },
        {
          id: "engineering",
          category: "Construction & Engineering Risks",
          iconName: "Hammer",
          items: [
            "Contractor's All Risk (CAR)",
            "Erection All Risks (EAR)",
          ],
        },
        {
          id: "bonds",
          category: "Bonds & Financial Guarantees",
          iconName: "Certificate",
          items: [
            "Performance Bond",
          ],
        },
        {
          id: "marine",
          category: "Marine Cargo & Logistics",
          iconName: "Anchor",
          items: [
            "Marine Cargo",
          ],
        },
      ];
    default:
      return [
        {
          id: "property_package",
          category: "Property & Multi-Peril",
          iconName: "Buildings",
          items: [
            "Commercial Combined Package",
            "Commercial Fire & Perils",
            "Industrial All Risk",
            "Burglary & Theft",
          ],
        },
        {
          id: "liability",
          category: "Casualty & General Liability",
          iconName: "ShieldCheck",
          items: [
            "Public & Products Liability",
          ],
        },
        {
          id: "professional",
          category: "Financial & Professional Lines",
          iconName: "Briefcase",
          items: [
            "Professional Indemnity",
            "Medical Malpractice Liability",
          ],
        },
        {
          id: "credit",
          category: "Trade Credit & Receivables",
          iconName: "TrendUp",
          items: [
            "Trade Credit Insurance",
          ],
        },
        {
          id: "money_crime",
          category: "Crime & Financial Loss",
          iconName: "Coins",
          items: [
            "Money Insurance",
          ],
        },
        {
          id: "workforce",
          category: "Workforce & Statutory Protection",
          iconName: "UsersFour",
          items: [
            "Workmen Compensation",
            "Employer's Liability",
          ],
        },
        {
          id: "healthcare",
          category: "Corporate Health & Benefits",
          iconName: "Heartbeat",
          items: [
            "Corporate Group Medical (GHS/GTL)",
          ],
        },
        {
          id: "engineering",
          category: "Construction & Engineering Risks",
          iconName: "Hammer",
          items: [
            "Contractor's All Risk (CAR)",
            "Erection All Risks (EAR)",
          ],
        },
        {
          id: "bonds",
          category: "Bonds & Financial Guarantees",
          iconName: "Certificate",
          items: [
            "Performance Bond",
            "Surety Bond",
          ],
        },
        {
          id: "marine",
          category: "Marine Cargo & Logistics",
          iconName: "Anchor",
          items: [
            "Marine Cargo",
          ],
        },
      ];
  }
}

export function getCommercialPolicyTypes(countryCode) {
  const categories = getCommercialPolicyCategories(countryCode);
  return categories.flatMap((c) => c.items);
}

export function getCommercialCategoryForPolicyType(policyType = "") {
  const pt = String(policyType || "").toLowerCase().trim();
  if (!pt) return null;

  if (pt.includes("credit") || pt.includes("receivable")) {
    return { id: "credit", label: "Trade Credit & Receivables", iconName: "TrendUp" };
  }
  if (pt.includes("bond") || pt.includes("surety") || pt.includes("guarantee")) {
    return { id: "bonds", label: "Bonds & Financial Guarantees", iconName: "Certificate" };
  }
  if (pt.includes("marine") || pt.includes("cargo") || pt.includes("transit") || pt.includes("freight") || pt.includes("voyage") || pt.includes("ocean") || pt.includes("auto")) {
    return { id: "marine", label: "Marine Cargo & Logistics", iconName: "Anchor" };
  }
  if (pt.includes("contractor") || pt.includes("erection") || pt.includes("builder's risk") || pt.includes("ear") || pt.includes("car ") || pt.includes("(car)") || pt.includes("engineering")) {
    return { id: "engineering", label: "Construction & Engineering Risks", iconName: "Hammer" };
  }
  if (pt.includes("workmen") || pt.includes("workers") || pt.includes("wica") || pt.includes("fwcs") || pt.includes("skhppa") || pt.includes("employer")) {
    return { id: "workforce", label: "Workforce & Statutory Protection", iconName: "UsersFour" };
  }
  if (pt.includes("group medical") || pt.includes("ghs") || pt.includes("gtl") || pt.includes("hospitalization") || pt.includes("dental") || pt.includes("group health") || pt.includes("healthcare") || pt.includes("dha/doh")) {
    return { id: "healthcare", label: "Corporate Health & Benefits", iconName: "Heartbeat" };
  }
  if (pt.includes("money") || pt.includes("cash in transit") || pt.includes("cit") || pt.includes("crime")) {
    return { id: "money_crime", label: "Crime & Financial Loss", iconName: "Coins" };
  }
  if (pt.includes("indemnity") || pt.includes("d&o") || pt.includes("directors") || pt.includes("officers") || pt.includes("malpractice") || pt.includes("e&o") || pt.includes("errors")) {
    return { id: "professional", label: "Financial & Professional Lines", iconName: "Briefcase" };
  }
  if (pt.includes("liability") || pt.includes("cgl") || pt.includes("public") || pt.includes("product")) {
    return { id: "liability", label: "Casualty & General Liability", iconName: "ShieldCheck" };
  }
  return { id: "property_package", label: "Property & Multi-Peril", iconName: "Buildings" };
}

export function isCommercialPolicyType(policyType = "", quoteData = null) {
  const pt = String(policyType || quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase().trim();
  if (!pt) return false;

  // Never match personal lines
  if (
    pt.includes("private car") ||
    pt.includes("motorcycle") ||
    pt.includes("two wheeler") ||
    pt.includes("motor cycle") ||
    pt.includes("personal accident") ||
    pt.includes("individual health") ||
    pt.includes("travel")
  ) {
    return false;
  }

  // Explicit commercial indicators
  if (
    pt.includes("contractor") ||
    pt.includes("engineering") ||
    pt.includes("erection") ||
    pt.includes("builder's risk") ||
    pt.includes("all risk") ||
    pt.includes("all risks") ||
    pt.includes("machinery") ||
    pt.includes("(car)") ||
    pt.includes("ear") ||
    pt.includes("commercial") ||
    pt.includes("business") ||
    pt.includes("industrial") ||
    pt.includes("iar") ||
    pt.includes("liability") ||
    pt.includes("public liability") ||
    pt.includes("product liability") ||
    pt.includes("workmen") ||
    pt.includes("workers") ||
    pt.includes("wica") ||
    pt.includes("fwcs") ||
    pt.includes("skhppa") ||
    pt.includes("employer") ||
    pt.includes("bond") ||
    pt.includes("surety") ||
    pt.includes("guarantee") ||
    pt.includes("marine") ||
    pt.includes("cargo") ||
    pt.includes("transit") ||
    pt.includes("freight") ||
    pt.includes("package") ||
    pt.includes("fleet") ||
    pt.includes("cyber") ||
    pt.includes("group") ||
    pt.includes("burglary") ||
    pt.includes("property") ||
    pt.includes("indemnity") ||
    pt.includes("professional") ||
    pt.includes("malpractice") ||
    pt.includes("errors") ||
    pt.includes("d&o") ||
    pt.includes("e&o") ||
    pt.includes("directors") ||
    pt.includes("credit") ||
    pt.includes("money") ||
    (pt.includes("fire") && (pt.includes("commercial") || pt.includes("business") || pt.includes("industrial") || pt.includes("package")))
  ) {
    return true;
  }

  // Check granular schedule presence
  if (
    Boolean(quoteData?.commercialEngineeringProjects?.length) ||
    Boolean(quoteData?.commercialBondsSchedules?.length) ||
    Boolean(quoteData?.commercialMarineShipments?.length) ||
    Boolean(quoteData?.commercialWorkforceSchedules?.length) ||
    Boolean(quoteData?.commercialPropertyItems?.length) ||
    Boolean(quoteData?.commercialProfessionalPractice) ||
    Boolean(quoteData?.commercialMedicalPractitioners?.length) ||
    Boolean(quoteData?.business && typeof quoteData.business === "object" && Object.values(quoteData.business).some(Boolean))
  ) {
    return true;
  }

  return false;
}

export function resolveQuoteTargetPage(policyType = "", quoteData = null, explicitSourcePage = null) {
  if (explicitSourcePage && ["CommercialLines", "AutoQuote", "GenericQuote"].includes(explicitSourcePage)) {
    return explicitSourcePage;
  }

  const pt = String(policyType || quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase().trim();

  // 1. Check Commercial Lines First (including Contractor's All Risk)
  if (isCommercialPolicyType(pt, quoteData)) {
    return "CommercialLines";
  }

  // 2. Personal Auto / Motor / Dwelling
  const isAutoOrDwelling =
    pt.includes("motor") ||
    pt.includes("auto") ||
    pt.includes("vehicle") ||
    pt.includes("private car") ||
    pt.includes("motor car") ||
    (/\b(?:car|bike|motorcycle|scooter)\b/i.test(pt) && !pt.includes("contractor") && !pt.includes("all risk") && !pt.includes("erection")) ||
    pt.includes("dwelling") ||
    pt.includes("home") ||
    pt.includes("houseowner") ||
    pt.includes("householder") ||
    pt.includes("homeowner") ||
    (pt.includes("fire") && !pt.includes("commercial") && !pt.includes("industrial")) ||
    Boolean(quoteData?.drivers?.drivers?.length) ||
    Boolean(quoteData?.drivers?.vehicles?.length) ||
    Boolean(quoteData?.vehicles?.length);

  if (isAutoOrDwelling) {
    return "AutoQuote";
  }

  return "GenericQuote";
}

/**
 * Maps any commercial policy type string to its core underwriting Family:
 * - 'property_package'
 * - 'liability'
 * - 'workforce'
 * - 'marine'
 * - 'engineering'
 * - 'bonds'
 * - 'healthcare'
 */
export function getCommercialFamily(policyType = "") {
  const pt = String(policyType || "").toLowerCase().trim();
  if (pt.includes("bond") || pt.includes("surety") || pt.includes("guarantee")) return "bonds";
  if (pt.includes("marine") || pt.includes("cargo") || pt.includes("transit") || pt.includes("freight") || pt.includes("voyage") || pt.includes("inland marine") || pt.includes("ocean marine")) return "marine";
  if (pt.includes("contractor") || pt.includes("erection") || pt.includes("builder's risk") || pt.includes(" car") || pt.includes("car ") || pt.includes("(car)") || pt.includes("ear") || pt.includes("engineering") || pt.includes("machinery breakdown")) return "engineering";
  if (pt.includes("workmen") || pt.includes("workers") || pt.includes("wica") || pt.includes("fwcs") || pt.includes("skhppa") || pt.includes("employer's liability") || pt.includes("employers' liability") || pt.includes("employee's compensation")) return "workforce";
  if (pt.includes("group medical") || pt.includes("ghs") || pt.includes("gtl") || pt.includes("hospitalization") || pt.includes("group health") || pt.includes("group life") || pt.includes("dental") || pt.includes("healthcare") || pt.includes("dha/doh")) return "healthcare";
  if (pt.includes("money") || pt.includes("cash in transit") || pt.includes("cit") || pt.includes("burglary & money")) return "money";
  if (pt.includes("trade credit") || pt.includes("credit insurance") || pt.includes("accounts receivable")) return "credit";
  if (pt.includes("liability") || pt.includes("cgl") || pt.includes("professional indemnity") || pt.includes("d&o") || pt.includes("directors") || pt.includes("officers") || pt.includes("management liability") || pt.includes("e&o") || pt.includes("malpractice") || pt.includes("umbrella") || pt.includes("indemnity") || pt.includes("public liability") || pt.includes("product liability")) return "liability";
  return "property_package";
}

/**
 * Returns whether a field is strictly mandatory for the given family & region.
 * Enables context-aware asterisks (*) on labels.
 */
export function isCommercialFieldMandatory(fieldName, policyType = "", countryCode = "MY") {
  const family = getCommercialFamily(policyType);
  const code = String(countryCode || "MY").toUpperCase();

  switch (fieldName) {
    case "clientName":
    case "insured_name":
    case "businessName":
    case "effectiveDate":
    case "expiryDate":
    case "policyType":
      return true;

    case "registrationNumber":
    case "businessRegistration":
      return code !== "GLOBAL";

    case "taxId":
    case "corporateTaxId":
      return code === "IN" || code === "US";

    case "industry":
    case "industryType":
    case "businessOperations":
      return true;

    case "annualRevenue":
      return family === "property_package" || family === "liability" || family === "money" || family === "credit";

    case "employeeCount":
      return family === "workforce" || family === "healthcare";

    // Family-specific schedules:
    case "locations":
    case "riskAddress":
    case "riskCity":
    case "riskState":
    case "riskPostal":
      return family === "property_package" || family === "engineering" || family === "liability" || family === "money" || family === "credit";

    case "credit":
    case "insurableTurnover":
    case "creditLimit":
      return family === "credit";

    case "money":
    case "transitLimitAot":
    case "estimatedAnnualCarrying":
    case "safeLimitOutsideHours":
      return family === "money";

    case "buildingValue":
      return family === "property_package";

    case "workforce":
    case "annualWageroll":
      return family === "workforce";

    case "marine":
    case "voyageFrom":
    case "voyageFromPort":
    case "voyageTo":
    case "voyageToDestination":
    case "cargoDescription":
    case "limitPerConveyance":
    case "conveyanceMode":
      return family === "marine";

    case "engineering":
    case "contractWorksValue":
    case "principalName":
    case "contractTitle":
    case "mainContractorName":
    case "siteAddress":
    case "thirdPartyLiabilityLimit":
    case "constructionCommenceDate":
    case "constructionExpiryDate":
      return family === "engineering";

    case "bonds":
    case "guaranteeAmount":
    case "beneficiaryName":
      return family === "bonds";

    case "benefitPlans":
    case "eligibleHeadcount":
      return family === "healthcare";

    case "liabilityLimit":
    case "occurrenceLimit":
    case "glLimit":
      return family === "liability";

    case "retroactiveDate": {
      const p = String(policyType || "").toLowerCase();
      return p.includes("malpractice") || p.includes("professional indemnity") || p.includes("errors & omissions") || p.includes("e&o") || p.includes("professional liability") || p.includes("directors") || p.includes("d&o") || p.includes("management liability");
    }

    default:
      return false;
  }
}

/**
 * Returns dynamic step metadata tailored to each commercial underwriting family.
 */
export function getCommercialSteps(family = "property_package", policyType = "") {
  const pt = String(policyType || "").toLowerCase();
  const isMedMal = pt.includes("malpractice") || pt.includes("medical malpractice");
  const isPI = pt.includes("professional indemnity") || pt.includes("errors & omissions") || pt.includes("e&o") || pt.includes("professional liability");
  const isDO = pt.includes("directors & officers") || pt.includes("d&o") || pt.includes("directors and officers") || pt.includes("management liability");

  switch (family) {
    case "marine":
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Trade Profile" },
        { key: "marine",    label: "Voyage & Cargo" },
        { key: "liability", label: "Institute Clauses" },
        { key: "coverage",  label: "Rating & Quotes" },
        { key: "review",    label: "Review & Bind" },
      ];
    case "workforce":
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Employer Info" },
        { key: "workforce", label: "Staff & Wage Roll" },
        { key: "liability", label: "Statutory Limits" },
        { key: "coverage",  label: "Rating & Quotes" },
        { key: "review",    label: "Review & Bind" },
      ];
    case "engineering":
      return [
        { key: "setup",       label: "Setup" },
        { key: "business",    label: "Contract Parties" },
        { key: "engineering", label: "Contract Works" },
        { key: "liability",   label: "Site Liability" },
        { key: "coverage",    label: "Rating & Quotes" },
        { key: "review",      label: "Review & Bind" },
      ];
    case "bonds":
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Contractor Info" },
        { key: "bonds",     label: "Guarantee Schedule" },
        { key: "liability", label: "Indemnity Terms" },
        { key: "coverage",  label: "Pricing & Syndication" },
        { key: "review",    label: "Review & Issue" },
      ];
    case "healthcare":
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Corporate Employer" },
        { key: "benefits",  label: "Benefit Tiers" },
        { key: "liability", label: "Clinical Riders" },
        { key: "coverage",  label: "Rating & Plans" },
        { key: "review",    label: "Review & Bind" },
      ];
    case "money":
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Business Profile" },
        { key: "exposure",  label: "Money Schedule" },
        { key: "liability", label: "Security & Warranties" },
        { key: "coverage",  label: "Rating & Quotes" },
        { key: "review",    label: "Review & Bind" },
      ];
    case "credit":
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Enterprise Profile" },
        { key: "exposure",  label: "Buyer Credit Schedule" },
        { key: "liability", label: "Credit Terms & Triggers" },
        { key: "coverage",  label: "Rating & Quotes" },
        { key: "review",    label: "Review & Bind" },
      ];
    case "liability":
      if (isMedMal) {
        return [
          { key: "setup",     label: "Setup" },
          { key: "business",  label: "Clinic Profile" },
          { key: "exposure",  label: "Practitioner Roster" },
          { key: "liability", label: "Indemnity & Defense" },
          { key: "coverage",  label: "Rating & Quotes" },
          { key: "review",    label: "Review & Bind" },
        ];
      }
      if (isPI) {
        return [
          { key: "setup",     label: "Setup" },
          { key: "business",  label: "Practice Profile" },
          { key: "exposure",  label: "Practice & Fee Income" },
          { key: "liability", label: "Indemnity & Defense" },
          { key: "coverage",  label: "Rating & Quotes" },
          { key: "review",    label: "Review & Bind" },
        ];
      }
      if (isDO) {
        return [
          { key: "setup",     label: "Setup" },
          { key: "business",  label: "Corporate Profile" },
          { key: "exposure",  label: "Board & Governance" },
          { key: "liability", label: "Management Indemnity" },
          { key: "coverage",  label: "Rating & Quotes" },
          { key: "review",    label: "Review & Bind" },
        ];
      }
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Business Operations" },
        { key: "exposure",  label: "Operational Exposure" },
        { key: "liability", label: "Limits & Retroactive" },
        { key: "coverage",  label: "Rating & Quotes" },
        { key: "review",    label: "Review & Bind" },
      ];
    case "property_package":
    default:
      return [
        { key: "setup",     label: "Setup" },
        { key: "business",  label: "Business Details" },
        { key: "assets",    label: "Locations & Assets" },
        { key: "liability", label: "Liability & Clauses" },
        { key: "coverage",  label: "Rating & Quotes" },
        { key: "review",    label: "Review & Bind" },
      ];
  }
}

/**
 * Safely normalizes any input to an Array.
 * Handles arrays, JSON strings, null/undefined, and plain objects.
 */
export function safeArray(val) {
  if (Array.isArray(val)) return val;
  if (!val) return [];
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  if (typeof val === "object" && val !== null) {
    const keys = Object.keys(val);
    if (keys.length > 0 && keys.every((k) => /^\d+$/.test(k))) {
      return Object.values(val);
    }
  }
  return [];
}


