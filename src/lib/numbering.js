// Shared numbering utilities for generating human-readable business numbers
function padNumber(num, length) {
  return String(num).padStart(Math.max(0, Number(length) || 0), "0");
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSeriesPattern(series = {}, regionCode = "", now = new Date()) {
  const cfg = series || {};
  const tokens = [];
  if (cfg.prefix) {
    const rawPrefix = String(cfg.prefix).toUpperCase();
    if (rawPrefix === "LD" || rawPrefix === "LEAD") {
      tokens.push("(?:LD|LEAD)");
    } else {
      tokens.push(escapeRegex(String(cfg.prefix)));
    }
  }
  if (cfg.includeRegionCode && regionCode) tokens.push(escapeRegex(String(regionCode).toUpperCase()));
  if (cfg.includeYear) tokens.push(String(now.getFullYear()));
  if (cfg.includeMonth) tokens.push(String(now.getMonth() + 1).padStart(2, "0"));

  const prefix = tokens.join("-");
  const suffix = cfg.suffix ? `-${escapeRegex(String(cfg.suffix))}` : "";
  return new RegExp(`^${prefix ? `${prefix}-` : ""}(\\d+)${suffix}$`, "i");
}

function extractSeriesNumber(reference, series = {}, regionCode = "", now = new Date()) {
  const refStr = String(reference ?? "").trim();
  if (!refStr) return null;

  // 1. Try exact series pattern
  const exactMatch = refStr.match(buildSeriesPattern(series, regionCode, now));
  if (exactMatch) {
    const numeric = Number(exactMatch[1]);
    if (Number.isFinite(numeric) && numeric < 50000) return numeric;
  }

  // 2. Try generic cross-region pattern (same prefix, year, optional 2-4 letter region code)
  const cfg = series || {};
  const rawPrefix = String(cfg.prefix || "").trim().toUpperCase();
  const yearStr = cfg.includeYear ? String(now.getFullYear()) : "";
  if (rawPrefix) {
    const prefixRegex = (rawPrefix === "LD" || rawPrefix === "LEAD") ? "(?:LD|LEAD)" : escapeRegex(rawPrefix);
    const suffixRegex = cfg.suffix ? `-${escapeRegex(String(cfg.suffix))}` : "";
    const crossPattern = new RegExp(`^${prefixRegex}(?:-[A-Za-z]{2,4})?${yearStr ? `-${yearStr}` : ""}(?:-\\d{2})?-(\\d+)${suffixRegex}$`, "i");
    const crossMatch = refStr.match(crossPattern);
    if (crossMatch) {
      const numeric = Number(crossMatch[1]);
      if (Number.isFinite(numeric) && numeric < 50000) return numeric;
    }
  }

  // 3. Fallback: if reference starts with prefix, extract last trailing digits
  if (rawPrefix && refStr.toUpperCase().startsWith(rawPrefix)) {
    const trailingMatch = refStr.match(/(\d+)(?!.*\d)/);
    if (trailingMatch) {
      const numeric = Number(trailingMatch[1]);
      if (Number.isFinite(numeric) && numeric < 50000) return numeric;
    }
  }

  return null;
}

function shouldReset(resetRule, lastReset = {}, now = new Date()) {
  if (!resetRule || resetRule === "Never") return false;
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  if (resetRule === "Yearly") {
    return Number(lastReset.year) !== year;
  }
  if (resetRule === "Monthly") {
    return Number(lastReset.year) !== year || Number(lastReset.month) !== month;
  }
  return false;
}

function generateForSeries(series = {}, regionCode = "", now = new Date(), lastReset = {}) {
  const cfg = series || {};
  const resetNeeded = shouldReset(cfg.resetRule, lastReset, now);
  let numeric = Number.isFinite(Number(cfg.nextNumber)) ? Number(cfg.nextNumber) : Number(cfg.startingNumber || 1);
  if (!numeric || numeric < Number(cfg.startingNumber || 1)) numeric = Number(cfg.startingNumber || 1);
  if (resetNeeded) numeric = Number(cfg.startingNumber || 1);

  const tokens = [];
  if (cfg.prefix) tokens.push(String(cfg.prefix));
  if (cfg.includeRegionCode && regionCode) tokens.push(String(regionCode).toUpperCase());
  if (cfg.includeYear) tokens.push(String(now.getFullYear()));
  if (cfg.includeMonth) tokens.push(String(now.getMonth() + 1).padStart(2, "0"));

  tokens.push(padNumber(numeric, cfg.paddingLength || 0));

  if (cfg.suffix) tokens.push(String(cfg.suffix));

  const generated = tokens.join("-");

  const updatedNext = numeric + 1;
  const nextMeta = { nextNumber: updatedNext };
  if (resetNeeded) {
    nextMeta.lastResetYear = now.getFullYear();
    nextMeta.lastResetMonth = now.getMonth() + 1;
  }

  return { generated, updatedNext, resetApplied: resetNeeded, nextMeta };
}

function previewForSeries(series = {}, regionCode = "", now = new Date()) {
	return generateForSeries(series, regionCode, now).generated;
}

function nextAvailableForSeries(series = {}, regionCode = "", usedReferences = [], now = new Date()) {
  const cfg = series || {};
  const startingNumber = Number(cfg.startingNumber || 1);
  const configuredNext = Number(cfg.nextNumber || 1);
  const refSet = new Set(
    (Array.isArray(usedReferences) ? usedReferences : [])
      .map((r) => String(r || "").trim().toUpperCase())
      .filter(Boolean)
  );

  const highestUsed = Array.isArray(usedReferences)
    ? usedReferences.reduce((max, value) => {
        const numeric = extractSeriesNumber(value, cfg, regionCode, now);
        if (numeric == null) return max;
        return numeric > max ? numeric : max;
      }, 0)
    : 0;

  let nextNumber = Math.max(startingNumber, configuredNext, highestUsed + 1);
  let candidate = generateForSeries({ ...cfg, nextNumber }, regionCode, now).generated;

  // Collision guard: loop until candidate is unique
  while (refSet.has(candidate.toUpperCase())) {
    nextNumber++;
    candidate = generateForSeries({ ...cfg, nextNumber }, regionCode, now).generated;
  }

  return candidate;
}

export const REGIONAL_DOCUMENT_PREFIXES = {
  US: {
    coi: "ACD",
    acord25: "ACD",
    acord28: "ACD28",
    autoCard: "AID",
    acord50: "AID",
    remarks: "REM",
    acord101: "REM",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  UK: {
    coi: "COC",
    fcaCoc: "COC",
    motorCert: "CMI",
    cmi: "CMI",
    employersLiability: "EL",
    el: "EL",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  IN: {
    coi: "CN",
    coverNote: "CN",
    form51: "F51",
    f51: "F51",
    hypothecation: "HYP",
    hyp: "HYP",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  MY: {
    coi: "CN",
    coverNote: "CN",
    coc: "COC",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  SG: {
    coi: "CN",
    coverNote: "CN",
    wica: "WICA",
    coc: "COC",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  AE: {
    coi: "CN",
    coverNote: "CN",
    rta: "RTA",
    motorCert: "RTA",
    coc: "COC",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  UAE: {
    coi: "CN",
    coverNote: "CN",
    rta: "RTA",
    motorCert: "RTA",
    coc: "COC",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  AU: {
    coi: "COC",
    coverNote: "CN",
    coc: "COC",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
  GLOBAL: {
    coi: "COC",
    policy: "POL",
    schedule: "POL",
    invoice: "INV",
    debitNote: "INV",
    receipt: "RCT",
    closingStatement: "CS",
    statement: "CS",
    endorsement: "END",
  },
};

export function getDefaultCertificatePrefix(regionCode = "", docType = "coi") {
  const reg = String(regionCode || "").toUpperCase();
  const normalizedRegion =
    reg === "GB" ? "UK" :
    reg === "UAE" ? "AE" :
    REGIONAL_DOCUMENT_PREFIXES[reg] ? reg : "GLOBAL";

  const prefixes = REGIONAL_DOCUMENT_PREFIXES[normalizedRegion] || REGIONAL_DOCUMENT_PREFIXES.GLOBAL;
  return prefixes[docType] || prefixes.coi || "COC";
}

export function isDefaultCertificatePrefix(prefix) {
  const p = String(prefix || "").trim().toUpperCase();
  return !p || [
    "COC", "ACD", "ACD28", "AID", "REM", "CN", "COI",
    "CMI", "EL", "F51", "HYP", "WICA", "RTA", "INV", "RCT", "CS", "END", "POL"
  ].includes(p);
}

export function deriveDocumentNumber(policy = {}, agency = {}, options = {}, fallbackPrefix = "DOC") {
  if (options.certNo || options.certificateNumber || options.referenceNumber || options.docNo) {
    return String(options.certNo || options.certificateNumber || options.referenceNumber || options.docNo);
  }

  const regionCode = String(agency?.regionCode || agency?.regionPreset?.code || agency?.countryCode || "GL").toUpperCase();
  const reg = regionCode === "GB" ? "UK" : regionCode === "UAE" ? "AE" : regionCode || "GL";
  const now = new Date();
  const year = String(now.getFullYear());

  const polNumRaw = String(policy.policyNumber || policy.policyNo || policy.id || "1001").trim();
  const seqMatch = polNumRaw.match(/(\d+)(?!.*\d)/);
  const polSeq = seqMatch ? seqMatch[1] : "0001";

  const prefix = String(fallbackPrefix || "DOC").trim().toUpperCase();
  return `${prefix}-${reg}-${year}-${polSeq.padStart(4, "0")}`;
}

export { generateForSeries, nextAvailableForSeries, previewForSeries, shouldReset, padNumber };

