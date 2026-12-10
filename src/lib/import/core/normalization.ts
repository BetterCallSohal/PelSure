/**
 * Universal Normalization Engine with Multi-Region Awareness
 * Supports MY, SG, IN, UK, US, UAE, PH, and Global actuarial/broker formats.
 */

const DICTIONARIES = {
  clientType: {
    Commercial: [
      // Core Corporate & Business
      "corporate", "commercial", "commercial lines", "commercial line", "business", "company", "sme", "enterprise",
      "b2b", "org", "organization", "institution", "sdn bhd", "pte ltd", "llc", "corp", "inc", "ltd", "llp", "plc",
      "syarikat", "perniagaan", "partnership", "proprietorship", "firm", "society", "cooperative", "statutory body",
      "berhad", "bhd", "sendirian", "sendirian berhad", "sdn", "cvs", "cv", "pt", "pt.", "tbk", "co., ltd", "co ltd",
      "private limited", "pvt ltd", "pvt. ltd.", "private limited company", "pty ltd", "pty. ltd.",
      "gmbh", "ag", "sa", "nv", "bv", "oy", "as", "ab", "aps", "oü", "sia", "uab", "jtd", "d.o.o.",
      // Commercial Lines & Policy Categories
      "liability", "public liability", "general liability", "cgl", "product liability", "directors & officers", "d&o",
      "professional indemnity", "pi", "errors & omissions", "e&o", "cyber", "cyber liability", "crime", "epli",
      "commercial property", "industrial all risks", "iar", "commercial fire", "business interruption", "consequential loss",
      "plant & machinery", "machinery breakdown", "electronic equipment", "eei", "boiler", "burglary", "plate glass", "money",
      "fidelity guarantee", "contractors all risks", "car", "erection all risks", "ear", "contract works", "builders risk",
      "cpm", "commercial auto", "commercial vehicle", "motor fleet", "fleet", "goods vehicle", "lorry", "truck", "haulage",
      "marine", "marine cargo", "marine hull", "marine liability", "freight", "transit", "goods in transit", "git", "aviation",
      "trade credit", "surety", "surety bond", "performance bond", "bid bond", "financial lines",
      "group health", "group medical", "group hospitalization", "ghs", "group term life", "gtl", "group personal accident", "gpa",
      "workmen compensation", "workmen's compensation", "wc", "wica", "workers comp", "workers compensation", "foreign worker",
      "fwcs", "fwig", "fwhs", "keyman", "key person"
    ],
    Personal: [
      // Core Individual & Retail
      "individual", "personal", "personal lines", "personal line", "consumer", "retail", "b2c", "person", "sole",
      "individu", "persendirian", "private", "private client", "indiv", "self", "salaried", "employed", "housewife", "student", "retiree",
      // Personal Lines & Policy Categories
      "motor", "private car", "auto", "vehicle", "motorcycle", "bike", "scooter", "two wheeler", "2 wheeler", "private vehicle", "tpft", "tpo",
      "home", "homeowner", "homeowners", "dwelling", "houseowner", "householder", "renter", "renters", "tenant", "residential", "condo", "contents",
      "health", "medical", "hospitalization", "mediclaim", "critical illness", "ci", "dental", "family floater", "top-up", "super top-up",
      "travel", "international travel", "domestic travel", "student travel", "holiday", "trip",
      "life", "term life", "term", "whole life", "endowment", "ulip", "annuity", "pension", "savings plan", "investment linked", "takaful",
      "personal accident", "pa", "individual pa", "personal liability", "pet", "pet insurance", "gadget", "mobile insurance", "bicycle", "yacht"
    ]
  },
  gender: {
    Male: ["m", "male", "lelaki", "pria", "homme", "man", "mr", "mr.", "laki-laki", "masculino", "muški", "erkek", "мужской", "남성", "男"],
    Female: ["f", "female", "perempuan", "wanita", "femme", "woman", "ms", "ms.", "mrs", "mrs.", "miss", "wanita", "femenino", "ženski", "kadın", "женский", "여성", "女"],
    Other: ["o", "other", "non-binary", "unspecified", "lain-lain", "prefer not to say", "unknown", "x", "diverse", "divers"]
  },
  status: {
    Active: ["active", "in force", "in-force", "live", "current", "aktif", "valid", "yes", "y", "1", "enabled", "on", "open", "existing", "prospect", "lead"],
    Inactive: ["inactive", "lapsed", "cancelled", "canceled", "terminated", "expired", "tidak aktif", "no", "n", "0", "disabled", "off", "closed", "ended", "dormant", "quote only", "archived"]
  },
  policyStatus: {
    Active: ["active", "in force", "in-force", "live", "current", "bound", "aktif", "en vigueur", "inforce", "on-risk", "on risk", "valid", "issued", "confirmed", "reinstated", "posted"],
    Lapsed: ["lapsed", "lapse", "luput", "laps", "lapsed due to non-payment", "dnp", "not in force", "nif"],
    Expired: ["expired", "exp", "tamat", "mature", "matured", "end of term", "term ended", "policy ended"],
    Pending: ["pending", "quote", "draft", "proposed", "in review", "submitted", "underwriting", "menunggu", "awaiting", "processing", "new", "new business", "pending renewal", "hold"],
    Renewed: ["renewed", "renewal", "renew", "diperbaharui", "auto-renewed", "auto renewed"],
    Cancelled: ["cancelled", "canceled", "cancellation", "batal", "terminated", "void", "voided", "withdrawn", "surrender", "surrendered", "lapse cancelled", "declined", "ntu", "not taken up", "rejected"],
    Inactive: ["inactive", "tidak aktif", "dormant", "suspended", "deferred", "on hold", "paused"]
  },
  claimStatus: {
    Submitted: ["submitted", "reported", "new", "filed", "intimated", "open", "lodged", "unassigned", "lapor", "baru", "received", "registered", "notified", "claim received", "intimation"],
    "Under Review": ["under review", "in review", "awaiting adjuster", "adjuster review", "in progress", "assessing", "pending review", "investigation", "adjuster assigned", "menunggu", "being processed", "processing", "pending assessment", "pending investigation", "being reviewed", "in litigation", "litigation", "subrogation", "reopened", "disputed"],
    Approved: ["approved", "authorized", "accepted", "agreed", "diluluskan", "authorised", "claim approved", "partially approved", "partially settled"],
    Settled: ["settled", "paid", "disbursed", "payout", "settlement completed", "disbursement", "dibayar", "closed paid", "paid & closed", "fully settled", "claim settled", "payment made"],
    Rejected: ["rejected", "denied", "repudiated", "declined", "void", "ditolak", "not covered", "claim denied", "claim rejected", "no liability", "repudiation"],
    Closed: ["closed", "completed", "settled & closed", "withdrawn", "archived", "ditutup", "closed without payment", "cwp", "closed no payment", "closed - no payment"]
  },
  commissionStatus: {
    Paid: ["paid", "dibayar", "payment made", "credited", "fully paid", "remitted"],
    Reconciled: ["reconciled", "matched", "verified", "rec", "reconciled & matched", "statement matched"],
    Remitted: ["remitted", "cleared", "deposited", "transferred", "remittance received", "bank credited"],
    "Pending Discrepancy": ["pending discrepancy", "discrepancy", "variance", "short-paid", "disputed", "query", "queried", "under query", "on hold", "disputed amount", "clawback", "overpaid", "written off", "cancelled", "deducted"],
    Pending: ["pending", "due", "expected", "unpaid", "outstanding", "in review", "menunggu", "not yet received", "awaiting", "not received", "not paid", "new"],
    Received: ["received", "collected", "settled", "commission received", "payment received"]
  },
  transactionType: {
    "New Business": [
      "new business payment", "new business", "new policy", "inception", "first payment", "invoice", "premium",
      "deposit", "new", "nb", "n/b", "first premium", "initial premium", "deposit premium", "first instalment",
      "premium invoice", "debit note", "dn", "first year premium", "fyp", "new policy premium",
      "balance of premium", "bop", "broker fee", "arrangement fee", "admin fee", "facility fee",
      "policy fee", "binding premium", "binding", "bound", "instalment", "installment", "part payment",
      "monthly premium", "quarterly premium", "half-yearly premium", "semi-annual premium", "annual premium"
    ],
    Renewal: [
      "renewal premium", "renewal", "renew", "renewal invoice", "renewal notice", "renewal payment",
      "renewal debit note", "renewal dn", "renewal billing", "anniversary premium", "year 2", "year 3",
      "subsequent premium", "renewal instalment", "renewal deposit"
    ],
    Endorsement: [
      "endorsement premium", "endorsement", "mta", "addition", "mid-term", "additional premium",
      "ap", "additional coverage", "extension", "extra premium", "top-up premium", "add-on premium",
      "rider premium", "endorsement invoice", "endorsement debit note", "change of vehicle", "change of sum insured",
      "pro-rata additional", "short period additional", "unearned premium addition"
    ],
    Refund: [
      "refund cheque", "refund", "return premium", "cancellation refund", "return", "credit",
      "credit note", "cn", "pro-rata refund", "short period refund", "cancellation premium",
      "lapse refund", "policy cancellation refund", "mta refund", "endorsement refund",
      "return of premium", "premium refund", "rop", "rebate", "credit memo",
      "pro-rata cancellation", "short rate cancellation", "premium return"
    ],
    Adjustment: [
      "claim recovery deduction", "claim deduction", "adjustment", "deduction", "correction", "change",
      "recovery", "excess recovery", "salvage recovery", "xol", "excess of loss", "reinsurance recovery",
      "overcharge adjustment", "audit adjustment", "premium audit", "retrospective adjustment",
      "wage roll adjustment", "turnover adjustment", "declaration premium"
    ],
    Payment: [
      "direct fpx settlement", "fpx settlement", "fpx", "payment", "bank transfer", "wire",
      "settlement", "cash payment", "cheque payment", "credit card payment", "online payment",
      "direct debit payment", "auto-debit", "giro", "autopay", "standing instruction",
      "bank draft payment", "telegraphic transfer", "tt payment", "swift payment",
      "ibg payment", "interbank giro", "payment received", "premium paid", "premium payment",
      "payment cleared", "fund received", "remittance", "bank in", "bank-in"
    ]
  },
  paymentMethod: {
    "DuitNow / QR Pay": [
      "duitnow", "duitnow qr", "duit now", "qr pay", "qr code", "duitnow transfer",
      "touch n go", "tng", "tng ewallet", "boost", "grabpay", "shopeepay", "e-wallet"
    ],
    "UPI / QR Code": [
      "upi", "upi qr", "bhim", "gpay", "google pay", "phonepe", "paytm", "bhim upi", "upi transfer"
    ],
    "PayNow / QR Code": [
      "paynow", "pay now", "paynow qr", "paylah"
    ],
    "Direct Insurer Portal / Link": [
      "direct to carrier", "insurer portal", "carrier portal", "payment link", "carrier link",
      "direct insurer", "etiqa portal", "allianz portal", "zurich portal", "portal direct"
    ],
    "JomPAY": [
      "jompay", "jom pay", "biller code"
    ],
    "FPX Online Banking": [
      "fpx", "fpx online banking", "online banking", "internet banking", "ibg", "interbank giro",
      "online transfer", "internet transfer", "online payment", "e-payment", "digital payment",
      "myeg", "cimb clicks", "maybank2u", "rhb now", "hong leong connect",
      "bank islam online", "ambank online"
    ],
    "Bank Wire / Transfer": [
      "bank wire", "wire transfer", "bank transfer", "telegraphic transfer", "tt", "swift", "swift transfer",
      "interbank transfer", "fund transfer", "eft", "electronic funds transfer", "ach",
      "neft", "rtgs", "tele-transfer", "international wire", "outward remittance"
    ],
    "Cheque Deposit": [
      "cheque", "check", "chq", "bank cheque", "company cheque", "personal cheque", "cashier cheque",
      "demand draft", "dd", "bank draft", "banker's draft", "bankers cheque", "payorder", "pay order",
      "postal order", "money order", "crossed cheque"
    ],
    "Credit Card": [
      "credit card", "cc", "visa", "mastercard", "master card", "amex", "american express",
      "jcb", "unionpay", "discover", "diners", "diners club", "card payment", "card",
      "debit card", "prepaid card", "virtual card"
    ],
    "Cash": [
      "cash", "cash payment", "cash deposit", "cash collection", "hand cash", "physical cash",
      "over the counter", "otc", "counter payment", "walk-in payment", "tunai"
    ],
    "Direct Debit": [
      "direct debit", "auto debit", "auto-debit", "autopay", "automatic payment", "standing instruction",
      "si", "mandate", "direct bank debit", "recurring payment", "auto pay", "automatic debit",
      "giro", "standing order", "ach debit", "bank mandate"
    ]
  },
  lineOfBusiness: {
    "Motor": [
      "motor", "motor insurance", "private car", "auto insurance", "vehicle insurance", "car insurance",
      "motorcycle insurance", "motorbike", "bike insurance", "commercial vehicle", "truck insurance",
      "lorry insurance", "van insurance", "fleet insurance", "motor fleet", "comprehensive motor",
      "third party motor", "tpft", "tpo", "fire & theft", "third party fire and theft",
      "third party only", "private vehicle", "company vehicle", "motor policy"
    ],
    "Property / Fire": [
      "fire", "fire & perils", "fire insurance", "property", "property insurance", "commercial property",
      "industrial all risks", "iar", "all risk", "all risks", "fire & allied perils", "combined fire", "commercial fire",
      "houseowner", "householder", "home insurance", "homeowner", "dwelling", "building insurance",
      "contents insurance", "office insurance", "shop insurance", "factory insurance",
      "warehouse insurance", "residential fire", "earthquake fire", "special perils",
      "consequential loss", "business interruption", "bi", "material damage"
    ],
    "Marine": [
      "marine", "marine cargo", "marine hull", "marine insurance", "cargo insurance", "freight insurance",
      "transit insurance", "goods in transit", "git", "inland transit", "air cargo", "marine liability",
      "shipowner", "p&i", "marine all risks", "container insurance", "import cargo", "export cargo"
    ],
    "Life": [
      "life", "life insurance", "term life", "term insurance", "whole life", "endowment", "savings plan",
      "investment linked", "ilp", "ulip", "annuity", "pension", "group life", "group term life", "gtl",
      "keyman", "key person", "credit life", "mortgage life", "takaful", "family takaful"
    ],
    "Medical / Health": [
      "health", "health insurance", "medical", "medical insurance", "hospitalization", "hospitalization & surgical",
      "h&s", "group medical", "group health", "ghs", "group hospitalization", "individual health",
      "critical illness", "ci", "critical illness rider", "cancer insurance", "dental", "vision",
      "outpatient", "inpatient", "mediclaim", "family floater", "personal health", "top-up", "super top-up",
      "managed care", "corporate health"
    ],
    "Personal Accident": [
      "personal accident", "pa", "group pa", "gpa", "individual pa", "workmen compensation", "wc",
      "workers compensation", "work injury compensation", "wica", "employer liability", "el", "industrial injury",
      "group personal accident", "accident insurance", "accidental death", "accidental death & dismemberment",
      "ad&d", "disability insurance", "disability", "income protection"
    ],
    "Liability": [
      "liability", "public liability", "general liability", "cgl", "commercial general liability",
      "product liability", "professional indemnity", "pi", "errors & omissions", "e&o",
      "directors & officers", "d&o", "cyber liability", "cyber", "crime", "fidelity", "epli",
      "employment practices", "third party liability", "tpl", "environmental liability", "pollution liability"
    ],
    "Engineering": [
      "contractors all risks", "car", "erection all risks", "ear", "contractors plant & machinery", "cpm",
      "machinery breakdown", "mb", "electronic equipment", "eei", "boiler & pressure vessel",
      "boiler", "builder's risk", "contract works", "engineering insurance", "plant & equipment",
      "infrastructure", "civil engineering completed risks", "cecr"
    ],
    "Bonds & Surety": [
      "surety bond", "surety", "performance bond", "bid bond", "tender bond", "advance payment bond",
      "maintenance bond", "customs bond", "court bond", "fidelity guarantee", "fidelity bond",
      "financial guarantee", "credit insurance", "trade credit",
      "foreign worker bond", "foreign worker bond - no gst", "foreign worker package", "foreign worker", "foreign domestic worker", "worker bond", "security bond"
    ],
    "Travel": [
      "travel", "travel insurance", "international travel", "domestic travel", "student travel",
      "group travel", "business travel", "holiday package", "trip insurance", "inbound travel",
      "outbound travel", "medical evacuation", "repatriation"
    ],
    "Miscellaneous": [
      "misc", "miscellaneous", "money", "goods in transit", "plate glass", "golf", "pet",
      "gadget", "mobile phone", "bicycle", "yacht", "bloodstock", "nanny", "domestic worker",
      "hole-in-one", "event", "event cancellation"
    ]
  }
};


const BUSINESS_SUFFIXES = [
  "llc", "ltd", "pte ltd", "sdn bhd", "inc", "corp", "corporation", 
  "llp", "plc", "gmbh", "sa", "nv", "bv", "co", "company", "holdings", "group", "enterprises", "trading", "services", "bhd"
];

// Months lookup for textual date formats
const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
};

/**
 * Universal text sanitizer for real-world broker files.
 * Strips non-printable control characters, trims whitespace, and detects
 * dummy placeholders (n/a, none, nil, null, -, --, not applicable, #REF!, #VALUE!).
 * Returns clean string or null.
 */
export function parseSafeText(val: any): string | null {
  if (val === undefined || val === null) return null;
  let s = String(val)
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
    .trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (
    lower === "-" || lower === "—" || lower === "--" || lower === "---" ||
    lower === "n/a" || lower === "na" || lower === "none" || lower === "nil" ||
    lower === "null" || lower === "undefined" || lower === "unknown" ||
    lower === "not applicable" || lower === "tbd" || lower === "tba" ||
    lower.startsWith("#ref!") || lower.startsWith("#value!") || lower.startsWith("#n/a")
  ) {
    return null;
  }
  return s;
}

/**
 * Universal phone sanitizer.
 * Converts placeholders (n/a, 0, none, -) to null.
 * Preserves international plus, digits, hyphens, parentheses, and spaces.
 */
export function parseSafePhone(val: any): string | null {
  const clean = parseSafeText(val);
  if (!clean) return null;
  // Strip leading/trailing quotes, apostrophes, backticks, and whitespace (common Excel escaping artifacts)
  let s = clean.replace(/^['"`\s]+|['"`\s]+$/g, "").trim();
  // Strip leading hyphens/dashes from Excel formula/negative exports: e.g. "-1831163" -> "1831163"
  s = s.replace(/^-+\s*/, "").trim();
  if (!s || s === "0" || s === "0000" || s === "0000000000" || s.toLowerCase() === "no phone") return null;
  const digits = s.replace(/\D/g, "");
  if (digits.length < 5) return null;
  return s;
}

/**
 * Universal email sanitizer.
 * Converts placeholders (none, n/a, nil, -) to null.
 * Validates basic email structure (user@domain.ext).
 */
export function parseSafeEmail(val: any): string | null {
  const clean = parseSafeText(val);
  if (!clean) return null;
  if (clean.toLowerCase() === "no email" || clean.toLowerCase() === "no mail") return null;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // If multiple emails separated by ;, ,, or space, extract the first valid email
  const candidates = clean.split(/[;,|\s]+/).map(c => c.trim()).filter(Boolean);
  for (const c of candidates) {
    if (emailRegex.test(c)) {
      return c.toLowerCase();
    }
  }
  return null;
}

/**
 * Universal date parser that handles ISO, Excel date serials, textual months,
 * slashes/dashes/dots, and timestamp stripping. Returns ISO string or null.
 */
export function parseSafeDate(val: any, regionHint?: string): string | null {
  if (val === undefined || val === null || val === "") return null;
  if (val instanceof Date) {
    return !isNaN(val.getTime()) ? val.toISOString() : null;
  }

  // Excel serial numbers (numeric or 5-digit numeric strings e.g. 45314)
  const numVal = typeof val === "number" ? val : (!isNaN(Number(val)) && /^\d{5}$/.test(String(val).trim()) ? Number(val) : NaN);
  if (!isNaN(numVal) && numVal > 20000 && numVal < 80000) {
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + numVal * 86400000);
    return !isNaN(date.getTime()) ? date.toISOString() : null;
  }

  const s = String(val).trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (
    lower === "-" || lower === "—" || lower === "--" ||
    lower === "n/a" || lower === "na" || lower === "none" || lower === "nil" ||
    lower === "0000-00-00" || lower.startsWith("0000-00-00") || lower === "00/00/0000" || lower === "00.00.0000" ||
    lower === "null" || lower === "undefined" || lower === "tbd" || lower === "tba" ||
    lower.startsWith("#ref!") || lower.startsWith("#value!") || lower.startsWith("#n/a")
  ) {
    return null;
  }

  // Strip trailing time e.g. "2025-01-15 14:30:00" -> "2025-01-15"
  const dateOnlyStr = s.split(/[T\s]/)[0];
  if (dateOnlyStr === "0000-00-00") return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  let match = dateOnlyStr.match(/^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})$/);
  if (match) {
    const [, yStr, mStr, dStr] = match;
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    if (y < 1900 || m < 1 || m > 12 || d < 1 || d > 31) {
      return null;
    }
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d) {
      return date.toISOString();
    }
  }

  // 2. Compact YYYYMMDD e.g. 20250115
  if (/^\d{8}$/.test(dateOnlyStr)) {
    const y = Number(dateOnlyStr.slice(0, 4));
    const m = Number(dateOnlyStr.slice(4, 6));
    const d = Number(dateOnlyStr.slice(6, 8));
    if (y > 1900 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const date = new Date(Date.UTC(y, m - 1, d));
      if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d) {
        return date.toISOString();
      }
    }
  }

  // 3. Textual Month Dates (e.g. "15 Jan 2024", "15-Jan-2024", "Jan 15, 2024", "15/Jan/2024", "15 Sept 2025")
  const textMonthMatch = s.match(/^(\d{1,2})[-\/\s]([A-Za-z]{3,9})[-\/\s](\d{2,4})/i) ||
                         s.match(/^([A-Za-z]{3,9})[-\/\s](\d{1,2}),?[-\/\s](\d{2,4})/i);
  if (textMonthMatch) {
    let dayStr: string, monthStr: string, yearStr: string;
    if (isNaN(Number(textMonthMatch[1]))) {
      monthStr = textMonthMatch[1].toLowerCase().slice(0, 3);
      dayStr = textMonthMatch[2];
      yearStr = textMonthMatch[3];
    } else {
      dayStr = textMonthMatch[1];
      monthStr = textMonthMatch[2].toLowerCase().slice(0, 3);
      yearStr = textMonthMatch[3];
    }
    const monthNum = MONTH_MAP[monthStr];
    if (monthNum) {
      let y = Number(yearStr);
      if (y < 100) y += y > 50 ? 1900 : 2000;
      const date = new Date(Date.UTC(y, monthNum - 1, Number(dayStr)));
      if (date.getUTCFullYear() === y && date.getUTCMonth() === monthNum - 1 && date.getUTCDate() === Number(dayStr)) {
        return date.toISOString();
      }
    }
  }

  // 4. Slash/Dash/Dot formats: DD/MM/YYYY vs MM/DD/YYYY
  match = dateOnlyStr.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{2,4})$/);
  if (match) {
    let [, p1, p2, yearStr] = match;
    let y = Number(yearStr);
    if (y < 100) y += y > 50 ? 1900 : 2000;
    const n1 = Number(p1);
    const n2 = Number(p2);
    let activeRegion = typeof regionHint === "string" ? regionHint.trim().toUpperCase() : "";
    if (!activeRegion && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("pelsure_settings");
        if (raw) {
          const parsed = JSON.parse(raw);
          const candidate = parsed?.regionCode || parsed?.countryCode || parsed?.regionPreset?.code;
          if (typeof candidate === "string") {
            activeRegion = candidate.trim().toUpperCase();
          }
        }
      } catch {}
    }
    if (!activeRegion) {
      activeRegion = "MY"; // Default to Commonwealth / Malaysia standard
    }

    const isMDY = activeRegion === "US" || activeRegion === "USA" || activeRegion === "PH";

    let day: number;
    let month: number;

    if (n1 > 12 && n2 <= 12) {
      day = n1;
      month = n2;
    } else if (n2 > 12 && n1 <= 12) {
      month = n1;
      day = n2;
    } else if (isMDY) {
      month = n1;
      day = n2;
    } else {
      day = n1;
      month = n2;
    }

    const date = new Date(Date.UTC(y, month - 1, day));
    if (date.getUTCFullYear() === y && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      return date.toISOString();
    }
  }

  // 5. Final standard Date.parse fallback
  const dObj = new Date(s);
  if (!isNaN(dObj.getTime())) {
    return dObj.toISOString();
  }

  return null;
}

export function parseDateStrict(val: any, regionHint?: string): string | undefined {
  const safeHint = typeof regionHint === "string" ? regionHint : undefined;
  const res = parseSafeDate(val, safeHint);
  return res === null ? undefined : res;
}

export function parseNumberStrict(val: any): number | undefined {
  const res = parseSafeNumber(val);
  return res === null ? undefined : res;
}

export function parseSafeNumber(val: any): number | null {
  if (val === undefined || val === null || val === "") return null;
  if (typeof val === "number") return isNaN(val) ? null : val;
  let s = String(val).trim();
  if (!s) return null;

  const lower = s.toLowerCase();
  if (
    lower === "n/a" || lower === "na" || lower === "none" || lower === "nil" ||
    lower === "null" || lower === "undefined" || lower === "tbd" || lower === "tba" ||
    lower === "nan" || lower.startsWith("#ref!") || lower.startsWith("#value!") || lower.startsWith("#n/a")
  ) {
    return null;
  }

  // Accounting dash represents zero
  if (s === "-" || s === "—" || s === "--" || s === "---" || s === "-.00" || s === "0.00" || s === "0") {
    return 0;
  }

  // Check accounting parenthesis negative: (1,250.50) -> -1250.50
  let isNegative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    isNegative = true;
    s = s.slice(1, -1).trim();
  } else if (s.startsWith("-")) {
    isNegative = true;
    s = s.slice(1).trim();
  }

  // Strip prefix currency symbols and codes
  s = s.replace(/^(RM|S\$|SGD|MYR|USD|INR|GBP|AED|PHP|EUR|CAD|AUD|NZD|CHF|HKD|JPY|CNY|\$|₹|£|€|د\.إ|₱)\s*/i, "");

  // Strip suffix currency codes
  s = s.replace(/\s*(RM|S\$|SGD|MYR|USD|INR|GBP|AED|PHP|EUR|CAD|AUD|NZD|CHF|HKD|JPY|CNY)$/i, "");

  // Strip percentage signs and currency symbols anywhere else
  s = s.replace(/[\$₹£€₱%]/g, "").trim();

  // Remove space-delimited thousand separators e.g. "1 250.50" or "1 250,50" -> "1250.50"
  s = s.replace(/(?<=\d)\s+(?=\d)/g, "");

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  if (hasComma && hasDot) {
    // Both present: Determine which is thousands separator vs decimal
    const lastComma = s.lastIndexOf(",");
    const lastDot = s.lastIndexOf(".");
    if (lastDot < lastComma) {
      // e.g. 1.250,50 -> dot is thousands, comma is decimal
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // e.g. 1,250.50 -> comma is thousands, dot is decimal
      s = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    // Only comma present:
    // If format is like "1250,50" or "75,5" (1 or 2 decimals at end)
    if (/^\d+,\d{1,2}$/.test(s)) {
      s = s.replace(",", ".");
    } else {
      // e.g. "1,000" or "1,250,000" -> thousands separator
      s = s.replace(/,/g, "");
    }
  } else if (hasDot) {
    // Only dot present:
    // If multiple dots or 3-digit dot grouping e.g. "1.250.000" or "1.000"
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, "");
    }
  }

  s = s.trim();
  if (!s || s === "-") return null;

  const n = Number(s);
  if (isNaN(n)) return null;
  return isNegative ? -Math.abs(n) : n;
}

function normalizeByDictionary(value: string | undefined | null, dictionaryName: keyof typeof DICTIONARIES): string | undefined {
  if (!value) return undefined;
  const lowerVal = String(value).trim().toLowerCase();
  
  const dict = DICTIONARIES[dictionaryName];
  if (!dict || typeof dict !== "object") return undefined;
  
  // 1. Exact match pass
  for (const [canonical, synonyms] of Object.entries(dict)) {
    if (synonyms && Array.isArray(synonyms) && synonyms.includes(lowerVal)) return canonical;
  }
  
  // 2. Whole-word / token inclusion fallback pass for compound strings (e.g. "Active - In Force", "Cancelled Policy")
  for (const [canonical, synonyms] of Object.entries(dict)) {
    if (synonyms && Array.isArray(synonyms)) {
      for (const syn of synonyms) {
        if (syn.length >= 4 && new RegExp(`\\b${syn}\\b`, "i").test(lowerVal)) {
          return canonical;
        }
      }
    }
  }
  
  return undefined;
}

function isLikelyBusinessName(name: string | undefined | null): boolean {
  if (!name) return false;
  const lowerName = String(name).trim().toLowerCase();
  
  for (const suffix of BUSINESS_SUFFIXES) {
    const regex = new RegExp(`\\b${suffix}\\.?$`, "i");
    if (regex.test(lowerName)) {
      return true;
    }
  }
  return false;
}

export function normalizeClientRecord(rawRow: Record<string, any>, originalRawRow?: Record<string, any>) {
  if (!rawRow || typeof rawRow !== "object") return {};
  const normalized = { ...rawRow };
  const metadata: Record<string, string> = {};
  const originalValues: Record<string, string> = {};

  // Clean dirty string placeholders
  if (rawRow.name) normalized.name = parseSafeText(rawRow.name) || rawRow.name;
  if ("email" in rawRow) normalized.email = parseSafeEmail(rawRow.email);
  if ("phone" in rawRow) normalized.phone = parseSafePhone(rawRow.phone);
  if ("alternatePhone" in rawRow) normalized.alternatePhone = parseSafePhone(rawRow.alternatePhone);
  if ("alternateEmail" in rawRow) normalized.alternateEmail = parseSafeEmail(rawRow.alternateEmail);
  if ("whatsapp" in rawRow) normalized.whatsapp = parseSafePhone(rawRow.whatsapp);
  if ("address" in rawRow) normalized.address = parseSafeText(rawRow.address);
  if ("addressLine2" in rawRow) normalized.addressLine2 = parseSafeText(rawRow.addressLine2);
  if ("city" in rawRow) normalized.city = parseSafeText(rawRow.city);
  if ("state" in rawRow) normalized.state = parseSafeText(rawRow.state);
  if ("postalCode" in rawRow) normalized.postalCode = parseSafeText(rawRow.postalCode);
  if ("country" in rawRow) normalized.country = parseSafeText(rawRow.country);
  if ("idNumber" in rawRow) normalized.idNumber = parseSafeText(rawRow.idNumber);
  if ("registrationNumber" in rawRow) normalized.registrationNumber = parseSafeText(rawRow.registrationNumber);
  if ("registeredName" in rawRow) normalized.registeredName = parseSafeText(rawRow.registeredName);
  if ("taxId" in rawRow) normalized.taxId = parseSafeText(rawRow.taxId);
  if ("occupation" in rawRow) normalized.occupation = parseSafeText(rawRow.occupation);
  if ("designation2" in rawRow) normalized.designation2 = parseSafeText(rawRow.designation2);
  if ("notes" in rawRow) normalized.notes = parseSafeText(rawRow.notes);
  if ("contactPerson" in rawRow) normalized.contactPerson = parseSafeText(rawRow.contactPerson);
  if ("contactPerson2" in rawRow) normalized.contactPerson2 = parseSafeText(rawRow.contactPerson2);
  if ("referredBy" in rawRow) normalized.referredBy = parseSafeText(rawRow.referredBy);
  if ("tags" in rawRow) normalized.tags = parseSafeText(rawRow.tags);
  if ("creditTerms" in rawRow) normalized.creditTerms = parseSafeText(rawRow.creditTerms);
  if ("discount" in rawRow) normalized.discount = parseSafeText(rawRow.discount);
  if ("website" in rawRow) normalized.website = parseSafeText(rawRow.website);
  if ("nationality" in rawRow) normalized.nationality = parseSafeText(rawRow.nationality);
  if ("maritalStatus" in rawRow) normalized.maritalStatus = parseSafeText(rawRow.maritalStatus);
  if ("preferredInsurer" in rawRow) normalized.preferredInsurer = parseSafeText(rawRow.preferredInsurer);
  if ("currentInsurer" in rawRow) normalized.currentInsurer = parseSafeText(rawRow.currentInsurer);
  if ("annualTurnover" in rawRow) normalized.annualTurnover = parseSafeNumber(rawRow.annualTurnover);
  if ("numEmployees" in rawRow) normalized.numEmployees = parseSafeNumber(rawRow.numEmployees);
  if ("onboardDate" in rawRow) normalized.onboardDate = parseSafeDate(rawRow.onboardDate);

  // Fallback and multi-column assembly from original raw row (e.g. address1, address2, address3)
  if (originalRawRow) {
    // 1. Multi-line address concatenation
    if (!normalized.address) {
      const addrParts = [
        originalRawRow.address1 || originalRawRow.address_1 || originalRawRow["Address 1"] || originalRawRow["Billing Address 1"],
        originalRawRow.address2 || originalRawRow.address_2 || originalRawRow["Address 2"] || originalRawRow["Billing Address 2"],
        originalRawRow.address3 || originalRawRow.address_3 || originalRawRow["Address 3"] || originalRawRow["Billing Address 3"],
      ].map(p => parseSafeText(p)).filter(Boolean);
      if (addrParts.length > 0) {
        normalized.address = addrParts.join(", ");
      }
    } else {
      const extraParts = [
        originalRawRow.address2 || originalRawRow.address_2 || originalRawRow["Address 2"] || originalRawRow["Billing Address 2"],
        originalRawRow.address3 || originalRawRow.address_3 || originalRawRow["Address 3"] || originalRawRow["Billing Address 3"],
      ].map(p => parseSafeText(p)).filter(Boolean);
      if (extraParts.length > 0) {
        const cur = String(normalized.address).trim();
        const extras = extraParts.filter(p => !cur.toLowerCase().includes(p.toLowerCase())).join(", ");
        if (extras) normalized.address = `${cur}, ${extras}`;
      }
    }

    // 2. Phone fallback
    if (!normalized.phone) {
      const rawPhone = originalRawRow.telephone1 || originalRawRow.telephone || originalRawRow.telephone2 || originalRawRow.mobile || originalRawRow.phone || originalRawRow.contact_no;
      if (rawPhone) normalized.phone = parseSafePhone(rawPhone);
    }

    // 3. Contact person fallback
    if (!normalized.contactPerson) {
      const cp = originalRawRow.contact_person1 || originalRawRow.contact_person || originalRawRow["contact person"] || originalRawRow.contact_person2;
      if (cp) normalized.contactPerson = parseSafeText(cp);
    }

    // 4. UEN / National ID resolution
    const uen = originalRawRow.UEN || originalRawRow.uen || originalRawRow["UEN No"] || originalRawRow["uen_no"];
    if (uen && String(uen).trim() !== "") {
      const cleanUen = parseSafeText(uen);
      // If idNumber was erroneously mapped to a database row ID (like '6749'), replace it with UEN!
      if (!normalized.idNumber || /^\d{1,6}$/.test(String(normalized.idNumber))) {
        if (!normalized.sourceRecordId && normalized.idNumber) {
          normalized.sourceRecordId = normalized.idNumber;
        }
        normalized.idNumber = cleanUen;
      }
      if (!normalized.taxId) {
        normalized.taxId = cleanUen;
      }
    }

    // 5. Client Number (insured_code) fallback
    if (!normalized.clientNumber) {
      const code = originalRawRow.insured_code || originalRawRow.insured_no || originalRawRow.client_code;
      if (code) normalized.clientNumber = parseSafeText(code);
    }

    // 6. Source Record ID fallback
    if (!normalized.sourceRecordId) {
      const sid = originalRawRow.id || originalRawRow.insured_code || originalRawRow.client_id;
      if (sid) normalized.sourceRecordId = parseSafeText(sid);
    }

    // 7. Referred By / Agent fallback
    if (!normalized.referredBy) {
      const agent = originalRawRow["Agent Name"] || originalRawRow.agent_name || originalRawRow.agent_code || originalRawRow.introducer_code || originalRawRow.business_source;
      if (agent) normalized.referredBy = parseSafeText(agent);
    }

    // 8. Alternate Phone / Fax fallback
    if (!normalized.alternatePhone) {
      const altP = originalRawRow.telephone2 || originalRawRow.tel2 || originalRawRow.mobile2 || originalRawRow.fax;
      if (altP) normalized.alternatePhone = parseSafePhone(altP);
    }

    // 9. Alternate Email fallback
    if (!normalized.alternateEmail) {
      const altE = originalRawRow.email_address_1 || originalRawRow.email2 || originalRawRow.alt_email;
      if (altE) normalized.alternateEmail = parseSafeEmail(altE);
    }

    // 10. Address Line 2 fallback
    if (!normalized.addressLine2) {
      const a2 = [
        originalRawRow.address2 || originalRawRow.address_2,
        originalRawRow.address3 || originalRawRow.address_3
      ].map(p => parseSafeText(p)).filter(Boolean).join(", ");
      if (a2) normalized.addressLine2 = a2;
    }

    // 11. Registered Name / Policy Holder fallback
    if (!normalized.registeredName) {
      const regN = originalRawRow.policy_holder || originalRawRow.registered_name || originalRawRow.company_name;
      if (regN) normalized.registeredName = parseSafeText(regN);
    }

    // 12. Secondary Contact Person & Designation
    if (!normalized.contactPerson2) {
      const cp2 = originalRawRow.contact_person2 || originalRawRow.contact_person_2;
      if (cp2) normalized.contactPerson2 = parseSafeText(cp2);
    }
    if (!normalized.designation2) {
      const d2 = originalRawRow.position2 || originalRawRow.designation2;
      if (d2) normalized.designation2 = parseSafeText(d2);
    }

    // 13. Client Tier / Segment / Credit / Onboard Date
    if (!normalized.tags && (originalRawRow.insured_tier || originalRawRow.tier)) {
      normalized.tags = parseSafeText(originalRawRow.insured_tier || originalRawRow.tier);
    }
    if (!normalized.annualTurnover && originalRawRow.credit_limit) {
      normalized.annualTurnover = parseSafeNumber(originalRawRow.credit_limit);
    }
    if (!normalized.creditTerms && originalRawRow.credit_terms) {
      normalized.creditTerms = parseSafeText(originalRawRow.credit_terms);
    }
    if (!normalized.discount && originalRawRow.discount) {
      normalized.discount = parseSafeText(originalRawRow.discount);
    }
    if (!normalized.onboardDate && (originalRawRow.insured_onboard_date || originalRawRow.creation_date)) {
      normalized.onboardDate = parseSafeDate(originalRawRow.insured_onboard_date || originalRawRow.creation_date);
    }
  }

  // 1. Client Type Normalization
  if (rawRow.clientType) {
    const rawStr = String(rawRow.clientType).trim().toLowerCase();
    const mapped = normalizeByDictionary(rawRow.clientType, "clientType");
    if (mapped) {
      if (mapped !== String(rawRow.clientType).trim()) {
        originalValues.clientType = String(rawRow.clientType);
      }
      normalized.clientType = mapped;
      metadata.clientTypeSource = "explicit";
    } else if (rawStr.includes("comm") || rawStr.includes("corp") || rawStr.includes("biz") || rawStr.includes("company") || rawStr.includes("enterprise") || rawStr.includes("sme") || rawStr.includes("bhd") || rawStr.includes("ltd")) {
      originalValues.clientType = String(rawRow.clientType);
      normalized.clientType = "Commercial";
      metadata.clientTypeSource = "fuzzy";
    } else if (rawStr.includes("pers") || rawStr.includes("indiv") || rawStr.includes("retail") || rawStr.includes("consumer") || rawStr.includes("sole")) {
      originalValues.clientType = String(rawRow.clientType);
      normalized.clientType = "Personal";
      metadata.clientTypeSource = "fuzzy";
    } else if (isLikelyBusinessName(rawRow.name)) {
      originalValues.clientType = String(rawRow.clientType);
      normalized.clientType = "Commercial";
      metadata.clientTypeSource = "heuristic";
    } else {
      originalValues.clientType = String(rawRow.clientType);
      normalized.clientType = "Personal";
      metadata.clientTypeSource = "fallback";
    }
  } else {
    if (isLikelyBusinessName(rawRow.name)) {
      normalized.clientType = "Commercial";
      metadata.clientTypeSource = "heuristic";
    } else {
      normalized.clientType = "Personal"; 
      metadata.clientTypeSource = "default";
    }
  }

  if ("dob" in rawRow) normalized.dob = parseDateStrict(rawRow.dob);

  // 2. Gender Normalization
  if (rawRow.gender) {
    const mapped = normalizeByDictionary(rawRow.gender, "gender");
    if (mapped) {
      if (mapped !== String(rawRow.gender).trim()) {
        originalValues.gender = String(rawRow.gender);
      }
      normalized.gender = mapped;
      metadata.genderSource = "explicit";
    } else {
      originalValues.gender = String(rawRow.gender);
      normalized.gender = undefined; 
    }
  }

  // 3. Status Normalization
  if (rawRow.status) {
    const mapped = normalizeByDictionary(rawRow.status, "status");
    if (mapped) {
      if (mapped !== String(rawRow.status).trim()) {
        originalValues.status = String(rawRow.status);
      }
      normalized.status = mapped;
      metadata.statusSource = "explicit";
    } else {
      originalValues.status = String(rawRow.status);
      normalized.status = undefined;
    }
  }

  normalized._meta = metadata;
  normalized._originalValues = originalValues;
  return normalized;
}

function normalizeGeneric(rawRow: Record<string, any>, dictField: string, dictKey: keyof typeof DICTIONARIES) {
  if (!rawRow || typeof rawRow !== "object") return {};
  const normalized = { ...rawRow };
  const metadata: Record<string, string> = { ...(rawRow._meta || {}) };
  const originalValues: Record<string, string> = { ...(rawRow._originalValues || {}) };

  if (rawRow[dictField]) {
    const mapped = normalizeByDictionary(rawRow[dictField], dictKey);
    if (mapped) {
      if (mapped !== String(rawRow[dictField]).trim()) {
        originalValues[dictField] = String(rawRow[dictField]);
      }
      normalized[dictField] = mapped;
      metadata[`${dictField}Source`] = "explicit";
    } else {
      const rawStr = String(rawRow[dictField]).trim();
      originalValues[dictField] = rawStr;
      normalized[dictField] = rawStr.charAt(0).toUpperCase() + rawStr.slice(1);
      metadata[`${dictField}Source`] = "raw";
    }
  }

  normalized._meta = metadata;
  normalized._originalValues = originalValues;
  return normalized;
}

export function normalizePolicyRecord(rawRow: Record<string, any>, regionHint?: string) {
  const norm = normalizeGeneric(rawRow, "status", "policyStatus");
  if (norm.policyNumber) {
    norm.policyNumber = parseSafeText(norm.policyNumber) || norm.policyNumber;
    const cleanPol = String(norm.policyNumber).trim().toUpperCase();
    if (cleanPol === "CANCELLED" || cleanPol === "CANCELED" || cleanPol === "VOID") {
      const docNo = rawRow.document_number || rawRow.doc_ref || rawRow["Document Number"] || rawRow["document_no"];
      norm.policyNumber = docNo ? `CANCELLED-${docNo}` : `CANCELLED-${cleanPol}`;
      norm.status = "Cancelled";
    }
  }
  if ("clientSourceId" in norm) norm.clientSourceId = parseSafeText(norm.clientSourceId);
  if ("clientReference" in norm) norm.clientReference = parseSafeText(norm.clientReference);
  if ("insuredName" in norm) norm.insuredName = parseSafeText(norm.insuredName);
  if ("insurer" in norm) norm.insurer = parseSafeText(norm.insurer);
  if ("insurerName" in norm) norm.insurerName = parseSafeText(norm.insurerName);
  if ("planName" in norm) norm.planName = parseSafeText(norm.planName);
  if ("notes" in norm) norm.notes = parseSafeText(norm.notes);

  const safeRegionHint = typeof regionHint === "string" ? regionHint : undefined;
  if ("effectiveDate" in norm) norm.effectiveDate = parseDateStrict(norm.effectiveDate, safeRegionHint);
  if ("startDate" in norm) norm.startDate = parseDateStrict(norm.startDate, safeRegionHint);
  if ("expiryDate" in norm) norm.expiryDate = parseDateStrict(norm.expiryDate, safeRegionHint);
  if ("endDate" in norm) norm.endDate = parseDateStrict(norm.endDate, safeRegionHint);
  if ("policyIssueDate" in norm) norm.policyIssueDate = parseDateStrict(norm.policyIssueDate, safeRegionHint);
  if ("issueDate" in norm) norm.issueDate = parseDateStrict(norm.issueDate, safeRegionHint);
  if ("billingDate" in norm) norm.billingDate = parseDateStrict(norm.billingDate, safeRegionHint);
  if ("endorsementDate" in norm) norm.endorsementDate = parseDateStrict(norm.endorsementDate, safeRegionHint);
  
  // Normalize lineOfBusiness / policyType from raw string
  const rawLob = norm.lineOfBusiness || norm.policyType || norm.lineofbusiness;
  if (rawLob) {
    const mappedLob = normalizeByDictionary(rawLob, "lineOfBusiness");
    if (mappedLob) {
      norm.lineOfBusiness = mappedLob;
      norm.policyType = mappedLob;
    }
  }

  // Handle flexible premium aliases
  const rawPrem = norm.premium ?? norm.premiumAmount ?? norm.grossPremium ?? norm.annualPremium;
  if (rawPrem !== undefined) norm.premium = parseNumberStrict(rawPrem);
  if ("grossPremium" in norm) norm.grossPremium = parseNumberStrict(norm.grossPremium);
  if ("netPremium" in norm) norm.netPremium = parseNumberStrict(norm.netPremium);
  if ("totalDue" in norm) norm.totalDue = parseNumberStrict(norm.totalDue);
  if ("policyHandler" in norm) norm.policyHandler = parseSafeText(norm.policyHandler);
  if ("currency" in norm) norm.currency = parseSafeText(norm.currency);
  if ("previousPolicyNo" in norm) norm.previousPolicyNo = parseSafeText(norm.previousPolicyNo);
  if ("tax" in norm || "taxAmount" in norm) norm.tax = parseNumberStrict(norm.tax ?? norm.taxAmount);
  if ("sumInsured" in norm) norm.sumInsured = parseNumberStrict(norm.sumInsured);
  if ("commissionRate" in norm) norm.commissionRate = parseNumberStrict(norm.commissionRate);
  return norm;
}

export function normalizeClaimRecord(rawRow: Record<string, any>, regionHint?: string) {
  const safeRegionHint = typeof regionHint === "string" ? regionHint : undefined;
  const norm = normalizeGeneric(rawRow, "status", "claimStatus");
  if (norm.claimNumber) norm.claimNumber = parseSafeText(norm.claimNumber) || norm.claimNumber;
  if (norm.policyNumber) norm.policyNumber = parseSafeText(norm.policyNumber) || norm.policyNumber;
  if ("claimant" in norm) norm.claimant = parseSafeText(norm.claimant);
  if ("remarks" in norm) norm.remarks = parseSafeText(norm.remarks);
  if ("lossDate" in norm) norm.lossDate = parseDateStrict(norm.lossDate, safeRegionHint);
  if ("reportDate" in norm) norm.reportDate = parseDateStrict(norm.reportDate, safeRegionHint);
  if ("filedDate" in norm) norm.filedDate = parseDateStrict(norm.filedDate, safeRegionHint);
  if ("settledDate" in norm) norm.settledDate = parseDateStrict(norm.settledDate, safeRegionHint);
  
  const rawClaimAmt = norm.claimAmount ?? norm.amount;
  if (rawClaimAmt !== undefined) norm.claimAmount = parseNumberStrict(rawClaimAmt);
  if ("paid" in norm || "paidAmount" in norm) norm.paid = parseNumberStrict(norm.paid ?? norm.paidAmount);
  if ("reserve" in norm || "reserveAmount" in norm) norm.reserve = parseNumberStrict(norm.reserve ?? norm.reserveAmount);
  if ("recovery" in norm || "recoveredAmount" in norm) norm.recovery = parseNumberStrict(norm.recovery ?? norm.recoveredAmount);
  return norm;
}

export function normalizeCommissionRecord(rawRow: Record<string, any>, regionHint?: string) {
  const safeRegionHint = typeof regionHint === "string" ? regionHint : undefined;
  const norm = normalizeGeneric(rawRow, "status", "commissionStatus");
  if (norm.policyNumber) norm.policyNumber = parseSafeText(norm.policyNumber) || norm.policyNumber;
  if ("clientSourceId" in norm) norm.clientSourceId = parseSafeText(norm.clientSourceId);
  if ("policySourceId" in norm) norm.policySourceId = parseSafeText(norm.policySourceId);
  
  // Support both canonical and legacy profile field names
  const rawExpectedDate = norm.expectedDate ?? norm.dueDate;
  const rawReceivedDate = norm.receivedDate ?? norm.paidDate ?? norm.statementDate ?? norm.stmtDate;
  const rawAmount = norm.amount ?? norm.commissionAmount;
  const rawPercentage = norm.percentage ?? norm.commissionRate;

  if (rawExpectedDate !== undefined) norm.expectedDate = parseDateStrict(rawExpectedDate, safeRegionHint);
  if (rawReceivedDate !== undefined) norm.receivedDate = parseDateStrict(rawReceivedDate, safeRegionHint);
  if (rawAmount !== undefined) norm.amount = parseNumberStrict(rawAmount);
  if (rawPercentage !== undefined) norm.percentage = parseNumberStrict(rawPercentage);
  
  return norm;
}

export function normalizeTransactionRecord(rawRow: Record<string, any>) {
  const norm = normalizeGeneric(rawRow, "type", "transactionType");
  if (norm.policyNumber) norm.policyNumber = parseSafeText(norm.policyNumber) || norm.policyNumber;
  if ("clientName" in norm) norm.clientName = parseSafeText(norm.clientName);
  if ("reference" in norm) norm.reference = parseSafeText(norm.reference);
  if ("description" in norm) norm.description = parseSafeText(norm.description);
  if ("notes" in norm) norm.notes = parseSafeText(norm.notes);
  if ("date" in norm) norm.date = parseDateStrict(norm.date);
  if ("amount" in norm) norm.amount = parseNumberStrict(norm.amount);

  // Normalize paymentMethod to canonical PelSure values
  if (norm.paymentMethod) {
    const mappedMethod = normalizeByDictionary(norm.paymentMethod, "paymentMethod");
    if (mappedMethod) {
      norm.paymentMethod = mappedMethod;
    }
  }

  return norm;
}

