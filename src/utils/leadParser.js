/**
 * PelSure Global Multi-Region Smart Inbound Lead & Risk Parser
 * 
 * God-Level 7-Pillar Lead Architecture:
 * - Pillar 1: RFC 2369 / RFC 3834 Bulk Header Gating
 * - Pillar 2: Conversational Geometry (Length Bound, Link Density)
 * - Pillar 3: Semantic 4-Slot Insurance Matrix (Intent, Risk, Identity, Financial)
 * - Pillar 4: Multi-Vector Entity Graph Resolution (Zero Duplicates)
 * - Pillar 5: Indicative Pre-Computation Payload Generation
 */

import {
  sanitizeInboundString,
  safeDeepSanitizeObject,
  safeJsonParse,
  validateAttachmentSafety,
} from "./securitySanitizer.js";
import { getCommercialFamily, isCommercialPolicyType } from "../config/quoteFieldHelper.js";

const MAX_RAW_LENGTH = 10000;
const MAX_FIELD_LENGTH = 255;

export function sanitizeLeadText(str) {
  if (!str) return "";
  return sanitizeInboundString(str, MAX_RAW_LENGTH);
}

function truncate(str, max = MAX_FIELD_LENGTH) {
  if (!str) return "";
  const s = String(str).trim();
  return s.length > max ? s.slice(0, max) : s;
}

// ─── Commercial Multi-Line Policy Classifier & Extractor ────────────────────

/**
 * Detects specific insurance policy subtype from unstructured inbound lead text/subject.
 * Covers 15+ Commercial lines, specialty, group, and personal lines across global regions.
 */
export function detectPolicySubtype(rawText = "", subject = "", countryCode = "MY") {
  const combined = `${subject} ${rawText}`.toLowerCase();
  const reg = String(countryCode || "MY").toUpperCase();

  // 1. Engineering Lines (CAR prioritized before EAR so testing & commissioning does not hijack CAR RFPs)
  if (
    combined.includes("contractors all risk") ||
    combined.includes("contractor's all risk") ||
    combined.includes("contractor all risk") ||
    combined.includes("contractors all risks") ||
    combined.includes("car policy") ||
    combined.includes("car quote") ||
    combined.includes("car insurance") ||
    combined.includes("builders risk") ||
    combined.includes("builder's risk") ||
    combined.includes("contract works") ||
    combined.includes("construction all risk") ||
    combined.includes("civil engineering works") ||
    combined.includes("infrastructure works")
  ) {
    return "Contractor's All Risk (CAR)";
  }

  if (
    combined.includes("erection all risk") ||
    combined.includes("erection all risks") ||
    combined.includes("ear policy") ||
    combined.includes("ear quote") ||
    combined.includes("ear insurance") ||
    combined.includes("plant installation") ||
    combined.includes("machinery installation") ||
    combined.includes("testing & commissioning") ||
    combined.includes("testing and commissioning")
  ) {
    return "Erection All Risks (EAR)";
  }

  // 2. Financial & Professional Lines
  if (
    combined.includes("medical malpractice") ||
    combined.includes("medmal") ||
    combined.includes("clinical negligence") ||
    combined.includes("physician indemnity") ||
    combined.includes("doctor liability") ||
    combined.includes("surgeon indemnity") ||
    combined.includes("dental malpractice") ||
    combined.includes("clinic liability") ||
    combined.includes("hospital malpractice")
  ) {
    return "Medical Malpractice Liability";
  }

  if (
    combined.includes("professional indemnity") ||
    combined.includes("errors & omissions") ||
    combined.includes("errors and omissions") ||
    combined.includes("e&o") ||
    combined.includes("pi policy") ||
    combined.includes("pi insurance") ||
    combined.includes("professional liability") ||
    combined.includes("consultant indemnity") ||
    combined.includes("architect indemnity") ||
    combined.includes("lawyer indemnity") ||
    combined.includes("accountant indemnity")
  ) {
    return "Professional Indemnity";
  }

  if (
    combined.includes("directors and officers") ||
    combined.includes("directors & officers") ||
    combined.includes("d&o") ||
    combined.includes("management liability") ||
    combined.includes("board liability") ||
    combined.includes("executive liability")
  ) {
    return "Directors & Officers (D&O)";
  }

  // 3. Trade Credit, Crime & Bonds
  if (
    combined.includes("trade credit") ||
    combined.includes("credit insurance") ||
    combined.includes("accounts receivable insurance") ||
    combined.includes("buyer default") ||
    combined.includes("insolvency cover")
  ) {
    return "Trade Credit Insurance";
  }

  if (
    combined.includes("money insurance") ||
    combined.includes("cash in transit") ||
    combined.includes("cash in safe") ||
    combined.includes("cit insurance") ||
    combined.includes("money in premises") ||
    combined.includes("safe burglary")
  ) {
    return "Money Insurance";
  }

  if (
    combined.includes("performance bond") ||
    combined.includes("tender bond") ||
    combined.includes("advance payment bond") ||
    combined.includes("surety bond") ||
    combined.includes("guarantee bond")
  ) {
    return "Performance Bond";
  }

  // 4. Marine Cargo & Logistics
  if (
    combined.includes("marine cargo") ||
    combined.includes("cargo insurance") ||
    combined.includes("ocean cargo") ||
    combined.includes("ocean marine") ||
    combined.includes("goods in transit") ||
    combined.includes("freight liability") ||
    combined.includes("inland transit") ||
    combined.includes("open cover") ||
    combined.includes("institute cargo") ||
    combined.includes("icc_a") ||
    combined.includes("icc a")
  ) {
    return "Marine Cargo";
  }

  // 5. Statutory Workforce Protection
  if (
    combined.includes("foreign worker") ||
    combined.includes("foreign workers") ||
    combined.includes("fwcs") ||
    combined.includes("skhppa")
  ) {
    return "Foreign Workers (FWCS / SKHPPA)";
  }

  if (
    combined.includes("wica") ||
    combined.includes("work injury compensation")
  ) {
    return "Work Injury Compensation (WICA)";
  }

  if (
    combined.includes("workmen") ||
    combined.includes("workers comp") ||
    combined.includes("workers' compensation") ||
    combined.includes("wca 1952") ||
    combined.includes("employees compensation") ||
    combined.includes("employer's liability") ||
    combined.includes("employers liability")
  ) {
    return reg === "SG" ? "Work Injury Compensation (WICA)" : "Workmen Compensation";
  }

  // 6. Casualty & General Liability
  if (
    combined.includes("public liability") ||
    combined.includes("product liability") ||
    combined.includes("products liability") ||
    combined.includes("public & products") ||
    combined.includes("public and products") ||
    combined.includes("commercial general liability") ||
    combined.includes("cgl")
  ) {
    return "Public & Products Liability";
  }

  // 7. Property & Multi-Peril
  if (
    combined.includes("industrial all risk") ||
    combined.includes("industrial all risks") ||
    combined.includes("iar policy") ||
    combined.includes("iar insurance")
  ) {
    return "Industrial All Risk (IAR)";
  }

  if (
    combined.includes("commercial fire") ||
    combined.includes("business fire") ||
    combined.includes("warehouse fire") ||
    combined.includes("factory fire") ||
    combined.includes("commercial property fire") ||
    combined.includes("fire & allied perils") ||
    combined.includes("fire and perils") ||
    combined.includes("commercial property") ||
    combined.includes("business interruption")
  ) {
    return "Commercial Fire & Allied Perils";
  }

  // 8. Healthcare & Benefits
  if (
    combined.includes("group medical") ||
    combined.includes("group hospitalization") ||
    combined.includes("ghs") ||
    combined.includes("gtl") ||
    combined.includes("corporate healthcare") ||
    combined.includes("employee health benefits") ||
    combined.includes("staff medical")
  ) {
    return "Corporate Group Medical (GHS/GTL)";
  }

  // 9. Personal Lines
  if (
    combined.includes("houseowner") ||
    combined.includes("householder") ||
    combined.includes("dwelling") ||
    combined.includes("home insurance") ||
    combined.includes("residential fire") ||
    combined.includes("building & contents") ||
    combined.includes("building and contents")
  ) {
    return "Dwelling / Fire";
  }

  if (
    combined.includes("travel insurance") ||
    combined.includes("travel policy") ||
    combined.includes("overseas travel") ||
    combined.includes("flight insurance") ||
    combined.includes("trip cancellation")
  ) {
    return "Travel";
  }

  if (
    combined.includes("personal accident") ||
    combined.includes("individual pa") ||
    combined.includes("group personal accident") ||
    combined.includes("gpa")
  ) {
    return "Personal Accident";
  }

  if (
    combined.includes("term life") ||
    combined.includes("whole life") ||
    combined.includes("life insurance") ||
    combined.includes("keyman")
  ) {
    return "Life / Term";
  }

  if (
    combined.includes("motorcycle") ||
    combined.includes("motorbike") ||
    combined.includes("superbike") ||
    combined.includes("scooter") ||
    combined.includes("2-wheeler")
  ) {
    return "Motorcycle";
  }

  // Generic commercial fallback
  if (
    combined.includes("commercial") ||
    combined.includes("business insurance") ||
    combined.includes("corporate insurance") ||
    combined.includes("commercial package") ||
    combined.includes("sme package")
  ) {
    return "Commercial Combined Package";
  }

  return "Auto";
}

/**
 * Maps policy subtype into top-level Line of Business.
 */
export function detectLineOfBusiness(rawText = "", subject = "", countryCode = "MY") {
  const subtype = detectPolicySubtype(rawText, subject, countryCode);
  if (isCommercialPolicyType(subtype)) {
    if (subtype === "Marine Cargo") return "Marine";
    return "Commercial";
  }
  switch (subtype) {
    case "Contractor's All Risk (CAR)":
    case "Erection All Risks (EAR)":
    case "Public & Products Liability":
    case "Professional Indemnity":
    case "Professional Indemnity (PI)":
    case "Directors & Officers (D&O)":
    case "Medical Malpractice Liability":
    case "Trade Credit Insurance":
    case "Money Insurance":
    case "Performance Bond":
    case "Industrial All Risk (IAR)":
    case "Commercial Fire & Allied Perils":
    case "Commercial Combined Package":
    case "Workmen Compensation":
    case "Workmen's Compensation":
    case "Work Injury Compensation (WICA)":
    case "Foreign Workers (FWCS / SKHPPA)":
      return "Commercial";
    case "Marine Cargo":
      return "Marine";
    case "Corporate Group Medical (GHS/GTL)":
    case "Personal Accident":
      return "Health";
    case "Travel":
      return "Travel";
    case "Dwelling / Fire":
      return "Home";
    case "Life / Term":
      return "Life";
    case "Motorcycle":
    case "Auto":
    default:
      return "Auto";
  }
}

/**
 * Deep Multi-Line Commercial Underwriting Field Extractor
 */
export function extractCommercialFields(sanitizedText = "", policySubtype = "", countryCode = "MY") {
  const text = String(sanitizedText || "");
  const details = {};

  // Common Financial: Annual Turnover / Gross Revenue
  const revMatch = text.match(/(?:(?:annual|gross|projected)?\s*(?:turnover|revenue|sales|income)|annual\s*fee\s*income)\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (revMatch) {
    const parsedRev = parseFloat(revMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsedRev) && parsedRev > 1000) {
      details.annualRevenue = parsedRev;
      details.annualTurnover = parsedRev;
    }
  }

  // 1. Engineering (CAR / EAR)
  const contractTitleMatch = text.match(/(?:(?:contract|project)\s*(?:title|name|description)|(?:proposed|construction\s*of|erection\s*of|installation\s*of))\s*[:=-]?\s*([^\n\r]{5,100})/i);
  if (contractTitleMatch) {
    details.contractTitle = contractTitleMatch[1].trim();
  }

  const principalMatch = text.match(/(?:^|\n|[•\-*])\s*(?:principal|employer|developer|client|project\s*owner)\s*[:=-]\s*([a-zA-Z0-9 &.'-]{2,80})/i) ||
                         text.match(/\b(?:principal|employer|developer)\s*[:=-]\s*([a-zA-Z0-9 &.'-]{2,80})/i);
  if (principalMatch) {
    details.principalName = principalMatch[1].trim();
  }

  const contractorMatch = text.match(/(?:^|\n|[•\-*])\s*(?:main\s*contractor|general\s*contractor|contractor|turnkey\s*contractor|builder)\s*[:=-]\s*([a-zA-Z0-9 &.'-]{2,80})/i) ||
                          text.match(/\b(?:main\s*contractor|general\s*contractor|turnkey\s*contractor)\s*[:=-]\s*([a-zA-Z0-9 &.'-]{2,80})/i);
  if (contractorMatch) {
    details.mainContractorName = contractorMatch[1].trim();
  }

  const siteMatch = text.match(/(?:site(?:\s*location|\s*address)?|project\s*(?:site|location)|works\s*location)\s*[:=-]?\s*([^\n\r]{5,150})/i);
  if (siteMatch) {
    details.siteAddress = siteMatch[1].trim();
  }

  const contractValMatch = text.match(/(?:contract(?:\s*works)?\s*(?:value|sum|amount)|project\s*(?:value|cost))\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (contractValMatch) {
    const cv = parseFloat(contractValMatch[1].replace(/,/g, ""));
    if (Number.isFinite(cv) && cv > 500) details.contractWorksValue = cv;
  }

  const cpmMatch = text.match(/(?:plant(?:\s*and|\s*&)?\s*machinery|cpm(?:\s*value)?|machinery\s*value|equipment\s*value)\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (cpmMatch) {
    const pv = parseFloat(cpmMatch[1].replace(/,/g, ""));
    if (Number.isFinite(pv) && pv > 500) details.plantMachineryValue = pv;
  }

  const debrisMatch = text.match(/(?:removal\s*of\s*debris|debris\s*removal)\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (debrisMatch) {
    const dv = parseFloat(debrisMatch[1].replace(/,/g, ""));
    if (Number.isFinite(dv) && dv > 100) details.removalOfDebrisLimit = dv;
  }

  const tplMatch = text.match(/(?:third\s*party\s*liability|tpl(?:\s*limit)?|section\s*ii(?:\s*limit)?|liability\s*limit)\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (tplMatch) {
    const tv = parseFloat(tplMatch[1].replace(/,/g, ""));
    if (Number.isFinite(tv) && tv > 1000) details.thirdPartyLiabilityLimit = tv;
  }

  const dlpMatch = text.match(/(?:maintenance(?:\s*period)?|defects\s*liability(?:\s*period)?|dlp)\s*[:=-]?\s*(\d{1,2})\s*(?:months?|mths?|yrs?|years?)?/i);
  if (dlpMatch) {
    details.maintenancePeriodMonths = parseInt(dlpMatch[1], 10);
  }

  const testingMatch = text.match(/(?:testing(?:\s*(?:and|&)?\s*commissioning)?(?:\s*period)?)\s*[:=-]?\s*(\d{1,2})\s*(?:weeks?|wks?|days?)?/i);
  if (testingMatch) {
    details.testingPeriodWeeks = parseInt(testingMatch[1], 10);
  }

  // 2. Marine Cargo
  const isMarineOrTransit = policySubtype === "Marine Cargo" || /marine|cargo|transit|voyage|shipment|freight/i.test(text);
  if (isMarineOrTransit) {
    const routeMatch = text.match(/(?:(?:voyage|shipment|transit|cargo\s*route)\s*(?:is|from|:)?\s*)?(?:from\s+(?:port\s+of\s+)?([a-zA-Z\s]{3,40}?)\s+to\s+(?:port\s+of\s+)?([a-zA-Z\s]{3,40}))(?:\r|\n|,|\.|$)/i);
    if (routeMatch) {
      details.voyageFromPort = routeMatch[1].trim();
      details.voyageToDestination = routeMatch[2].trim();
    }

    const polMatch = text.match(/(?:voyage\s*from|port\s*of\s*(?:loading|origin|departure)|origin\s*port|from\s*port|pol)\s*(?:[:=-]|\s+is\s+)?\s*([^\n\r,;]{3,60})/i);
    if (polMatch && !details.voyageFromPort) details.voyageFromPort = polMatch[1].trim();

    const podMatch = text.match(/(?:voyage\s*to|port\s*of\s*(?:discharge|destination|entry)|destination\s*port|to\s*port|pod)\s*(?:[:=-]|\s+is\s+)?\s*([^\n\r,;]{3,60})/i);
    if (podMatch && !details.voyageToDestination) details.voyageToDestination = podMatch[1].trim();

    const commodityMatch = text.match(/(?:^|\n)\s*[•\-*]?\s*(?:commodity|interest\s*insured|goods\s*(?:description|type)?|cargo(?:\s*description)?)\s*[:=-]\s*([^\n\r]{3,100})/i) ||
                           text.match(/\b(?:commodity|interest\s*insured)\s*[:=-]\s*([^\n\r]{3,100})/i);
    if (commodityMatch) {
      const rawCargo = commodityMatch[1].trim();
      if (!/^(?:open\s*cover|quotation|quote|insurance|policy)$/i.test(rawCargo)) {
        details.cargoDescription = rawCargo;
      }
    }

    const aobMatch = text.match(/(?:limit\s*any\s*one\s*(?:conveyance|shipment|bottom|vessel)|any\s*one\s*(?:bottom|conveyance|sending)|aob|aoc|consignment\s*value)(?:\s*\([^)]*\))?\s*(?:[:=-]|\s+is\s+)?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
    if (aobMatch) {
      const aob = parseFloat(aobMatch[1].replace(/,/g, ""));
      if (Number.isFinite(aob) && aob > 500) details.limitPerConveyance = aob;
    }

    if (/\b(?:icc\s*[-_\s]?a\b|institute\s*cargo\s*clauses?\s*\(?a\)?)/i.test(text)) {
      details.clausesCode = "ICC_A";
    } else if (/\b(?:icc\s*[-_\s]?b\b|institute\s*cargo\s*clauses?\s*\(?b\)?)/i.test(text)) {
      details.clausesCode = "ICC_B";
    } else if (/\b(?:icc\s*[-_\s]?c\b|institute\s*cargo\s*clauses?\s*\(?c\)?)/i.test(text)) {
      details.clausesCode = "ICC_C";
    }
  }

  // 3. Workforce & WCA
  const wageMatch = text.match(/(?:annual\s*(?:wage\s*roll|wageroll|payroll|salaries)|wage\s*roll|payroll)\s*(?:[:=-]|\s+is\s+)?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (wageMatch) {
    const wr = parseFloat(wageMatch[1].replace(/,/g, ""));
    if (Number.isFinite(wr) && wr > 1000) details.annualWageroll = wr;
  }

  const clericalMatch = text.match(/(?:(\d+)\s*(?:clerical|office|admin(?:istrative)?|management)\s*(?:staff|workers?|employees?)?|(?:clerical|office|admin(?:istrative)?|management)\s*(?:staff|count|employees?)?\s*[:=-]?\s*(\d+))/i);
  if (clericalMatch) details.clericalHeadcount = parseInt(clericalMatch[1] || clericalMatch[2], 10);

  const manualMatch = text.match(/(?:(\d+)\s*(?:manual|site|operational|factory|labour|trades)\s*(?:workers?|staff|employees?)?|(?:manual|site|operational|factory|labour|trades)\s*(?:staff|count|workers?|employees?)?\s*[:=-]?\s*(\d+))/i);
  if (manualMatch) details.manualHeadcount = parseInt(manualMatch[1] || manualMatch[2], 10);

  // 4. Professional Indemnity & D&O
  const retroMatch = text.match(/(?:retroactive\s*date|retro\s*date)\s*[:=-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|inception)/i);
  if (retroMatch) details.retroactiveDate = retroMatch[1].trim();

  const boardMatch = text.match(/(?:board\s*(?:members?|count|size)|number\s*of\s*directors|directors\s*count)\s*[:=-]?\s*(\d+)/i);
  if (boardMatch) details.boardCount = parseInt(boardMatch[1], 10);

  // 5. Property / Fire / Assets
  const bldgMatch = text.match(/(?:building(?:\s*sum\s*insured|\s*value)?)\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (bldgMatch) {
    const bv = parseFloat(bldgMatch[1].replace(/,/g, ""));
    if (Number.isFinite(bv) && bv > 1000) details.buildingValue = bv;
  }

  const contMatch = text.match(/(?:contents|fixtures\s*(?:&|and)\s*fittings)\s*(?:sum\s*insured|value)?\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (contMatch) {
    const cv = parseFloat(contMatch[1].replace(/,/g, ""));
    if (Number.isFinite(cv) && cv > 500) details.contentsValue = cv;
  }

  const stkMatch = text.match(/(?:stock(?:\s*in\s*trade)?|inventory)\s*(?:sum\s*insured|value)?\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (stkMatch) {
    const sv = parseFloat(stkMatch[1].replace(/,/g, ""));
    if (Number.isFinite(sv) && sv > 500) details.stockValue = sv;
  }

  if (/\b(?:class\s*1a|brick|concrete)\b/i.test(text)) {
    details.constructionClass = "Class 1A (Brick/Concrete)";
  } else if (/\b(?:class\s*1b|partially\s*combustible)\b/i.test(text)) {
    details.constructionClass = "Class 1B";
  } else if (/\b(?:class\s*2|timber|wood)\b/i.test(text)) {
    details.constructionClass = "Class 2 (Timber)";
  }

  details.hasSprinkler = Boolean(/\b(?:sprinkler|fire\s*sprinkler)\b/i.test(text));
  details.hasFireHydrant = Boolean(/\b(?:hydrant|fire\s*hydrant)\b/i.test(text));

  // 6. Money Insurance
  const citMatch = text.match(/(?:cash\s*in\s*transit|cit(?:\s*limit)?|transit\s*limit)\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (citMatch) {
    const cit = parseFloat(citMatch[1].replace(/,/g, ""));
    if (Number.isFinite(cit) && cit > 100) details.cashInTransitLimit = cit;
  }

  const cisMatch = text.match(/(?:cash\s*in\s*(?:locked\s*)?safe|safe\s*limit)\s*[:=-]?\s*(?:rm|myr|sgd|usd|inr|gbp|aud|aed|\$)?\s*([\d,]+(?:\.\d{2})?)/i);
  if (cisMatch) {
    const cis = parseFloat(cisMatch[1].replace(/,/g, ""));
    if (Number.isFinite(cis) && cis > 100) details.cashInSafeLimit = cis;
  }

  return details;
}

// ─── Semantic 4-Slot Extraction Engine ──────────────────────────────────────

export function parseRawInboundLead(rawText, region = "MY") {
  const sanitized = sanitizeLeadText(rawText);
  if (!sanitized) {
    return {
      name: "",
      phone: "",
      email: "",
      companyName: "",
      lineOfBusiness: "Auto",
      riskSummary: "",
      estimatedPremium: 0,
      notes: "",
      rawMessage: "",
      confidence: 0,
      vehiclePlate: "",
      vehicleMake: "",
      vehicleModel: "",
      vehicleYear: "",
      ncd: "",
      icNumber: "",
      engineNo: "",
      chassisNo: "",
      slotsFulfilled: { intent: false, risk: false, identity: false, financial: false },
    };
  }

  const lines = sanitized.split("\n").map((l) => l.trim()).filter(Boolean);
  let name = "";
  let phone = "";
  let email = "";
  let companyName = "";
  let businessRegNo = "";
  let lineOfBusiness = "Auto";
  let riskSummary = "";
  let estimatedPremium = 0;
  let sumInsured = 0;
  let ncd = "";
  let vehiclePlate = "";
  let vehicleMake = "";
  let vehicleModel = "";
  let vehicleYear = "";
  let icNumber = "";
  let engineNo = "";
  let chassisNo = "";

  // 0. Preliminary Line of Business & Policy Subtype Classification
  const detectedSubtype = detectPolicySubtype(sanitized, "", region);
  lineOfBusiness = detectLineOfBusiness(sanitized, "", region);
  const isCommercialLead = lineOfBusiness === "Commercial" || isCommercialPolicyType(detectedSubtype);
  if (isCommercialLead && lineOfBusiness === "Auto") {
    lineOfBusiness = "Commercial";
  }

  // 0b. Commercial Entity & Registration Number Extraction (Early parse to guard phone/plate extractors)
  const bizRegMatch = sanitized.match(/\b(?:(?:ssm|uen|crn|ein|abn|acn|cin|gstin|brn)(?:\s*(?:no|number|#))?|trade\s*licen(?:s|c)e|(?:business|company|corporate|firm)\s*(?:registration|reg|license|id|tax|number|no)(?:\s*(?:no|number|#))?|reg\s*(?:\/|&)?\s*ssm\s*(?:no|number)?|(?:company|business)\s*id|registration\s*(?:no|number)?)\s*(?:\([^)]*\))?\s*[:=-]?\s*([A-Za-z0-9 -]{5,25})/i);
  if (bizRegMatch) {
    businessRegNo = bizRegMatch[1].trim();
  }

  const companyMatch = sanitized.match(/(?:^|\n)\s*[•\-*]?\s*(?:company(?:\s*name)?|business(?:\s*name)?|registered\s*name|firm|agency|corp|enterprise)\s*[:=-]?\s*([a-zA-Z0-9 &.'-]{2,60})/i);
  if (companyMatch) {
    companyName = companyMatch[1].trim();
    if (!vehiclePlate) {
      lineOfBusiness = "Commercial";
    }
  }

  if (!companyName) {
    const corpEntityMatch = sanitized.match(/(?:^|\n|[•\-*])\s*(?:[A-Za-z0-9 &.'-]{2,60}\s+(?:Sdn\s*Bhd|Bhd|Pte\s*Ltd|Ltd|LLC|Inc|Corp|Corporation))\b/i);
    if (corpEntityMatch) {
      companyName = corpEntityMatch[0].replace(/^[•\-*\s]+/, "").trim();
      if (!vehiclePlate) {
        lineOfBusiness = "Commercial";
      }
    }
  }

  // 1. Email Header & Explicit Body Name Extraction (avoid capturing Company Name: or Sum Insured: as person name)
  let fromSenderName = "";
  for (const line of lines) {
    const fromMatch = line.match(/^from\s*:\s*(?:["']?([^<>"'\n\r]+)["']?\s*)?(?:<([^>\n\r]+)>)?/i);
    if (fromMatch) {
      let candidateName = (fromMatch[1] || "").trim();
      const candidateEmail = (fromMatch[2] || "").trim();

      // Strip email embedded in candidateName if angle brackets were omitted
      if (candidateName && candidateName.includes("@")) {
        candidateName = candidateName.replace(/\s*[<]?\S+@\S+[>]?/g, "").trim();
      }

      if (candidateName && !/^(?:mailer|daemon|system|notification|noreply|no-reply|alerts|newsletter|support|creator|stratup|techstartups|youtube|google|linkedin|facebook|twitter|instagram|github|gitlab|reddit|discord|slack|medium|substack|spotify|netflix|amazon|paypal|apple|microsoft|zoom|canva|dropbox|notion|figma|pinterest|tiktok|grammarly|atlassian|jira|trello|asana|updates|team|notifications|billing|security|accounts|admin|service|services|community|members|digest|weekly|daily)$/i.test(candidateName)) {
        fromSenderName = candidateName.replace(/\s*(?:date|subject|to|cc|reply-to)\s*$/i, "").trim();
      }
      if (candidateEmail && !email && candidateEmail.includes("@")) {
        email = candidateEmail.toLowerCase();
      }
    }
  }

  const explicitNameMatch = sanitized.match(/(?:^|\n|[.,;]|\b)\s*[•\-*]?\s*(?<!\b(?:sum|total|company|business|corporate|firm|registered|insured\s*company)\s*)(?:name|client|customer|prospect|insured(?:\s*name)?)\s*[:=-]\s*([A-Za-z .'-]{2,50})/i);
  if (explicitNameMatch) {
    const cand = explicitNameMatch[1].trim();
    if (!/^(?:n\/a|nil|none|quote|insurance|motor|vehicle|auto|car|policy|rm|myr|usd|sgd|inr|gbp|eur|aud|cad|aed)$/i.test(cand) && !/(?:sdn\s*bhd|pte\s*ltd|llc|inc|corp|bhd)/i.test(cand)) {
      name = cand;
    }
  }

  if (!name && fromSenderName) {
    name = fromSenderName;
  }

  // 2. Phone extraction (Multi-region: +60, +1, +44, +65, +61, +971, +91, local 01x-xxxxxxx)
  // First, check explicit Phone / Mobile / Tel / Contact / WhatsApp labels
  const explicitPhoneMatch = sanitized.match(/(?:^|\n|[.,;]|\b)\s*[•\-*]?\s*(?:phone|mobile|tel|telephone|contact(?:\s*(?:no|number|#))?|whatsapp)\s*[:=-]\s*([+\d\s().-]{7,25})/i);
  if (explicitPhoneMatch) {
    const candidate = explicitPhoneMatch[1].trim();
    const digitsOnly = candidate.replace(/\D/g, "");
    const isBizMatch = Boolean(businessRegNo && digitsOnly === businessRegNo.replace(/\D/g, ""));
    if (digitsOnly.length >= 7 && digitsOnly.length <= 16 && !isBizMatch) {
      phone = candidate;
    }
  }

  if (!phone) {
    const phoneMatch = sanitized.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,5}/);
    if (phoneMatch) {
      const candidate = phoneMatch[0].trim();
      const digitsOnly = candidate.replace(/\D/g, "");
      const isBizMatch = Boolean(businessRegNo && digitsOnly === businessRegNo.replace(/\D/g, ""));
      const isMalaysianSsm = /^(?:19|20)\d{10}$/.test(digitsOnly);
      if (digitsOnly.length >= 7 && digitsOnly.length <= 15 && !isBizMatch && !isMalaysianSsm) {
        phone = candidate;
      }
    }
  }

  // 3. Email extraction (Fallback if not in From: header)
  if (!email) {
    const emailMatch = sanitized.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (emailMatch) {
      email = emailMatch[0].toLowerCase().trim();
    }
  }

  // 4. Multi-Region ID / National ID / Passport Extraction (MY, SG, UAE, US, UK, IN, PH)
  const icExplicitMatch = sanitized.match(/\b(?:ic|nric|mykad|mykid|national\s*id|\bid\b|passport|ssn|license|licence|identification|aadhaar|pan|tin|umid|fin|emirates\s*id|nino)(?:\s*(?:\/|&|no|number)\s*(?:nric|ic|mykad|id|passport|ssn|tin))?\s*[:=-]\s*([A-Za-z0-9 -]{6,18})/i);
  if (icExplicitMatch) {
    const candidateIc = icExplicitMatch[1].trim();
    const digitsOnly = candidateIc.replace(/\D/g, "");
    const isBizMatch = Boolean(businessRegNo && digitsOnly === businessRegNo.replace(/\D/g, ""));
    if (!isBizMatch) {
      icNumber = candidateIc;
    }
  } else if (!isCommercialLead) {
    // Fallback ID Patterns: MY MyKad, US SSN (9 digits), 17-digit VIN, IN Aadhaar (12 digits), SG FIN (S1234567A), UAE ID (784-1234-1234567-1), UK NINO
    const nationalIdMatch = sanitized.match(/\b(?:\d{6}[-\s]?\d{2}[-\s]?\d{4}|\d{3}[-\s]?\d{2}[-\s]?\d{4}|[A-Z0-9]{17}|\d{4}\s\d{4}\s\d{4}|[STFGM]\d{7}[A-Z]|784-\d{4}-\d{7}-\d|[A-Z]{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-Z])\b/i);
    if (nationalIdMatch) {
      const candidateId = nationalIdMatch[0].trim();
      const digitsOnly = candidateId.replace(/\D/g, "");
      const isBizMatch = Boolean(businessRegNo && digitsOnly === businessRegNo.replace(/\D/g, ""));
      const isSsm = /^(?:19|20)\d{10}$/.test(digitsOnly);
      if (!isBizMatch && !isSsm) {
        icNumber = candidateId;
      }
    }
  }

  let licenseNumber = "";
  const licMatch = sanitized.match(/\b(?:driving\s*licen[sc]e|driver\s*licen[sc]e|licen[sc]e\s*(?:no|number|num)?|dl\s*no)\s*[:=-]?\s*([a-zA-Z0-9 -]{5,20})/i);
  if (licMatch) {
    licenseNumber = licMatch[1].trim();
  }

  // 5. Line of Business & Policy Subtype Classification (Preserve early commercial classification)
  if (!lineOfBusiness || lineOfBusiness === "Auto") {
    lineOfBusiness = detectLineOfBusiness(sanitized, "", region);
    if (isCommercialLead || isCommercialPolicyType(detectedSubtype)) {
      lineOfBusiness = "Commercial";
    }
  }

  // 6. NCD / NCB Tokenizer (Multi-Region: %, bonus years, AU Rating tier)
  const ncbYearsMatch = sanitized.match(/(?:ncd|ncb|no\s*claims?\s*(?:discount|bonus|record|entitlement)?)\s*(?:entitlement)?\s*[:=-]?\s*(\d{1,2})\s*(?:years?|yrs?)\b/i) ||
                        sanitized.match(/\b(\d{1,2})\s*(?:years?|yrs?)\s*(?:ncb|ncd|no\s*claims?|claims?\s*free)\b/i);
  if (ncbYearsMatch) {
    ncd = `${ncbYearsMatch[1]} Years NCB`;
  } else {
    const ratingMatch = sanitized.match(/\b(?:ncb\s*rating|rating)\s*[:=-]?\s*([1-6])\b/i);
    if (ratingMatch) {
      ncd = `Rating ${ratingMatch[1]}`;
    } else {
      const ncdMatch = sanitized.match(/(?:ncd|ncb|no\s*claims?\s*(?:discount|bonus|record|entitlement)?)\s*(?:entitlement)?\s*[:=-]?\s*(\d{1,2}(?:\.\d{1,2})?%?)/i);
      if (ncdMatch) {
        ncd = ncdMatch[1].trim();
        if (!ncd.endsWith("%") && Number(ncd) <= 100) ncd += "%";
      }
    }
  }

  // 7. Vehicle Plate Number Tokenizer (Global: US VIN/Plate, UK VRN, AUS Rego, SG IU, IN RC, MY Plate, UAE Plate)
  const isCurrencyToken = (str = "") => {
    const clean = str.replace(/\s+/g, "").toUpperCase();
    if (!clean) return false;
    if (/^(?:RM|USD|SGD|EUR|GBP|AUD|CAD|NZD|HKD|JPY|INR|AED|SAR|PHP|IDR|THB|VND|MYR)\d+/i.test(clean)) return true;
    if (/^(?:RM|USD|SGD|EUR|GBP|AUD|CAD|NZD|HKD|JPY|INR|AED|SAR|PHP|IDR|THB|VND|MYR)$/i.test(clean)) return true;
    return false;
  };

  const plateExplicitMatch = sanitized.match(/(?:^|\n|\(|[.,;]|\b)\s*[•\-*]?\s*(?<!\b(?:business|company|corporate|firm|trade|ssm|tax|entity|premise|factory|site)\s*)(?:(?:car|vehicle|motor|auto)\s*(?:registration|traffic\s*file|rego|reg|license\s*plate|plate|vrn|vahan|rc|iu)|(?:license\s*plate|vrn|vahan|rc|iu|rego))(?:\s*(?:no|number|#))?(?:\s*\([^)]*\))?\s*(?:[:=-]|#|\bno\.?\s+|\bnumber\s+)\s*([A-Za-z0-9 -]{3,16})/i);
  if (plateExplicitMatch) {
    const candPlate = plateExplicitMatch[1].toUpperCase().replace(/\s+/g, " ").trim();
    const isBizMatch = Boolean(businessRegNo && candPlate.replace(/\D/g, "") === businessRegNo.replace(/\D/g, ""));
    if (!/^(?:PLATE|CAR|VEHICLE|NUMBER|NIL|NONE|UNKNOWN)$/i.test(candPlate) && !isCurrencyToken(candPlate) && !isBizMatch) {
      vehiclePlate = candPlate;
    }
  }

  if (!vehiclePlate && !isCommercialLead) {
    const parenthesizedPlate = sanitized.match(/\((?:plate\s*:\s*)?([A-Za-z0-9\s-]{4,10})\)/i);
    if (parenthesizedPlate) {
      const pCandidate = parenthesizedPlate[1].toUpperCase().trim();
      const isBizMatch = Boolean(businessRegNo && pCandidate.replace(/\D/g, "") === businessRegNo.replace(/\D/g, ""));
      if (!/^(?:PLATE|CAR|VEHICLE|NUMBER|NIL|NONE|UNKNOWN)$/i.test(pCandidate) && !isCurrencyToken(pCandidate) && !isBizMatch) {
        vehiclePlate = pCandidate;
      }
    }
  }

  // Only run generic unlabelled plate fallback for Personal / Auto lines (never for Commercial / Engineering / Marine / Health)
  const isCommercialSubtype = isCommercialLead || isCommercialPolicyType(detectedSubtype);

  if (!vehiclePlate && !isCommercialSubtype && lineOfBusiness !== "Health" && lineOfBusiness !== "Marine") {
    // Malaysian/Singaporean/Asian plate format fallback
    const autoPlateMatch = sanitized.match(/\b([A-Z]{1,3}\s*\d{1,4}\s*[A-Z]?|[A-Z0-9]{3,4}\s*[A-Z0-9]{3,4})\b/);
    if (autoPlateMatch) {
      const cand = autoPlateMatch[1].trim();
      const cleanCand = cand.replace(/\s+/g, "").toUpperCase();
      // Verify candidate is not a currency amount (e.g. RM 18 from RM 18,500,000) or date or month
      const matchIndex = autoPlateMatch.index || 0;
      const followingChars = sanitized.slice(matchIndex + autoPlateMatch[0].length, matchIndex + autoPlateMatch[0].length + 6);
      const isFollowedByCommaNum = /^[,.]\d+/.test(followingChars);

      if (
        !isCurrencyToken(cleanCand) &&
        !isFollowedByCommaNum &&
        !["RM", "USD", "EUR", "GBP", "SGD", "MYR", "AUD", "NCD", "NCB", "IC", "ID", "VIN", "ENG", "AUG", "SEP", "OCT", "NOV", "DEC", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "FROM", "DATE", "USER", "FREEPIK", "PROSPECT", "CLIENT", "MODEL", "PHONE", "NAME", "CITY", "CIVIC", "HTTP", "HTTPS", "WWW", "COM", "NET", "ORG", "INFO", "SERIES", "CHIP", "DATA"].includes(cleanCand)
      ) {
        vehiclePlate = cand;
      }
    }
  }

  // 8. Vehicle Make, Model, Year
  const COMMON_MAKES = [
    "Honda", "Toyota", "Perodua", "Proton", "Mazda", "Nissan", "Mercedes", "Mercedes-Benz",
    "BMW", "Audi", "Volkswagen", "Ford", "Hyundai", "Kia", "Subaru", "Volvo", "Porsche",
    "Tesla", "BYD", "Chery", "Great Wall", "Lexus", "Mitsubishi", "Suzuki", "Isuzu",
    "Peugeot", "Land Rover", "Jaguar", "Mini", "Chevrolet", "Renault"
  ];

  for (const make of COMMON_MAKES) {
    const reg = new RegExp(`\\b${make}\\b`, "i");
    if (reg.test(sanitized)) {
      vehicleMake = make;
      break;
    }
  }

  // Check explicit Vehicle / Car lines (e.g., "• Vehicle: 2023 Honda City 1.5 V")
  const explicitVehicleMatch = sanitized.match(/(?:^|\n|[.,;]|\b)\s*[•\-*]?\s*(?:vehicle|car|auto|model)\s*[:=-]\s*([A-Za-z0-9\s.-]{3,60})/i);
  if (explicitVehicleMatch) {
    const rawVeh = explicitVehicleMatch[1].trim();
    if (!/^(?:n\/a|nil|none|quote|insurance|motor|policy)$/i.test(rawVeh)) {
      vehicleModel = rawVeh;
    }
  }

  if (!vehicleModel) {
    const vehicleMatch = sanitized.match(/(?:(?:20\d{2}|19\d{2})\s+)?([A-Za-z0-9-]+\s+[A-Za-z0-9-]+(?:\s+[A-Za-z0-9-]+)?)\s+(?:civic|city|accord|crv|hrv|vios|yaris|camry|corolla|cross|myvi|bezza|ativa|alza|aruz|saga|persona|x50|x70|x90|cx-5|cx-30|cx-3|cx-8|cx-9|3\s+series|5\s+series|c-class|e-class|glc|a-class|golf|passat|tiguan|ranger|hilux|d-max|tucson|sportage|model\s*3|model\s*y|seal|atto\s*3|dolphin|omoda)/i);
    if (vehicleMatch) {
      const fullMatched = vehicleMatch[0].trim();
      if (vehicleMake && vehicleMatch[1]) {
        vehicleModel = vehicleMatch[1].trim();
      } else {
        vehicleModel = fullMatched;
      }
    }
  }

  // Extract vehicle year: prefer year inside vehicleModel, then adjacent to vehicleMake, avoiding email Date headers
  const vehYearMatch = vehicleModel.match(/\b(20[0-2][0-9]|19[89][0-9])\b/);
  if (vehYearMatch) {
    vehicleYear = vehYearMatch[1];
  } else {
    const makeYearMatch = sanitized.match(/\b(20[0-2][0-9]|19[89][0-9])\s*(?:honda|toyota|perodua|proton|mazda|nissan|mercedes|bmw|audi|volkswagen|ford|hyundai|kia|subaru|volvo|porsche|tesla|byd|chery|lexus|mitsubishi|suzuki|isuzu)\b/i);
    if (makeYearMatch) {
      vehicleYear = makeYearMatch[1];
    } else {
      const nonDateText = sanitized.replace(/^date\s*:[^\n\r]+/gim, "");
      const yearMatch = nonDateText.match(/\b(20[0-2][0-9]|19[89][0-9])\b/);
      if (yearMatch) vehicleYear = yearMatch[1];
    }
  }

  // Clean vehicleModel: strip make and year prefix if redundant
  if (vehicleModel) {
    const mMatch = vehicleModel.match(/(?:(?:20\d{2}|19\d{2})\s+)?(?:Honda|Toyota|Perodua|Proton|Mazda|Nissan|Mercedes(?:-Benz)?|BMW|Audi|Volkswagen|Ford|Hyundai|Kia|Subaru|Volvo|Porsche|Tesla|BYD|Chery|Great Wall|Lexus|Mitsubishi|Suzuki|Isuzu|Peugeot|Land Rover|Jaguar|Mini|Chevrolet|Renault)\s+(.*)/i);
    if (mMatch && mMatch[1]) {
      vehicleModel = mMatch[1].trim();
    }
  }

  const engMatch = sanitized.match(/(?:engine|eng)\s*(?:no|number|#)\s*[:=-]?\s*([a-zA-Z0-9-]{5,25})/i);
  if (engMatch) {
    const candEng = engMatch[1].toUpperCase().trim();
    if (!/^(?:CAPACITY|DISPLACEMENT|SIZE|TYPE|POWER|CC)$/i.test(candEng)) {
      engineNo = candEng;
    }
  }

  const chasMatch = sanitized.match(/(?:chassis|vin)(?:\s*no|\s*number)?\s*[:=-]?\s*([a-zA-Z0-9-]{5,20})/i);
  if (chasMatch) chassisNo = chasMatch[1].toUpperCase().trim();

  // 9. Estimated Premium / Budget & Sum Insured (Global Multi-Region Currencies: RM, MYR, USD, SGD, AED, GBP, INR, Rs, PHP, Euro, AUD)
  const sumInsuredExplicitMatch = sanitized.match(/(?:(?:total\s+)?(?:sum\s*insured|agreed\s*value|stated\s*value|stated\s*amount|market\s*value|coverage\s*amount)(?:\s*\([^)]*\))?\s*[:=-]?\s*(?:rm|myr|usd|sgd|inr|rs|₹|rupee|s\$|\$|gbp|£|aud|a\$|aed|dirham|eur|€|php|₱)?\s*([\d,]+(?:\.\d{2})?))/i);
  if (sumInsuredExplicitMatch) {
    const rawNum = sumInsuredExplicitMatch[1].replace(/,/g, "");
    const parsedVal = parseFloat(rawNum);
    if (Number.isFinite(parsedVal) && parsedVal > 50) {
      sumInsured = parsedVal;
    }
  }

  const budgetMatch = sanitized.match(/(?:(?:target|estimated|expected)?\s*(?:budget|premium|cost)\s*(?:is|around|approx|:)?\s*(?:rm|usd|inr|sgd|myr|aed|gbp|php|dirham|rs|rupee|s\$|\$|£|€|₹|₱)?\s*([\d,]+(?:\.\d{2})?)|(?:rm|usd|inr|sgd|myr|aed|gbp|php|dirham|rs|rupee|s\$|\$|£|€|₹|₱)\s*([\d,]+(?:\.\d{2})?)\s*(?:premium|budget))/i);
  if (budgetMatch) {
    const rawNum = (budgetMatch[1] || budgetMatch[2] || "").replace(/,/g, "");
    const parsed = parseFloat(rawNum);
    if (Number.isFinite(parsed) && parsed > 50 && parsed < 10000000) {
      estimatedPremium = parsed;
    }
  }

  // 10. Prospect Name Tokenizer (Cleaned of Date/Header artifacts)
  if (!name) {
    const nameExplicitMatch = sanitized.match(/(?:(?:customer|prospect|client|contact|lead)?\s*name\s*[:=-]\s*([a-zA-Z .'-]{2,40})|i(?:'m| am)\s+([a-zA-Z .'-]{2,30})|this is\s+([a-zA-Z .'-]{2,30}))/i);
    if (nameExplicitMatch) {
      name = (nameExplicitMatch[1] || nameExplicitMatch[2] || nameExplicitMatch[3] || "").trim();
    }
  }

  if (name) {
    name = name
      .replace(/[\n\r]+/g, " ")
      .replace(/\b(?:date|subject|to|cc|sent|from|fwd|re)\s*[:=-]?.*$/i, "")
      .trim();
  }

  if (!name && lines.length > 0) {
    for (const l of lines.slice(0, 5)) {
      if (/^(?:hi|hello|dear|hey)\s+([a-zA-Z\s.'-]{2,30})[;,]/i.test(l)) {
        const salutMatch = l.match(/^(?:hi|hello|dear|hey)\s+([a-zA-Z\s.'-]{2,30})[;,]/i);
        if (salutMatch) {
          name = salutMatch[1].trim();
          break;
        }
      }
    }
  }

  if (!name || name.includes("@")) {
    if (email) {
      const emailPrefix = email.split("@")[0].replace(/[._-]/g, " ");
      name = emailPrefix.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    } else if (phone) {
      name = `Lead ${phone.slice(-4)}`;
    } else {
      name = "Inbound Prospect";
    }
  }

  if (!companyName) {
    const companyMatch = sanitized.match(/(?:^|\n)\s*[•\-*]?\s*(?:company(?:\s*name)?|business(?:\s*name)?|registered\s*name|firm|agency|corp|enterprise)\s*[:=-]?\s*([a-zA-Z0-9 &.'-]{2,60})/i);
    if (companyMatch) {
      companyName = companyMatch[1].trim();
      if (lineOfBusiness === "Auto" && !vehiclePlate) {
        lineOfBusiness = "Commercial";
      }
    }
  }

  // Fallback: If company name not yet captured, inspect contractor, principal, or corporate entity matches
  if (!companyName) {
    const corpEntityMatch = sanitized.match(/(?:^|\n|[•\-*])\s*(?:[A-Za-z0-9 &.'-]{2,60}\s+(?:Sdn\s*Bhd|Bhd|Pte\s*Ltd|Ltd|LLC|Inc|Corp|Corporation))\b/i);
    if (corpEntityMatch) {
      companyName = corpEntityMatch[0].replace(/^[•\-*\s]+/, "").trim();
      if (lineOfBusiness === "Auto" && !vehiclePlate) {
        lineOfBusiness = "Commercial";
      }
    }
  }

  // Commercial Registration No (SSM, UEN, CRN, EIN, ABN/ACN, CIN/GSTIN, Trade License) fallback if not matched early
  if (!businessRegNo) {
    const fallbackBizRegMatch = sanitized.match(/\b(?:(?:ssm|uen|crn|ein|abn|acn|cin|gstin|brn)(?:\s*(?:no|number|#))?|trade\s*licen(?:s|c)e|(?:business|company|corporate|firm)\s*(?:registration|reg|license|id|tax|number|no)(?:\s*(?:no|number|#))?|reg\s*(?:\/|&)?\s*ssm\s*(?:no|number)?|(?:company|business)\s*id|registration\s*(?:no|number)?)\s*(?:\([^)]*\))?\s*[:=-]?\s*([A-Za-z0-9 -]{5,25})/i);
    if (fallbackBizRegMatch) {
      businessRegNo = fallbackBizRegMatch[1].trim();
    }
  }

  // If name has company entity identifiers (Sdn Bhd, Pte Ltd, LLC, Inc, Corp, Enterprise, Logistics), assign to companyName
  if (name && /(?:sdn\s*bhd|bhd|pte\s*ltd|ltd|llc|inc|corp|corporation|enterprise|logistics|technologies|holdings|services|solutions)/i.test(name)) {
    if (!companyName) {
      companyName = name;
    }
    const picMatch = sanitized.match(/(?:^|\n|[.,;]|\b)\s*[•\-*]?\s*(?:pic|contact\s*person|contact\s*name|person\s*in\s*charge|authorized\s*officer|attention|attn)\s*[:=-]?\s*([a-zA-Z .'-]{2,40})/i);
    if (picMatch) {
      name = picMatch[1].trim();
    }
  }

  // Nature of Business / Industry (Commercial)
  let natureOfBusiness = "";
  const natureMatch = sanitized.match(/\b(?:nature\s*of\s*business|industry|business\s*activity|line\s*of\s*trade)\s*[:=-]?\s*([^\n\r]{3,80})/i);
  if (natureMatch) {
    natureOfBusiness = natureMatch[1].trim();
  }

  // Employee count / Headcount (Corporate Health / GPA / Commercial)
  let employeeCount = 0;
  const empMatch = sanitized.match(/\b(?:number\s*of\s*employees|employee\s*count|total\s*(?:insured\s*)?employees|headcount|staff\s*count)\s*[:=-]?\s*(\d+)/i);
  if (empMatch) {
    employeeCount = parseInt(empMatch[1], 10) || 0;
  }

  // Policy Inception / Effective Date
  let effectiveDate = "";
  const effMatch = sanitized.match(/\b(?:effective\s*date|inception\s*date|start\s*date|commencement\s*date|renewal\s*date|policy\s*start)\s*[:=-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/i);
  if (effMatch) {
    const rawDate = effMatch[1].replace(/\//g, "-");
    const d = new Date(rawDate);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      effectiveDate = `${y}-${m}-${day}`;
    }
  }

  // 11. Address & Postal Code Tokenizer (Global Multi-Region)
  let address = "";
  let postalCode = "";
  let city = "";
  let state = "";
  let contactPerson = "";
  let designation = "";
  let occupation = "";

  const addressExplicitMatch = sanitized.match(/(?:(?:insured|residential|business|premise|registered|garaging|property|factory|plant|site|work|office|project)?\s*(?:address|location|premise|residing at|street))\s*[:=-]?\s*([^\n\r]{5,120})/i);
  if (addressExplicitMatch) {
    address = addressExplicitMatch[1].trim();
  }

  const explicitPostcodeMatch = sanitized.match(/\b(?:postcode|postal(?:\s*code)?|zip(?:\s*code)?|pin(?:\s*code)?)\s*[:=-]?\s*([A-Za-z0-9 -]{4,10})\b/i);
  if (explicitPostcodeMatch) {
    postalCode = explicitPostcodeMatch[1].trim();
  } else {
    // UK Postcode pattern across text
    const ukPostcode = sanitized.match(/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i);
    if (ukPostcode) {
      postalCode = ukPostcode[1].trim();
    } else if (address) {
      // If address is available, extract 4 to 6 digit postal code from address line (AU: 4 digits, MY/US: 5 digits, SG/IN: 6 digits)
      const addrPostcode = address.match(/\b(\d{4,6}(?:-\d{4})?)\b/);
      if (addrPostcode) {
        postalCode = addrPostcode[1].trim();
      }
    } else {
      // General 5-digit zip/postcode fallback
      const genPostcode = sanitized.match(/\b(\d{5}(?:-\d{4})?)\b/);
      if (genPostcode) {
        postalCode = genPostcode[1].trim();
      }
    }
  }

  const picMatch = sanitized.match(/(?:^|\n)\s*[•\-*]?\s*(?:pic|contact\s*person|person\s*in\s*charge|authorized\s*officer|attention|attn)\s*[:=-]?\s*([a-zA-Z .'-]{2,40})/i);
  if (picMatch) {
    contactPerson = picMatch[1].trim();
  } else if (!contactPerson && fromSenderName && fromSenderName.toLowerCase() !== companyName.toLowerCase()) {
    contactPerson = fromSenderName;
  }

  const desigMatch = sanitized.match(/(?:^|\n)\s*[•\-*]?\s*(?:designation|position|job\s*title|role)\s*[:=-]?\s*([a-zA-Z .'-]{2,40})/i);
  if (desigMatch) {
    designation = desigMatch[1].trim();
  }

  const occMatch = sanitized.match(/(?:^|\n)\s*[•\-*]?\s*(?:occupation|profession|job)\s*[:=-]?\s*([a-zA-Z .'-]{2,40})/i);
  if (occMatch) {
    occupation = occMatch[1].trim();
  }

  let windscreen = "";
  const wsMatch = sanitized.match(/(?:(?:windscreen|windshield|cermin)(?:\s+cover|\s+protection|\s+damage)?(?:\s+for|\s+of|\s*[:=])?\s*(?:rm|myr|sgd|usd|inr|gbp|\$)?\s*([\d,]+(?:\.\d{2})?)|(?:rm|myr|sgd|usd|inr|gbp|\$)\s*([\d,]+(?:\.\d{2})?)\s*(?:windscreen|windshield|cermin))/i);
  if (wsMatch) {
    const rawWs = (wsMatch[1] || wsMatch[2] || "").replace(/,/g, "");
    const parsedWs = parseFloat(rawWs);
    if (Number.isFinite(parsedWs) && parsedWs > 0) {
      windscreen = String(parsedWs);
    }
  }

  let specialPerils = false;
  if (/(?:special\s+perils?|flood(?:\s+cover)?|banjir|storm(?:\s+cover)?|landslide|natural\s+disaster|calamities)/i.test(sanitized)) {
    specialPerils = true;
  }

  let llop = false;
  if (/(?:llop|legal\s+liability\s+to\s+passengers?|passenger\s+liability)/i.test(sanitized)) {
    llop = true;
  }

  let coverageType = "";
  if (/(?:comprehensive|full\s+cover(?:age)?|all\s+risks?)/i.test(sanitized)) {
    coverageType = "Comprehensive";
  } else if (/(?:third\s+party\s+fire(?:\s+and|\s*&)?\s+theft|tpft)/i.test(sanitized)) {
    coverageType = "Third Party Fire & Theft";
  } else if (/(?:third\s+party\s+only|tpo|third\s+party|liability\s+only)/i.test(sanitized)) {
    coverageType = "Third Party Only";
  }

  // Extract Deep Commercial Underwriting Attributes
  const commercialFields = extractCommercialFields(sanitized, detectedSubtype, region);
  const commercialFamily = getCommercialFamily(detectedSubtype);

  if (!companyName && commercialFields) {
    companyName = commercialFields.mainContractorName || commercialFields.principalName || "";
    if (companyName && lineOfBusiness === "Auto" && !vehiclePlate) {
      lineOfBusiness = "Commercial";
    }
  }

  // If sumInsured wasn't explicitly extracted from motor/general pattern, fallback to commercial items
  if (!sumInsured) {
    if (commercialFields.contractWorksValue) sumInsured = commercialFields.contractWorksValue;
    else if (commercialFields.buildingValue) sumInsured = commercialFields.buildingValue + (commercialFields.contentsValue || 0) + (commercialFields.stockValue || 0);
    else if (commercialFields.limitPerConveyance) sumInsured = commercialFields.limitPerConveyance;
  }

  const computedHeadcount = employeeCount || (commercialFields.clericalHeadcount || 0) + (commercialFields.manualHeadcount || 0);

  // Format Risk Summary according to region & line of business
  const regConfig = getRegionalUnderwritingConfig(region);
  const currSym = regConfig.currencySymbol || "RM";
  const ncdLabel = regConfig.region === "UK" || regConfig.region === "AU" || regConfig.region === "IN" ? "NCB" : "NCD";

  const riskParts = [];
  if (lineOfBusiness === "Commercial" || commercialFamily) {
    if (commercialFields.contractTitle) {
      riskParts.push(`Project: ${commercialFields.contractTitle}`);
    } else if (detectedSubtype) {
      riskParts.push(detectedSubtype);
    }
    if (sumInsured) {
      riskParts.push(`Sum Insured: ${currSym} ${Number(sumInsured).toLocaleString()}`);
    }
    if (commercialFields.siteAddress) {
      riskParts.push(`Site: ${commercialFields.siteAddress}`);
    }
    if (companyName) {
      riskParts.push(`Insured: ${companyName}`);
    }
  } else {
    if (vehicleYear || vehicleMake || vehicleModel) {
      riskParts.push([vehicleYear, vehicleMake, vehicleModel].filter(Boolean).join(" "));
    }
    if (vehiclePlate) riskParts.push(`Plate: ${vehiclePlate}`);
    if (ncd) riskParts.push(`${ncdLabel}: ${ncd}`);
    if (sumInsured) riskParts.push(`Sum Insured: ${currSym} ${Number(sumInsured).toLocaleString()}`);
    if (companyName) riskParts.push(`Company: ${companyName}`);
  }

  if (riskParts.length === 0) {
    riskSummary = sanitized.slice(0, 100).replace(/\n/g, " ");
  } else {
    riskSummary = riskParts.join(" | ");
  }

  // ── Compute 4-Slot Fulfillment Matrix ─────────────────────────────────────
  const hasIntent = /\b(?:quote|quotation|proposal|insurance|takaful|coverage|policy|insure|renew|roadtax)\b/i.test(sanitized);
  const hasRisk = Boolean(vehiclePlate || vehicleMake || vehicleModel || companyName || lineOfBusiness !== "Auto");
  const hasIdentity = Boolean(phone || icNumber || (email && name !== "Inbound Prospect"));
  const hasFinancial = Boolean(ncd || estimatedPremium > 0 || sumInsured > 0);

  let confidenceScore = 0;
  if (hasIntent) confidenceScore += 35;
  if (hasRisk) confidenceScore += 30;
  if (hasIdentity) confidenceScore += 25;
  if (hasFinancial) confidenceScore += 10;

  return {
    name: truncate(name, 80),
    phone: truncate(phone, 30),
    email: truncate(email, 100),
    companyName: truncate(companyName, 120),
    lineOfBusiness,
    policySubtype: detectedSubtype,
    policyType: detectedSubtype,
    commercialFamily,
    riskSummary: truncate(riskSummary, 300),
    estimatedPremium,
    sumInsured: sumInsured || 0,
    annualRevenue: commercialFields.annualRevenue || 0,
    annualTurnover: commercialFields.annualTurnover || 0,
    contractTitle: truncate(commercialFields.contractTitle || "", 120),
    principalName: truncate(commercialFields.principalName || "", 80),
    mainContractorName: truncate(commercialFields.mainContractorName || "", 80),
    siteAddress: truncate(commercialFields.siteAddress || "", 150),
    contractWorksValue: commercialFields.contractWorksValue || 0,
    plantMachineryValue: commercialFields.plantMachineryValue || 0,
    removalOfDebrisLimit: commercialFields.removalOfDebrisLimit || 0,
    thirdPartyLiabilityLimit: commercialFields.thirdPartyLiabilityLimit || 0,
    maintenancePeriodMonths: commercialFields.maintenancePeriodMonths || 12,
    testingPeriodWeeks: commercialFields.testingPeriodWeeks || 4,
    voyageFromPort: truncate(commercialFields.voyageFromPort || "", 60),
    voyageToDestination: truncate(commercialFields.voyageToDestination || "", 60),
    cargoDescription: truncate(commercialFields.cargoDescription || "", 100),
    limitPerConveyance: commercialFields.limitPerConveyance || 0,
    clausesCode: commercialFields.clausesCode || "ICC_A",
    annualWageroll: commercialFields.annualWageroll || 0,
    clericalHeadcount: commercialFields.clericalHeadcount || 0,
    manualHeadcount: commercialFields.manualHeadcount || 0,
    discipline: truncate(commercialFields.discipline || "", 80),
    annualFeeTurnover: commercialFields.annualFeeTurnover || 0,
    retroactiveDate: truncate(commercialFields.retroactiveDate || "", 20),
    boardCount: commercialFields.boardCount || 0,
    buildingValue: commercialFields.buildingValue || 0,
    contentsValue: commercialFields.contentsValue || 0,
    stockValue: commercialFields.stockValue || 0,
    constructionClass: truncate(commercialFields.constructionClass || "", 50),
    hasSprinkler: commercialFields.hasSprinkler || false,
    hasFireHydrant: commercialFields.hasFireHydrant || false,
    cashInTransitLimit: commercialFields.cashInTransitLimit || 0,
    cashInSafeLimit: commercialFields.cashInSafeLimit || 0,
    commercialDetails: commercialFields,
    notes: sanitized.slice(0, 2000),
    rawMessage: sanitized.slice(0, 2500),
    confidence: Math.min(100, confidenceScore),
    vehiclePlate: truncate(vehiclePlate, 20),
    vehicleMake: truncate(vehicleMake, 40),
    vehicleModel: truncate(vehicleModel, 50),
    vehicleYear: truncate(vehicleYear, 10),
    ncd: truncate(ncd, 20),
    icNumber: truncate(icNumber, 30),
    idNumber: truncate(icNumber, 30),
    licenseNumber: truncate(licenseNumber, 30),
    licenseNum: truncate(licenseNumber, 30),
    drivingLicenseNo: truncate(licenseNumber, 30),
    engineNo: truncate(engineNo, 30),
    chassisNo: truncate(chassisNo, 30),
    address: truncate(address, 150),
    postalCode: truncate(postalCode, 20),
    city: truncate(city, 60),
    state: truncate(state, 60),
    contactPerson: truncate(contactPerson, 80),
    designation: truncate(designation, 60),
    occupation: truncate(occupation, 60),
    businessRegNo: truncate(businessRegNo, 40),
    registrationNumber: truncate(businessRegNo, 40),
    natureOfBusiness: truncate(natureOfBusiness, 80),
    effectiveDate: truncate(effectiveDate, 20),
    employeeCount: computedHeadcount,
    headcount: computedHeadcount,
    windscreen: truncate(windscreen, 20),
    specialPerils,
    llop,
    coverageType: truncate(coverageType || detectedSubtype, 50),
    slotsFulfilled: {
      intent: hasIntent,
      risk: hasRisk,
      identity: hasIdentity,
      financial: hasFinancial,
    },
  };
}

export function matchLeadToExistingClient(lead, clients = []) {
  if (!lead || !Array.isArray(clients) || clients.length === 0) return null;

  const leadPhoneDigits = lead.phone ? String(lead.phone).replace(/\D/g, "") : "";
  const leadEmail = lead.email ? String(lead.email).trim().toLowerCase() : "";
  const leadName = lead.name ? String(lead.name).trim().toLowerCase() : "";
  const leadCompany = String(lead.companyName || lead.company_name || lead.businessName || "").trim().toLowerCase();
  const leadContact = String(lead.contactPerson || lead.contact_person || "").trim().toLowerCase();
  const leadIc = (lead.icNumber || lead.idNumber || lead.taxId || "").replace(/[\s\-_]/g, "").toLowerCase();
  const leadReg = (lead.businessRegNo || lead.registrationNumber || "").replace(/[\s\-_]/g, "").toLowerCase();

  for (const client of clients) {
    if (!client) continue;

    const clientName = String(client.name || client.fullName || client.displayName || "").trim().toLowerCase();
    const clientCompany = String(client.companyName || client.businessName || client.registeredName || "").trim().toLowerCase();
    const clientContact = String(client.contactPerson || client.contact_person || "").trim().toLowerCase();
    const clientEmail = String(client.email || client.alternateEmail || "").trim().toLowerCase();
    const clientPhoneDigits = String(client.phone || client.whatsapp || client.alternatePhone || "").replace(/\D/g, "");
    const clientIc = String(client.idNumber || client.icNumber || client.nric || client.taxId || "").replace(/[\s\-_]/g, "").toLowerCase();
    const clientReg = String(client.registrationNumber || client.businessRegNo || client.ssmNo || client.uen || "").replace(/[\s\-_]/g, "").toLowerCase();

    // 1. Authoritative Unique Key Match: National ID / Tax ID
    if (leadIc && leadIc.length >= 6 && clientIc && leadIc === clientIc) {
      return client;
    }

    // 2. Authoritative Corporate Key Match: Company Registration Number (SSM / UEN / EIN)
    if (leadReg && leadReg.length >= 4 && clientReg && leadReg === clientReg) {
      return client;
    }

    // Guard: Distinct corporate entity check - do NOT match across different companies
    if (leadCompany && clientCompany && leadCompany !== clientCompany) {
      continue;
    }

    // Corporate Name Direct Match (lead company matches client company or client name)
    if (leadCompany && (clientCompany === leadCompany || clientName === leadCompany || clientName.includes(leadCompany) || leadCompany.includes(clientName))) {
      return client;
    }

    const matchesLeadCompany = leadCompany && (clientName.includes(leadCompany) || clientCompany.includes(leadCompany));
    const namesConflict = !matchesLeadCompany && leadName && clientName && leadName !== clientName && !clientName.includes(leadName) && !leadName.includes(clientName);
    if (namesConflict) {
      continue;
    }

    // 3. Email Match
    if (leadEmail && clientEmail && leadEmail === clientEmail) {
      return client;
    }

    // 4. Phone Match (7+ digits)
    if (leadPhoneDigits && leadPhoneDigits.length >= 7 && clientPhoneDigits) {
      if (clientPhoneDigits.endsWith(leadPhoneDigits) || leadPhoneDigits.endsWith(clientPhoneDigits)) {
        return client;
      }
    }

    // 5. Full Name Match
    if (leadName && leadName.length > 4 && clientName && clientName === leadName) {
      return client;
    }
  }

  return null;
}

// ─── God-Level Universal Intent & Conversational Geometry Classifier ────────

// Explicit Subject Intent Patterns (Global Multi-Region)
const SUBJECT_INSURANCE_PATTERNS = [
  /\b(?:quote|quotation|proposal|insurance|takaful|coverage|policy|insure|renew|renewal|roadtax|premium|coe|mulkiya)\b/i,
  /\b(?:motor|car|vehicle|auto|roadtax|fire|property|liability|medical|health|travel|marine|commercial|engineering|contractor|construction|directors|officers|indemnity|workmen|workers|wica|cargo|credit|crime|bond)\s+(?:quote|quotation|insurance|coverage|policy|renew|renewal|pricing|rate|schedule|slip)\b/i,
  /\b(?:fwd|fw|forwarded)\s*:\s*.*(?:quote|quotation|insurance|motor|car|policy|renew|proposal|contractor|cargo|indemnity|liability)/i,
];

// Direct Inbound Inquiry Phrases (Global Multi-Region)
const BODY_INSURANCE_INQUIRY_PATTERNS = [
  /\b(?:need|request|want|looking\s+for|get|ask\s+for|please\s+quote|provide\s+quote)\s+(?:a\s+)?(?:insurance\s+)?(?:quote|quotation|proposal|rate|coverage|pricing)\b/i,
  /\b(?:insurance|takaful)\s+(?:quote|quotation|proposal|inquiry|enquiry|renewal)\b/i,
  /\bquotation\s+for\s+(?:car|vehicle|motor|insurance|roadtax|property|building|liability|health|medical|cargo|transit|project|works|wca|wica|indemnity)\b/i,
  /\binsure\s+my\s+(?:car|vehicle|motor|bike|shop|house|building|business|employees|family|project|cargo|shipment)\b/i,
  /\b(?:renew|renewing|renewal)\s+(?:my\s+)?(?:car|motor|vehicle|auto|fire|medical|health|travel|takaful|coe|mulkiya|commercial|wca)\s+insurance\b/i,
  /\b(?:comprehensive|third\s*party|tpft|tpo|tpl|ctpl|od|zero\s*dep|fully\s*comp)\s+(?:insurance|motor|vehicle|coverage|policy|quote)\b/i,
  /\b(?:car\s+insurance|motor\s+insurance|auto\s+insurance|vehicle\s+insurance|fire\s+insurance|health\s+insurance|mediclaim|business\s+insurance|commercial\s+insurance)\b/i,
  /\b(?:contractors?|erection)\s+all\s+risks?(?:\s+(?:insurance|quote|policy|slip))?\b/i,
  /\b(?:public\s+liability|products?\s+liability|general\s+liability|cgl|tpl)\b/i,
  /\b(?:professional\s+indemnity|directors\s*(?:and|&)\s*officers|d&o|errors\s*(?:and|&)\s*omissions|medmal|medical\s+malpractice)\b/i,
  /\b(?:workmen(?:'s)?\s+compensation|workers?(?:'s)?\s+comp(?:ensation)?|wica|foreign\s+workers?|fwcs|skhppa)\b/i,
  /\b(?:marine\s+cargo|goods\s+in\s+transit|ocean\s+cargo|institute\s+cargo\s+clauses?)\b/i,
  /\b(?:trade\s+credit|money\s+insurance|cash\s+in\s+transit|performance\s+bond|industrial\s+all\s+risks?)\b/i,
  /\b(?:car\s+plate|vehicle\s+plate|plate\s*(?:number|no)?|vehicle\s*reg)\s*[:=-]?\s*[A-Z0-9\s-]{3,14}\b/i,
  /\b(?:ncd|ncb|no\s*claim\s*(?:discount|bonus))\s*[:=-]?\s*\d{1,2}%?/i,
  /\b(?:roadtax|road\s*tax|sum\s*insured|agreed\s*value|market\s*value|idv|contract\s*sum|voyage|wageroll)\b/i,
  /\b(?:honda|toyota|perodua|proton|nissan|mazda|bmw|mercedes|audi|hyundai|kia|byd|tesla|volvo|ford|isuzu|subaru|suzuki|mitsubishi|jeep|dodge|porsche|lexus|chevrolet)\b/i,
];

export function isLikelyQuoteEmail({ sender = "", subject = "", body = "", is_bulk_marketing = false, link_count = 0, attachments = [] } = {}) {
  const cleanSubject = String(subject || "").toLowerCase().trim();
  // Strip forwarding and reply prefixes to get the semantic core subject
  const coreSubject = cleanSubject.replace(/^(?:(?:fwd|fw|re|aw|wg|vs|tr):\s*)+/gi, "").trim();
  let cleanBody = String(body || "").toLowerCase();

  cleanBody = cleanBody
    .replace(/privacy\s*policy/gi, "")
    .replace(/terms\s*(?:and|&)\s*(?:conditions|service|policies)/gi, "")
    .replace(/cookie\s*policy/gi, "")
    .replace(/cancellation\s*policy/gi, "")
    .replace(/refund\s*policy/gi, "")
    .replace(/unsubscribe\s*(?:from\s*this\s*list)?/gi, "")
    .replace(/manage\s*your\s*preferences/gi, "");

  const hasSubjectInsuranceIntent = SUBJECT_INSURANCE_PATTERNS.some((p) => p.test(cleanSubject) || (coreSubject && p.test(coreSubject)));
  const hasBodyInquiryIntent = BODY_INSURANCE_INQUIRY_PATTERNS.some((p) => p.test(cleanBody));
  
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const isEmptySubject = !coreSubject || coreSubject === '(no subject)' || coreSubject === 'none' || coreSubject === '';
  const hasDocumentKeywords = /\b(?:attached|attachment|id|passport|license|licence|registration|certificate|vin|chassis|details|docs|document|here is|here's|mykad|ic|grant|geran|bill|invoice|audit|ledger)\b/i.test(cleanBody);
  const hasGlobalMake = /\b(?:honda|toyota|nissan|mazda|bmw|mercedes|audi|hyundai|kia|byd|tesla|volvo|ford|chevrolet|jeep|dodge|ram|porsche|lexus|subaru|suzuki|mitsubishi)\b/i.test(cleanBody);
  const hasVehicleRegex = /\b([A-HJ-NPR-Z0-9]{17}|[A-Z0-9]{3,8}\s*[A-Z0-9]{3,8}|[A-Z]{1,3}\s*[0-9]{1,4}\s*[A-Z]?)\b/i.test(cleanBody);
  const isForwardedMessage = /\b(?:forwarded\s+message|original\s+message)\b/i.test(cleanBody);
  
  // God Mode Accept:
  // If there's no subject or short prefix (like "Fwd:"), and documents or vehicle details are sent, it's a lead!
  const isImplicitLead = (isEmptySubject || cleanSubject.length < 12) && (hasAttachments || hasDocumentKeywords || hasGlobalMake || hasVehicleRegex || isForwardedMessage || cleanBody.length < 500);

  // If forwarded inquiry chain with attachments or insurance details
  const isForwardedInquiry = isForwardedMessage && (hasAttachments || hasSubjectInsuranceIntent || hasBodyInquiryIntent || hasGlobalMake);

  // If flagged as bulk marketing, only discard if there is no explicit insurance inquiry intent in body
  if (is_bulk_marketing && !hasBodyInquiryIntent && !hasAttachments) {
    return false;
  }

  if (!hasSubjectInsuranceIntent && !hasBodyInquiryIntent && !isImplicitLead && !isForwardedInquiry) {
    return false;
  }

  if (link_count > 30 && !hasBodyInquiryIntent && !hasAttachments) {
    return false;
  }

  return true;
}

import {
  enrichLeadData,
  decodeNationalId,
  resolveVehicleSpecification,
  getActuarialSmartDefaults,
} from "../lib/dataEnrichmentEngine.js";

export {
  enrichLeadData,
  decodeNationalId,
  resolveVehicleSpecification,
  getActuarialSmartDefaults,
};

export function cleanProspectName(rawName) {
  if (!rawName || typeof rawName !== "string") return "Valued Client";
  let cleaned = rawName
    .replace(/\s*\([^)]*\)/g, "") // remove parenthesized qualifiers e.g. (Website Lead)
    .replace(/\s*Date$/i, "")
    .replace(/\s*-\s*(?:Lead|Website|Inbound|Portal|Wordpress).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "Valued Client";
}

// ─── Regional Underwriting Taxonomies (Global Multi-Region Compliance) ──────

export function getRegionalUnderwritingConfig(regionCode = "MY") {
  const reg = String(regionCode || "MY").toUpperCase();

  switch (reg) {
    case "US":
      return {
        region: "US",
        currencySymbol: "$",
        idLabel: "Social Security No. (SSN) / Driver License",
        idRationale: "Required for state DMV motor vehicle report (MVR) and insurance loss history query.",
        vehicleLabel: "Vehicle VIN / License Plate",
        vehicleRationale: "Required for NHTSA safety recall specifications and State DMV registration records.",
        registryName: "NHTSA & State DMV Registry",
        registryLookupButton: "NHTSA / DMV Lookup",
        commercialIdLabel: "Federal EIN / Corporate Filing No.",
        commercialIdRationale: "Required for Secretary of State corporate registry validation.",
        ncdLabel: "Claims-Free Record / Discount Tier",
        ncdDetail: "Loss-free driving record rating tier",
        glassLabel: "Comprehensive Glass Deductible",
        perilsLabel: "Weather, Flood & Environmental Perils",
        passengerCoverLabel: "Uninsured Motorist (UM/UIM) & MedPay",
        passengerCoverDetail: "Medical payments and uninsured driver protection",
        coverageTypes: [
          { value: "Comprehensive", label: "Full Coverage (Comprehensive & Collision)" },
          { value: "Collision Only", label: "Collision Only" },
          { value: "Comprehensive Only", label: "Comprehensive Only (Other than Collision)" },
          { value: "Third Party", label: "Liability Only (State Minimum / Split Limits)" },
        ],
        requiredAutoDocs: [
          { key: "driver_license", label: "Driver's License (Front & Back)", rationale: "Required for state driving record clearance." },
          { key: "vehicle_title", label: "Vehicle Title / Registration Certificate", rationale: "Required to confirm vehicle ownership and VIN match." },
          { key: "prior_policy", label: "Prior Insurance Declarations Page", rationale: "Required to confirm prior limits and continuous coverage discount." },
        ],
        requiredCommercialDocs: [
          { key: "corp_filing", label: "Articles of Incorporation / Good Standing", rationale: "Required to verify legal entity and registered officers." },
          { key: "premises_lease", label: "Premises Lease / Property Inspection", rationale: "Required for commercial property and fire hazard rating." },
          { key: "loss_runs", label: "Past 3 Years Loss Runs (Claims History)", rationale: "Required by commercial carrier syndicates." },
        ],
      };

    case "UK":
      return {
        region: "UK",
        currencySymbol: "£",
        idLabel: "Driving Licence No. / NINO",
        idRationale: "Required for DVLA MyLicence driving record check and endorsement verification.",
        vehicleLabel: "Vehicle Registration Mark (VRN)",
        vehicleRationale: "Required for DVLA vehicle database inquiry, tax status, and MOT history.",
        registryName: "DVLA & Motor Insurance Database (MID)",
        registryLookupButton: "DVLA Live Lookup",
        commercialIdLabel: "Companies House Number (CRN)",
        commercialIdRationale: "Required for official UK Companies House corporate registration check.",
        ncdLabel: "No Claims Bonus (NCB / Years)",
        ncdDetail: "Transferrable claims-free bonus years",
        glassLabel: "Windscreen Cover",
        perilsLabel: "Flood & Natural Hazard Cover",
        passengerCoverLabel: "Motor Legal Protection (Legal Expenses)",
        passengerCoverDetail: "Legal defense costs and uninsured loss recovery",
        coverageTypes: [
          { value: "Comprehensive", label: "Comprehensive (Full Cover)" },
          { value: "Third Party Fire & Theft", label: "Third Party Fire & Theft (TPFT)" },
          { value: "Third Party", label: "Third Party Only (TPO)" },
        ],
        requiredAutoDocs: [
          { key: "driving_licence", label: "Photocard Driving Licence (Front & Back)", rationale: "Required for DVLA licence validity check." },
          { key: "v5c_logbook", label: "V5C Registration Certificate (Logbook)", rationale: "Required to verify registered keeper and vehicle taxation class." },
          { key: "ncd_proof", label: "Proof of No Claims Discount (NCD Letter)", rationale: "Required to transfer bonus years from prior insurer." },
        ],
        requiredCommercialDocs: [
          { key: "ch_cert", label: "Companies House Certificate of Incorporation", rationale: "Required to confirm company standing." },
          { key: "premises_tenancy", label: "Tenancy Lease / Fire Safety Certificate", rationale: "Required for commercial premises assessment." },
          { key: "claims_history", label: "Past 3-5 Years Employers Liability Loss History", rationale: "Required for commercial risk placement." },
        ],
      };

    case "SG":
      return {
        region: "SG",
        currencySymbol: "S$",
        idLabel: "National ID (NRIC / FIN / Passport)",
        idRationale: "Required for KYC identity clearance and GIA central repository check.",
        vehicleLabel: "Vehicle Registration No. (IU Number)",
        vehicleRationale: "Required for LTA vehicle verification and road tax calculation.",
        registryName: "LTA & GIA Central Repository",
        registryLookupButton: "LTA Live Lookup",
        commercialIdLabel: "ACRA Unique Entity Number (UEN)",
        commercialIdRationale: "Required for ACRA corporate registry due diligence.",
        ncdLabel: "Entitled No Claim Discount (NCD %)",
        ncdDetail: "Statutory claims-free discount tier",
        glassLabel: "Windscreen Cover",
        perilsLabel: "Special Perils (Flood & Storm)",
        passengerCoverLabel: "Legal Liability to Passengers (LLOP)",
        passengerCoverDetail: "Cross-border & passenger legal liability extension",
        coverageTypes: [
          { value: "Comprehensive", label: "Comprehensive (Full Cover)" },
          { value: "Third Party Fire & Theft", label: "Third Party Fire & Theft (TPFT)" },
          { value: "Third Party", label: "Third Party Only (TPO)" },
        ],
        requiredAutoDocs: [
          { key: "nric_fin", label: "NRIC / Employment Pass (Front & Back)", rationale: "Required for central regulatory clearance." },
          { key: "lta_log_card", label: "LTA Vehicle Log Card", rationale: "Required to confirm engine/chassis number and COE validity." },
          { key: "coi_ncd", label: "Certificate of Insurance / NCD Endorsement", rationale: "Required to verify previous insurer and NCD continuity." },
        ],
        requiredCommercialDocs: [
          { key: "acra_bizfile", label: "ACRA Business Profile (Bizfile)", rationale: "Required to confirm legal directors and business activities." },
          { key: "tenancy_doc", label: "Premises Tenancy / Fire Safety Certificate", rationale: "Required for building construction classification." },
          { key: "claims_history", label: "Past 3 Years Claims Experience", rationale: "Required for commercial carrier risk analysis." },
        ],
      };

    case "AU":
      return {
        region: "AU",
        currencySymbol: "A$",
        idLabel: "Driver Licence Number / Medicare",
        idRationale: "Required for driving history and identity verification.",
        vehicleLabel: "Vehicle Registration (Rego) Plate",
        vehicleRationale: "Required for state transport authority (NEVDIS) registration verification.",
        registryName: "NEVDIS / State Transport Authority",
        registryLookupButton: "Rego / NEVDIS Lookup",
        commercialIdLabel: "Australian Business Number (ABN / ACN)",
        commercialIdRationale: "Required for ASIC corporate registry verification.",
        ncdLabel: "No Claim Bonus (NCB Rating)",
        ncdDetail: "Rating 1 (60%) or years claim-free",
        glassLabel: "Windscreen Cover",
        perilsLabel: "Storm, Flood & Bushfire Cover",
        passengerCoverLabel: "Choice of Repairer & Hire Car Benefit",
        passengerCoverDetail: "OEM parts guarantee and rental vehicle during repair",
        coverageTypes: [
          { value: "Comprehensive", label: "Comprehensive (Full Cover)" },
          { value: "Third Party Fire & Theft", label: "Third Party Fire & Theft (TPFT)" },
          { value: "Third Party", label: "Third Party Property Damage (TPPD)" },
        ],
        requiredAutoDocs: [
          { key: "driver_licence", label: "Australian Driver Licence (Front & Back)", rationale: "Required for driving record check." },
          { key: "rego_papers", label: "Vehicle Registration Certificate (Rego Papers)", rationale: "Required to confirm VIN and registered owner." },
          { key: "ncb_letter", label: "Previous Rating Schedule / NCB Confirmation", rationale: "Required for NCB discount continuity." },
        ],
        requiredCommercialDocs: [
          { key: "asic_extract", label: "ASIC Company Extract / ABN Certificate", rationale: "Required to confirm corporate standing." },
          { key: "lease_doc", label: "Premises Lease Agreement", rationale: "Required for commercial risk assessment." },
          { key: "claims_history", label: "Past 3 Years Claims Experience Letter", rationale: "Required by underwriters." },
        ],
      };

    case "IN":
      return {
        region: "IN",
        currencySymbol: "₹",
        idLabel: "Aadhaar / PAN Card Number",
        idRationale: "Required for statutory CKYC registry clearance and identity verification.",
        vehicleLabel: "Vehicle Registration Number (RC Plate)",
        vehicleRationale: "Required for Parivahan VAHAN specification and PUCC compliance.",
        registryName: "Parivahan VAHAN & State RTO",
        registryLookupButton: "Parivahan Live Lookup",
        commercialIdLabel: "Corporate Identification No. (CIN) / GSTIN",
        commercialIdRationale: "Required for MCA corporate registration verification.",
        ncdLabel: "No Claim Bonus (NCB %)",
        ncdDetail: "Statutory claims-free discount tier",
        glassLabel: "Windscreen / Glass Cover",
        perilsLabel: "Earthquake, Flood, Storm & Inundation (STFI)",
        passengerCoverLabel: "Personal Accident (PA) Cover for Passengers",
        passengerCoverDetail: "Mandatory owner-driver & passenger PA extension",
        coverageTypes: [
          { value: "Comprehensive", label: "Comprehensive (Own Damage + Third Party)" },
          { value: "Third Party Fire & Theft", label: "Standalone Own Damage (SOD)" },
          { value: "Third Party", label: "Third Party Only (Mandatory Liability)" },
        ],
        requiredAutoDocs: [
          { key: "aadhaar_pan", label: "Aadhaar / PAN Card (Copy)", rationale: "Required for CKYC identity compliance." },
          { key: "rc_book", label: "RC Book / Smart Card (Registration Certificate)", rationale: "Required to verify chassis and engine number against VAHAN." },
          { key: "prior_policy", label: "Previous Year Policy Schedule (NCB Claim Proof)", rationale: "Required to retain statutory NCB discount." },
        ],
        requiredCommercialDocs: [
          { key: "mca_cert", label: "MCA Certificate of Incorporation / GST Certificate", rationale: "Required to confirm corporate registration." },
          { key: "fire_noc", label: "Premises Lease / Fire NOC Certificate", rationale: "Required for fire peril underwriting assessment." },
          { key: "loss_history", label: "Past 3-Year Loss History", rationale: "Required by commercial syndicates." },
        ],
      };

    case "UAE":
    case "AE":
      return {
        region: "UAE",
        currencySymbol: "AED",
        idLabel: "Emirates ID (EID) / Resident Visa",
        idRationale: "Required for insurance authority KYC compliance and identity screening.",
        vehicleLabel: "Traffic Plate Number / Traffic File No.",
        vehicleRationale: "Required for RTA / MOI federal traffic registry validation.",
        registryName: "RTA / MOI Federal Traffic Registry",
        registryLookupButton: "RTA Live Lookup",
        commercialIdLabel: "Commercial Trade License Number",
        commercialIdRationale: "Required for Department of Economic Development (DED) registry validation.",
        ncdLabel: "No Claims Certificate Discount",
        ncdDetail: "Claims-free certificate from prior insurer",
        glassLabel: "Windscreen Damage Protection",
        perilsLabel: "Natural Perils & Flood Extension",
        passengerCoverLabel: "Passenger & Driver PA Extension",
        passengerCoverDetail: "Personal accident cover for driver and family passengers",
        coverageTypes: [
          { value: "Comprehensive", label: "Comprehensive (Full Coverage)" },
          { value: "Third Party Fire & Theft", label: "Third Party Fire & Theft" },
          { value: "Third Party", label: "Third Party Liability (TPL Only)" },
        ],
        requiredAutoDocs: [
          { key: "emirates_id", label: "Emirates ID (Front & Back)", rationale: "Required for identity and regulatory clearance." },
          { key: "mulkiya", label: "Mulkiya (Vehicle Registration Card Front & Back)", rationale: "Required to verify chassis number and vehicle specs." },
          { key: "no_claims_cert", label: "No Claims Certificate (Insurer Letter)", rationale: "Required for claims-free discount continuity." },
        ],
        requiredCommercialDocs: [
          { key: "trade_license", label: "Commercial Trade License / Chamber Certificate", rationale: "Required to confirm commercial standing." },
          { key: "ejari_contract", label: "Tenancy Ejari Contract", rationale: "Required for business premises rating." },
          { key: "claims_letter", label: "Claims Experience Letter (Past 3 Years)", rationale: "Required by underwriters." },
        ],
      };

    default: // MY and general
      return {
        region: "MY",
        currencySymbol: "RM",
        idLabel: "National ID / NRIC / Passport",
        idRationale: "Required to query central ISM / NCD repository to verify statutory discount entitlement and claims record.",
        vehicleLabel: "Vehicle Registration Number (Plate)",
        vehicleRationale: "Required for transport authority (JPJ) vehicle specification, chassis validation, and road tax calculation.",
        registryName: "JPJ & ISM Central Repository",
        registryLookupButton: "JPJ Live Lookup",
        commercialIdLabel: "Business Registration / Corporate ID (SSM)",
        commercialIdRationale: "Required for corporate registry verification and regulatory compliance due diligence.",
        ncdLabel: "Entitled No Claim Discount (NCD %)",
        ncdDetail: "Statutory claims-free discount tier",
        glassLabel: "Windscreen Cover",
        perilsLabel: "Special Perils (Flood & Storm)",
        passengerCoverLabel: "Legal Liability to Passengers (LLOP)",
        passengerCoverDetail: "Cross-border & legal liability extension",
        coverageTypes: [
          { value: "Comprehensive", label: "Comprehensive (Full Cover)" },
          { value: "Third Party Fire & Theft", label: "Third Party Fire & Theft (TPFT)" },
          { value: "Third Party", label: "Third Party Only (TPO)" },
        ],
        requiredAutoDocs: [
          { key: "id_document", label: "Identification Card / NRIC (Front & Back)", rationale: "Required for central regulatory underwriting clearance and central NCD claim check." },
          { key: "vehicle_grant", label: "Vehicle Registration Card (VOC / Geran)", rationale: "Required to confirm engine/chassis number match against transport authority records." },
          { key: "prior_cover_note", label: "Existing Policy Schedule / Prior Cover Note", rationale: "Required to verify previous insurer, renewal terms, and continuity of NCD discount." },
        ],
        requiredCommercialDocs: [
          { key: "ssm_profile", label: "Corporate Profile / SSM e-Info Certificate", rationale: "Required to confirm legal directors, registered business address, and corporate standing." },
          { key: "premise_details", label: "Premise Tenancy / Fire Safety Certificate", rationale: "Required for building construction classification and fire peril underwriting assessment." },
          { key: "claims_history", label: "Past 3 Years Claims Experience / Existing Policy Schedule", rationale: "Required by commercial carrier syndicates for risk loss-ratio analysis." },
        ],
      };
  }
}

// ─── God-Level Multi-LOB Underwriting Readiness Evaluator ─────────────────────

export function getSmartDefaultDates() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  const expiry = new Date(tomorrow);
  expiry.setFullYear(expiry.getFullYear() + 1);
  expiry.setDate(expiry.getDate() - 1);

  const fmtDate = (d) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  return {
    defaultInceptionDate: fmtDate(tomorrow),
    defaultExpiryDate: fmtDate(expiry),
  };
}

/**
 * Accurately determines if an attached document satisfies a required underwriting document slot.
 * Enforces:
 * 1. Explicit slot match: doc.slotKey === docDef.key or doc.docType === docDef.key
 * 2. Strict filename inspection without file extension. NEVER inspect MIME type (e.g. application/pdf contains "ic").
 * 3. Strict word boundary matching so random files like "bill_12345.pdf", "receipt.pdf", "quote.pdf" NEVER match.
 */
export function matchDocumentToRequirement(doc, docDef) {
  if (!doc || !docDef) return false;

  // 1. Explicit assignment takes precedence
  if (doc.slotKey && doc.slotKey === docDef.key) return true;
  if (doc.docType && doc.docType === docDef.key) return true;

  // If doc is explicitly assigned to ANOTHER slot, do NOT cross-match to this slot
  if (doc.slotKey && doc.slotKey !== docDef.key) return false;
  if (doc.docType && doc.docType !== docDef.key) return false;

  // 2. Normalize filename: strip file extension and replace punctuation with spaces
  const rawName = String(doc.name || "").trim();
  if (!rawName) return false;
  const nameWithoutExt = rawName.replace(/\.[^/.]+$/, "").toLowerCase();
  const cleanName = ` ${nameWithoutExt.replace(/[-_.\s+]+/g, " ")} `;

  const key = docDef.key;

  // Category: Identity Documents (NRIC, Passport, Driver License, etc.)
  if (
    key === "id_document" ||
    key === "driver_license" ||
    key === "driving_licence" ||
    key === "nric_fin" ||
    key === "aadhaar_pan" ||
    key === "emirates_id"
  ) {
    const idRegex = /\b(?:nric|mykad|mykid|passport|aadhaar|pan\s*card|emirates\s*id|driver'?s?\s*licen[sc]e|driving\s*licen[sc]e|photocard\s*licen[sc]e|national\s*id|id\s*card|id\s*copy|id\s*front|id\s*back|ic\s*front|ic\s*back|ic\s*copy|ic\s*card|identity\s*card)\b/i;
    return idRegex.test(cleanName);
  }

  // Category: Vehicle Registration & Title Documents (VOC, Geran, Title, V5C, Logbook, Rego, RC Book, Mulkiya)
  if (
    key === "vehicle_grant" ||
    key === "vehicle_title" ||
    key === "v5c_logbook" ||
    key === "lta_log_card" ||
    key === "rego_papers" ||
    key === "rc_book" ||
    key === "mulkiya"
  ) {
    const vehRegex = /\b(?:voc|geran|v5c|logbook|vehicle\s*title|car\s*title|rego\s*papers|rego\s*cert|rc\s*book|mulkiya|vehicle\s*reg(?:istration)?|registration\s*card|lta\s*log|log\s*card)\b/i;
    return vehRegex.test(cleanName);
  }

  // Category: Prior Insurance / Cover Note / NCD Proof
  if (
    key === "prior_cover_note" ||
    key === "prior_policy" ||
    key === "ncd_proof" ||
    key === "coi_ncd" ||
    key === "ncb_letter" ||
    key === "no_claims_cert"
  ) {
    const priorRegex = /\b(?:cover\s*note|prior\s*policy|previous\s*policy|existing\s*policy|policy\s*schedule|declarations?\s*page|dec\s*page|ncd\s*(?:proof|letter|cert|discount)?|ncb\s*(?:letter|cert)?|no\s*claims?\s*(?:cert|discount|letter)|coi\s*ncd)\b/i;
    return priorRegex.test(cleanName);
  }

  // Category: Commercial Corporate Registration (SSM, Incorporation, ACRA, etc.)
  if (
    key === "ssm_profile" ||
    key === "corp_filing" ||
    key === "ch_cert" ||
    key === "acra_bizfile" ||
    key === "asic_extract" ||
    key === "mca_cert" ||
    key === "trade_license"
  ) {
    const corpRegex = /\b(?:ssm|form\s*9|form\s*13|section\s*17|section\s*14|acra|bizfile|asic\s*extract|mca\s*cert|trade\s*licen[sc]e|chamber\s*cert|incorporation|articles\s*of\s*(?:assoc|inc)|company\s*profile|corporate\s*profile)\b/i;
    return corpRegex.test(cleanName);
  }

  // Category: Commercial Premises / Tenancy / Fire
  if (
    key === "premise_details" ||
    key === "premises_lease" ||
    key === "premises_tenancy" ||
    key === "tenancy_doc" ||
    key === "lease_doc" ||
    key === "fire_noc" ||
    key === "ejari_contract"
  ) {
    const premiseRegex = /\b(?:tenancy(?:\s*agreement)?|lease(?:\s*agreement)?|premise|fire\s*cert(?:ificate)?|fire\s*noc|ejari|floor\s*plan|property\s*inspection)\b/i;
    return premiseRegex.test(cleanName);
  }

  // Category: Claims History / Loss Runs
  if (
    key === "claims_history" ||
    key === "loss_runs" ||
    key === "loss_history" ||
    key === "claims_letter"
  ) {
    const claimsRegex = /\b(?:loss\s*runs|claims\s*history|loss\s*history|claims\s*experience|claims\s*letter)\b/i;
    return claimsRegex.test(cleanName);
  }

  return false;
}

export function evaluateLeadUnderwritingReadiness(lead = {}, region = "MY") {
  const enriched = enrichLeadData(lead, region);
  const regConfig = getRegionalUnderwritingConfig(region);

  // Extract parsed payload from lead.data if available
  let leadData = {};
  if (lead.data) {
    try {
      leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : (lead.data || {});
    } catch {
      leadData = {};
    }
  }

  const rawName = String(lead.name || enriched.name || leadData.name || "").trim();
  const cleanName = cleanProspectName(rawName);
  const isJunkName = /^(youtube|google|linkedin|facebook|twitter|notifications?|noreply|unknown|system|admin)$/i.test(rawName);
  const isValidName = rawName.length > 1 && !isJunkName;

  const phone = String(lead.phone || enriched.phone || leadData.phone || "").trim();
  const email = String(lead.email || enriched.email || leadData.email || "").trim();
  const hasContact = !!(phone || email);

  // Determine line of business category
  const rawLob = String(lead.lineOfBusiness || lead.line_of_business || enriched.lineOfBusiness || leadData.lineOfBusiness || "").toLowerCase();
  const companyName = String(lead.companyName || lead.company_name || enriched.companyName || leadData.companyName || "").trim();

  let category = "Auto";
  const isGeneric = rawLob.includes("health") || rawLob.includes("medical") || rawLob.includes("life") || rawLob.includes("term") || rawLob.includes("accident") || rawLob.includes("pa") || rawLob.includes("travel") || rawLob.includes("generic");
  const isCommercial = !isGeneric && (rawLob.includes("commercial") || rawLob.includes("business") || rawLob.includes("dwelling") || rawLob.includes("fire") || rawLob.includes("home") || rawLob.includes("package") || rawLob.includes("industrial") || rawLob.includes("liability") || rawLob.includes("cargo") || rawLob.includes("marine") || (companyName && !rawLob.includes("auto") && !rawLob.includes("motor") && !rawLob.includes("bike")));

  if (isGeneric) {
    category = "Generic";
  } else if (isCommercial) {
    category = "Commercial";
  } else {
    category = "Auto";
  }

  // Documents attached in leadData.documents
  const attachedDocs = Array.isArray(leadData.documents)
    ? leadData.documents
    : (Array.isArray(lead.documents) ? lead.documents : []);

  let mandatoryFields = [];
  let specFields = [];
  let requiredDocuments = [];

  if (category === "Auto") {
    const rawPlate = String(lead.vehiclePlate || leadData.vehiclePlate || enriched.vehiclePlate || "").toUpperCase().trim();
    const rawIc = String(lead.icNumber || leadData.icNumber || enriched.icNumber || "").trim();
    const rawMake = String(lead.vehicleMake || leadData.vehicleMake || enriched.vehicleMake || "").trim();
    const rawModel = String(lead.vehicleModel || leadData.vehicleModel || enriched.vehicleModel || lead.riskSummary || "").trim();
    const rawYear = String(lead.vehicleYear || leadData.vehicleYear || enriched.vehicleYear || "").trim();
    let rawSumInsured = Number(lead.sumInsured || leadData.sumInsured || enriched.sumInsured) || 0;
    if (!rawSumInsured && (lead.riskSummary || leadData.riskSummary)) {
      const match = String(lead.riskSummary || leadData.riskSummary).match(/(?:sum\s*insured|agreed\s*value|market\s*value)[:\s]*(?:rm|myr|usd|sgd|inr|rs|s\$|\$|gbp|£|aud|a\$|aed|dirham|eur|€|php|₱)?\s*([0-9,]+)/i);
      if (match && match[1]) {
        const parsedSI = parseFloat(match[1].replace(/,/g, ""));
        if (!isNaN(parsedSI) && parsedSI > 0) rawSumInsured = parsedSI;
      }
    }
    const rawNcd = String(lead.ncd || leadData.ncd || enriched.ncd || "").trim();
    const rawEffective = String(lead.effectiveDate || leadData.effectiveDate || "").trim();
    const hasEffective = Boolean(rawEffective && rawEffective !== "—");
    const rawAddress = String(lead.address || leadData.address || enriched.address || "").trim();
    const rawPostcode = String(lead.postalCode || leadData.postalCode || enriched.postalCode || "").trim();
    const rawCity = String(lead.city || leadData.city || enriched.city || "").trim();
    const rawState = String(lead.state || leadData.state || enriched.state || "").trim();

    mandatoryFields = [
      {
        key: "name",
        label: "Proposer / Vehicle Owner Name",
        value: isValidName ? rawName : "",
        isProvided: isValidName,
        rationale: "Required for legal policyholder registration and insurance certificate.",
      },
      {
        key: "contact",
        label: "Contact Phone / Email",
        value: phone || email,
        isProvided: hasContact,
        rationale: "Required for formal schedule delivery and binding correspondence.",
      },
      {
        key: "vehiclePlate",
        label: regConfig.vehicleLabel,
        value: rawPlate,
        isProvided: Boolean(rawPlate && rawPlate.length >= 2),
        rationale: regConfig.vehicleRationale,
      },
      {
        key: "icNumber",
        label: regConfig.idLabel,
        value: rawIc,
        isProvided: Boolean(rawIc && rawIc.length >= 4),
        rationale: regConfig.idRationale,
      },
      {
        key: "address",
        label: "Residential / Vehicle Garaging Address",
        value: rawAddress ? `${rawAddress}${rawPostcode ? `, ${rawPostcode}` : ""}${rawCity ? ` ${rawCity}` : ""}` : "",
        isProvided: Boolean(rawAddress || rawPostcode),
        rationale: "Required for insurer tariff territory zoning, vehicle garaging risk, and statutory policy schedule delivery.",
      },
      {
        key: "vehicleModel",
        label: "Vehicle Make / Model Specifications",
        value: rawModel || (rawMake ? `${rawMake} ${rawYear}`.trim() : ""),
        isProvided: Boolean(rawModel || rawMake),
        rationale: "Required to determine vehicle market value, engine capacity, and underwriting tariff code.",
      },
      {
        key: "effectiveDate",
        label: "Policy Inception / Effective Date",
        value: rawEffective,
        isProvided: hasEffective,
        rationale: "Required for coverage commencement, policy term binding, and road tax renewal coordination.",
      },
    ];

    specFields = [
      {
        key: "coverageType",
        label: "Desired Scope of Coverage",
        value: leadData.coverageType || lead.coverageType || "Comprehensive",
        isProvided: Boolean(leadData.coverageType || lead.coverageType),
        type: "spec",
        labelDetail: regConfig.region === "US"
          ? "Full Coverage (Comp & Collision), Liability Only, Collision Only"
          : "Comprehensive, Third Party Fire & Theft, Third Party Only",
      },
      {
        key: "sumInsured",
        label: regConfig.region === "US" ? "Agreed Value / Stated Amount" : "Agreed / Market Sum Insured",
        value: rawSumInsured > 0 ? `${rawSumInsured}` : "",
        isProvided: rawSumInsured > 0,
        type: "spec",
        labelDetail: "Market valuation or agreed value for total loss indemnification",
      },
      {
        key: "ncd",
        label: regConfig.ncdLabel || "Entitled No Claim Discount (NCD %)",
        value: rawNcd ? (rawNcd.includes("%") || regConfig.region === "UK" ? rawNcd : `${rawNcd}%`) : "",
        isProvided: Boolean(rawNcd),
        type: "spec",
        labelDetail: regConfig.ncdDetail || "Statutory claims-free discount tier",
      },
      {
        key: "windscreen",
        label: regConfig.glassLabel || "Windscreen Cover",
        value: leadData.windscreen ? `${leadData.windscreen}` : (lead.windscreen ? `${lead.windscreen}` : (leadData.addOns?.windscreen ? `${leadData.addOns.windscreen}` : "")),
        isProvided: Boolean(leadData.windscreen || lead.windscreen || leadData.addOns?.windscreen),
        type: "addon",
        labelDetail: "Optional endorsement",
      },
      {
        key: "specialPerils",
        label: regConfig.perilsLabel || "Special Perils (Flood & Storm)",
        value: leadData.specialPerils || lead.specialPerils || leadData.addOns?.specialPerils ? "Requested" : "",
        isProvided: Boolean(leadData.specialPerils || lead.specialPerils || leadData.addOns?.specialPerils),
        type: "addon",
        labelDetail: "Optional catastrophe and hazard cover",
      },
      {
        key: "llop",
        label: regConfig.passengerCoverLabel || "Legal Liability to Passengers (LLOP)",
        value: leadData.llop || lead.llop || leadData.addOns?.llop ? "Requested" : "",
        isProvided: Boolean(leadData.llop || lead.llop || leadData.addOns?.llop),
        type: "addon",
        labelDetail: regConfig.passengerCoverDetail || "Cross-border & legal liability extension",
      },
      {
        key: "engineNo",
        label: "Engine Number",
        value: leadData.engineNo || lead.engineNo || enriched.engineNo || "",
        isProvided: Boolean(leadData.engineNo || lead.engineNo || enriched.engineNo),
        type: "spec",
        labelDetail: "Motor identification serial number",
      },
      {
        key: "chassisNo",
        label: regConfig.region === "US" ? "VIN (Vehicle Identification No)" : "Chassis Number / VIN",
        value: leadData.chassisNo || lead.chassisNo || enriched.chassisNo || "",
        isProvided: Boolean(leadData.chassisNo || lead.chassisNo || enriched.chassisNo),
        type: "spec",
        labelDetail: "Vehicle chassis / serial identification",
      },
      {
        key: "vehicleYear",
        label: "Year of Manufacture",
        value: leadData.vehicleYear || lead.vehicleYear || enriched.vehicleYear || "",
        isProvided: Boolean(leadData.vehicleYear || lead.vehicleYear || enriched.vehicleYear),
        type: "spec",
        labelDetail: "Manufacturing / registration year",
      },
      {
        key: "licenseNumber",
        label: regConfig.region === "US" ? "Driver's License No" : "Driving License No",
        value: leadData.licenseNumber || lead.licenseNumber || "",
        isProvided: Boolean(leadData.licenseNumber || lead.licenseNumber),
        type: "spec",
        labelDetail: "Optional at preliminary quote stage",
      },
    ];

    requiredDocuments = regConfig.requiredAutoDocs.map((docDef) => {
      const isAttached = attachedDocs.some((d) => matchDocumentToRequirement(d, docDef));
      return {
        ...docDef,
        isAttached,
      };
    });
  } else if (category === "Commercial") {
    const rawReg = String(lead.businessRegNo || lead.registrationNumber || lead.business_reg_no || leadData.businessRegNo || leadData.businessRegistration || "").trim();
    const activeSubtype = leadData.policySubtype || leadData.policyType || lead.policyType || lead.policySubtype || detectPolicySubtype(`${lead.riskSummary || ""} ${lead.notes || ""} ${lead.rawMessage || ""}`, "", region);
    const commercialFamily = getCommercialFamily(activeSubtype);
    const rawNature = String(lead.natureOfBusiness || leadData.natureOfBusiness || leadData.contractTitle || lead.contractTitle || lead.riskSummary || activeSubtype || "").trim();
    const rawRevenue = Number(lead.annualRevenue || leadData.annualRevenue) || 0;
    const rawEmployees = Number(lead.employeeCount || leadData.employeeCount) || 0;
    const rawEffective = String(lead.effectiveDate || leadData.effectiveDate || enriched.effectiveDate || "").trim();
    const hasEffective = Boolean(rawEffective && rawEffective !== "—");
    const rawAddress = String(lead.address || leadData.address || enriched.address || "").trim();
    const rawPostcode = String(lead.postalCode || leadData.postalCode || enriched.postalCode || "").trim();
    const rawCity = String(lead.city || leadData.city || enriched.city || "").trim();
    const rawState = String(lead.state || leadData.state || enriched.state || "").trim();
    const rawPic = String(lead.contactPerson || leadData.contactPerson || enriched.contactPerson || "").trim();
    const rawDesignation = String(lead.designation || leadData.designation || enriched.designation || "").trim();

    mandatoryFields = [
      {
        key: "companyName",
        label: "Registered Entity / Company Name",
        value: companyName || (isValidName ? rawName : ""),
        isProvided: Boolean(companyName || isValidName),
        rationale: "Official registered entity name under statutory corporate register.",
      },
      {
        key: "contact",
        label: "Person In Charge (PIC) & Contact Details",
        value: phone || email ? `${rawPic ? `${rawPic}${rawDesignation ? ` (${rawDesignation})` : ""} • ` : ""}${phone || email}` : "",
        isProvided: Boolean(hasContact),
        rationale: "Required for commercial client correspondence and authorized risk confirmation.",
      },
      {
        key: "address",
        label: "Registered Business & Premise Risk Address",
        value: rawAddress ? `${rawAddress}${rawPostcode ? `, ${rawPostcode}` : ""}${rawCity ? ` ${rawCity}` : ""}` : "",
        isProvided: Boolean(rawAddress),
        rationale: "Statutory insured location for commercial fire, liability, theft, and business interruption coverage.",
      },
      {
        key: "natureOfBusiness",
        label: "Nature of Business & Operations Scope",
        value: rawNature,
        isProvided: Boolean(rawNature && rawNature !== "—"),
        rationale: "Determines risk occupancy classification, hazardous exposures, and underwriting tariff guidelines.",
      },
      {
        key: "effectiveDate",
        label: "Policy Inception / Effective Date",
        value: rawEffective,
        isProvided: hasEffective,
        rationale: "Required for coverage commencement, policy term binding, and insurer placement.",
      },
    ];

    specFields = [
      {
        key: "businessRegNo",
        label: regConfig.commercialIdLabel || "Corporate Registration / SSM No",
        value: rawReg,
        isProvided: Boolean(rawReg && rawReg.length >= 4),
        type: "spec",
        labelDetail: regConfig.commercialIdRationale || "Recommended for corporate registry verification and KYC",
      },
      {
        key: "coverageType",
        label: "Desired Scope of Coverage",
        value: activeSubtype || leadData.coverageType || lead.coverageType || "Commercial Package",
        isProvided: Boolean(activeSubtype || leadData.coverageType || lead.coverageType),
        type: "spec",
        labelDetail: activeSubtype,
      },
      {
        key: "annualRevenue",
        label: "Estimated Annual Turnover / Gross Revenue",
        value: rawRevenue > 0 ? `${rawRevenue}` : (leadData.annualTurnover ? `${leadData.annualTurnover}` : ""),
        isProvided: rawRevenue > 0 || Boolean(leadData.annualTurnover),
        type: "spec",
        labelDetail: "Rating basis for liability and business interruption limits",
      },
      {
        key: "employeeCount",
        label: "Total Number of Employees / Headcount",
        value: rawEmployees > 0 ? `${rawEmployees}` : (leadData.headcount ? `${leadData.headcount}` : ""),
        isProvided: rawEmployees > 0 || Boolean(leadData.headcount),
        type: "spec",
        labelDetail: "Rating basis for workforce compensation and group covers",
      },
    ];

    if (commercialFamily === "engineering") {
      const cv = leadData.contractWorksValue || lead.sumInsured || 0;
      specFields.push(
        {
          key: "contractTitle",
          label: "Contract Works Project Title",
          value: leadData.contractTitle || "",
          isProvided: Boolean(leadData.contractTitle),
          type: "spec",
          labelDetail: "Project engineering title and works specification",
        },
        {
          key: "contractWorksValue",
          label: "Contract Works Value / Sum Insured",
          value: cv > 0 ? `${cv}` : "",
          isProvided: cv > 0,
          type: "spec",
          labelDetail: "Total contract sum for Section I Material Damage",
        },
        {
          key: "siteAddress",
          label: "Project Construction Site Address",
          value: leadData.siteAddress || rawAddress || "",
          isProvided: Boolean(leadData.siteAddress || rawAddress),
          type: "spec",
          labelDetail: "Physical site risk address",
        }
      );
    } else if (commercialFamily === "marine") {
      const aob = leadData.limitPerConveyance || lead.sumInsured || 0;
      specFields.push(
        {
          key: "voyageFromPort",
          label: "Port of Origin / Departure",
          value: leadData.voyageFromPort || "",
          isProvided: Boolean(leadData.voyageFromPort),
          type: "spec",
          labelDetail: "Voyage port of loading",
        },
        {
          key: "voyageToDestination",
          label: "Port of Discharge / Destination",
          value: leadData.voyageToDestination || "",
          isProvided: Boolean(leadData.voyageToDestination),
          type: "spec",
          labelDetail: "Voyage port of destination",
        },
        {
          key: "limitPerConveyance",
          label: "Limit Any One Conveyance",
          value: aob > 0 ? `${aob}` : "",
          isProvided: aob > 0,
          type: "spec",
          labelDetail: "Maximum conveyance shipment limit",
        }
      );
    } else if (commercialFamily === "workforce") {
      const wr = leadData.annualWageroll || 0;
      specFields.push({
        key: "annualWageroll",
        label: "Estimated Annual Wage Roll",
        value: wr > 0 ? `${wr}` : "",
        isProvided: wr > 0,
        type: "spec",
        labelDetail: "Annual employee wage roll for statutory calculation",
      });
    } else if (commercialFamily === "professional") {
      specFields.push(
        {
          key: "discipline",
          label: "Professional Practice Discipline",
          value: leadData.discipline || "",
          isProvided: Boolean(leadData.discipline),
          type: "spec",
          labelDetail: "Primary professional activity category",
        },
        {
          key: "retroactiveDate",
          label: "Retroactive Inception Date",
          value: leadData.retroactiveDate || "",
          isProvided: Boolean(leadData.retroactiveDate),
          type: "spec",
          labelDetail: "Retroactive liability coverage inception",
        }
      );
    }

    const baseRequiredDocs = [...regConfig.requiredCommercialDocs];
    if (commercialFamily === "engineering") {
      baseRequiredDocs.push({
        key: "contract_loa",
        label: "Letter of Award (LOA) / Contract Document",
        rationale: "Verifies contract sum and project timeline for CAR/EAR underwriting.",
      });
    } else if (commercialFamily === "marine") {
      baseRequiredDocs.push({
        key: "marine_invoice",
        label: "Commercial Invoice / Bill of Lading",
        rationale: "Verification of cargo value and transit routing.",
      });
    } else if (commercialFamily === "workforce") {
      baseRequiredDocs.push({
        key: "payroll_schedule",
        label: "Employee Payroll Wage Roll Schedule",
        rationale: "Statutory rating basis for workers' compensation.",
      });
    } else if (commercialFamily === "professional") {
      baseRequiredDocs.push({
        key: "loss_runs",
        label: "5-Year Claims Loss Runs / Proposal Form",
        rationale: "Underwriter risk appraisal and past claims record.",
      });
    }

    requiredDocuments = baseRequiredDocs.map((docDef) => {
      const isAttached = attachedDocs.some((d) => matchDocumentToRequirement(d, docDef));
      return {
        ...docDef,
        isAttached,
      };
    });
  } else {
    // Generic / Health / Home / Life
    const rawIc = String(lead.icNumber || leadData.icNumber || enriched.icNumber || "").trim();
    const rawReg = String(lead.businessRegNo || leadData.businessRegNo || leadData.registrationNumber || leadData.uen || leadData.ssmNo || lead.registrationNumber || "").trim();
    const rawRisk = String(lead.riskSummary || lead.notes || "").trim();
    const rawHeadcount = Number(lead.employeeCount || leadData.employeeCount || leadData.headcount || lead.headcount) || 0;
    const rawMedicalLimit = Number(leadData.medicalLimit || leadData.medicalExpenses || 0);
    const rawSumInsured = Number(lead.sumInsured || leadData.sumInsured || enriched.sumInsured || 0);
    const rawPlanType = String(leadData.planType || (rawHeadcount > 0 ? "Group Personal Accident & Healthcare" : "Comprehensive Healthcare")).trim();

    const rawEffective = String(lead.effectiveDate || leadData.effectiveDate || "").trim();
    const hasEffective = Boolean(rawEffective && rawEffective !== "—");
    const rawAddress = String(lead.address || leadData.address || enriched.address || "").trim();
    const rawPostcode = String(lead.postalCode || leadData.postalCode || enriched.postalCode || "").trim();
    const rawCity = String(lead.city || leadData.city || enriched.city || "").trim();

    mandatoryFields = [
      {
        key: "name",
        label: "Named Insured / Proposer Name",
        value: isValidName ? rawName : (companyName || ""),
        isProvided: Boolean(isValidName || companyName),
        rationale: "Required for policy ownership, personal underwriting, and statutory policy schedule.",
      },
      {
        key: "contact",
        label: "Contact Phone / Email",
        value: phone || email ? `${isValidName && companyName ? `${rawName} • ` : ""}${phone || email}` : "",
        isProvided: hasContact,
        rationale: "Required for formal schedule delivery and binding correspondence.",
      },
      {
        key: "icNumber",
        label: regConfig.idLabel || "NRIC / Identity Card Number",
        value: rawIc,
        isProvided: Boolean(rawIc && rawIc.length >= 4),
        rationale: regConfig.idRationale || "Required for personal KYC verification.",
      },
      {
        key: "address",
        label: "Insured Residential / Premise Address",
        value: rawAddress ? `${rawAddress}${rawPostcode ? `, ${rawPostcode}` : ""}${rawCity ? ` ${rawCity}` : ""}` : "",
        isProvided: Boolean(rawAddress || rawPostcode),
        rationale: "Required for demographic actuarial rating and official policy schedule delivery.",
      },
      {
        key: "riskSubject",
        label: "Risk Subject / Coverage Scope",
        value: rawRisk || (rawHeadcount > 0 ? `Group Scheme (${rawHeadcount} Members)` : ""),
        isProvided: Boolean((rawRisk && rawRisk !== "—") || rawHeadcount > 0),
        rationale: "Details of the personnel, headcount, or risk exposure to be indemnified.",
      },
      {
        key: "effectiveDate",
        label: "Policy Inception / Effective Date",
        value: rawEffective,
        isProvided: hasEffective,
        rationale: "Required for coverage commencement, policy term binding, and placement terms.",
      },
    ];

    specFields = [
      {
        key: "planType",
        label: "Plan / Scheme Classification",
        value: rawPlanType,
        isProvided: Boolean(rawPlanType),
        type: "spec",
        labelDetail: rawHeadcount > 0 ? "Corporate Group Healthcare Scheme" : "Standard Personal Health Policy",
      },
      {
        key: "sumInsured",
        label: rawHeadcount > 0 ? "Sum Insured per Head / Category Limit" : "Desired Sum Insured / Benefit Limit",
        value: rawSumInsured > 0 ? `${rawSumInsured}` : (lead.sumInsured ? `${lead.sumInsured}` : ""),
        isProvided: Boolean(rawSumInsured > 0 || lead.sumInsured),
        type: "spec",
        labelDetail: "Maximum indemnity limit requested per covered person",
      },
      ...(companyName ? [
        {
          key: "companyName",
          label: "Sponsoring Employer / Workplace",
          value: companyName,
          isProvided: Boolean(companyName),
          type: "spec",
          labelDetail: "Associated employer for group or corporate endorsement",
        },
      ] : []),
      ...(rawReg ? [
        {
          key: "businessRegNo",
          label: regConfig.commercialIdLabel || "Company / Business Registration No",
          value: rawReg,
          isProvided: Boolean(rawReg),
          type: "spec",
          labelDetail: "Employer corporate entity registration reference",
        },
      ] : []),
      ...(rawHeadcount > 0 || lead.lineOfBusiness === "Health" ? [
        {
          key: "employeeCount",
          label: "Total Insured Headcount / Members",
          value: rawHeadcount > 0 ? `${rawHeadcount}` : "",
          isProvided: rawHeadcount > 0,
          type: "spec",
          labelDetail: "Total active eligible employees / members to be enrolled",
        },
      ] : []),
      ...(rawMedicalLimit > 0 ? [
        {
          key: "medicalLimit",
          label: "Medical Expenses Limit per Claim",
          value: `${rawMedicalLimit}`,
          isProvided: true,
          type: "spec",
          labelDetail: "Reimbursement limit for clinical / accidental medical treatment",
        },
      ] : []),
      {
        key: "coverageType",
        label: "Desired Scope of Coverage",
        value: leadData.coverageType || lead.coverageType || (rawHeadcount > 0 ? "Group Personal Accident & Medical" : "Comprehensive Medical"),
        isProvided: Boolean(leadData.coverageType || lead.coverageType || rawHeadcount > 0),
        type: "spec",
        labelDetail: "Policy riders, in-patient, out-patient, and accidental death & disability",
      },
    ];

    requiredDocuments = [
      {
        key: "id_document",
        label: regConfig.requiredAutoDocs[0]?.label || "Identification Card / Passport Copy",
        isAttached: attachedDocs.some((d) => matchDocumentToRequirement(d, { key: "id_document" })),
        rationale: "Required for KYC identity confirmation.",
      },
    ];
  }

  const providedFields = mandatoryFields.filter((f) => f.isProvided);
  const missingFields = mandatoryFields.filter((f) => !f.isProvided);
  const missingDocuments = requiredDocuments.filter((d) => !d.isAttached);

  const completedCount = providedFields.length;
  const totalRequired = mandatoryFields.length;
  const isReady = missingFields.length === 0;
  const score = totalRequired > 0 ? Math.round((completedCount / totalRequired) * 100) : 0;

  const targetInceptionDate = lead.effectiveDate || leadData.effectiveDate || enriched.effectiveDate;
  const targetExpiryDate = lead.expiryDate || leadData.expiryDate || enriched.expiryDate;

  return {
    isReady,
    score,
    cleanName,
    completedCount,
    totalRequired,
    category,
    region: regConfig.region,
    regConfig,
    lineOfBusiness: lead.lineOfBusiness || (category === "Commercial" ? "Commercial" : "Auto"),
    mandatoryFields,
    specFields,
    requiredDocuments,
    providedFields,
    missingFields,
    missingDocuments,
    attachedDocuments: attachedDocs,
    enrichedData: enriched,
    effectiveDate: targetInceptionDate,
    expiryDate: targetExpiryDate,
    defaultInceptionDate: targetInceptionDate,
    defaultExpiryDate: targetExpiryDate,
  };
}

export function generateProfessionalIntakeSchedule(lead = {}, readiness = null, channel = "whatsapp", brokerInfo = {}) {
  const activeRegion = brokerInfo.region || lead.region || "MY";
  const r = readiness || evaluateLeadUnderwritingReadiness(lead, activeRegion);
  const regConfig = r.regConfig || getRegionalUnderwritingConfig(activeRegion);
  const name = cleanProspectName(lead.name);
  const agencyName = brokerInfo.agencyName || "PelSure Agency";
  const vehicle = [lead.vehicleYear, lead.vehicleMake, lead.vehicleModel].filter(Boolean).join(" ")
    || lead.vehiclePlate
    || lead.riskSummary
    || "your vehicle";
  const { defaultInceptionDate } = getSmartDefaultDates();
  const targetInceptionDate = lead.effectiveDate || r.defaultInceptionDate || defaultInceptionDate;

  const missingList = r.missingFields.length > 0
    ? r.missingFields.map((f, i) => `${i + 1}. ${f.label} — ${f.rationale}`).join("\n")
    : "All primary underwriting particulars have been received.";

  const docsList = r.missingDocuments.length > 0
    ? r.missingDocuments.map((d) => `• ${d.label} (${d.rationale})`).join("\n")
    : "All requested proof documents have been received.";

  if (r.category === "Commercial") {
    const company = lead.companyName || name;
    if (channel === "email") {
      const subject = `Underwriting Intake Details Required: Commercial Insurance Quotation — ${company}`;
      const body = 
`Dear ${name},

Thank you for contacting ${agencyName} regarding commercial insurance coverage for ${company}.

To enable our corporate underwriting desk to conduct official ${regConfig.registryName} verification, assess statutory risk classification, and negotiate competitive binding terms across our panel of authorized licensed insurers, we kindly request the following particulars and documentation:

1. Mandatory Underwriting Information:
${missingList}

2. Supporting Proof Documentation:
${docsList}

3. Policy Commencement & Schedule:
• Target Inception / Effective Date: ${targetInceptionDate}

4. Optional Coverage Extensions & Specifications:
If applicable to your business operations, please indicate if you require any of the following extensions:
• Public & Products Liability
• Business Interruption / Consequential Loss Cover
• Workmen's Compensation & Employer's Liability
• Fidelity Guarantee / Crime / Cyber Protection
• Estimated Annual Gross Turnover and Total Employee Headcount

You may reply directly to this email with the above information or attach clear scanned PDF / image copies. Upon receipt, our underwriting desk will compile and present your formal comparative proposal promptly.

Yours faithfully,
Underwriting & Corporate Placement Desk
${agencyName}`;
      return { subject, body };
    }

    // Default: WhatsApp (Professional, ZERO Emojis)
    return (
`Dear ${name},

Thank you for your inquiry with ${agencyName} regarding commercial insurance coverage for ${company}.

To enable our corporate underwriting team to conduct official ${regConfig.registryName} verification and secure competitive binding terms from our panel of authorized underwriters, we kindly request the following particulars:

Required Underwriting Details:
${missingList}

Supporting Documentation:
${docsList}

Policy Commencement:
• Target Inception Date: ${targetInceptionDate}

Optional Add-on Extensions:
Please also indicate if you require coverage for Public Liability, Business Interruption, Workmen's Compensation, or Cyber Protection.

You may reply directly to this message with the above information or attach relevant documents. Upon receipt, your formal quotation schedule will be prepared promptly.

Yours faithfully,
Underwriting & Risk Placement Desk
${agencyName}`
    );
  }

  const regionalAddOnLines = [
    `• Preferred Coverage Scope: ${regConfig.coverageTypes?.[0]?.label || "Comprehensive"}`,
    `• ${regConfig.glassLabel || "Windscreen Damage Protection"}`,
    `• ${regConfig.perilsLabel || "Special Perils (Natural Hazards & Storm)"}`,
    `• ${regConfig.passengerCoverLabel || "Passenger & Driver Extension"}`,
    `• Additional Named Drivers (Names and ID numbers)`,
    `• Target Inception Date: ${targetInceptionDate}`,
  ].join("\n");

  const regionalWaAddOnText = [
    regConfig.glassLabel || "Windscreen Damage",
    regConfig.perilsLabel || "Special Perils",
    regConfig.passengerCoverLabel || "Passenger Extension",
    "Additional Named Drivers",
  ].join(", ");

  if (channel === "email") {
    const subject = `Underwriting Particulars Required: Motor Insurance Quotation — ${lead.vehiclePlate || name}`;
    const body = 
`Dear ${name},

Thank you for contacting ${agencyName} regarding motor insurance coverage for ${vehicle}.

To enable our underwriting desk to query official ${regConfig.registryName} records, calculate your statutory discount entitlement, and secure the most competitive terms across our panel of authorized insurers, we kindly request the following particulars:

1. Mandatory Underwriting Information:
${missingList}

2. Supporting Documentation:
${docsList}

3. Desired Policy Specifications & Add-ons:
Please also confirm your preferences regarding:
${regionalAddOnLines}

You may reply directly to this email with the requested details or attach clear photographic/PDF copies of your documents. Upon receipt, your comparative quotation proposal will be delivered promptly.

Yours faithfully,
Motor Underwriting & Placement Desk
${agencyName}`;
    return { subject, body };
  }

  // Auto WhatsApp (Professional, ZERO Emojis)
  return (
`Dear ${name},

Thank you for contacting ${agencyName} regarding insurance quotation for ${vehicle}.

To enable our underwriting team to query official ${regConfig.registryName} records, calculate your statutory discount entitlement, and secure binding terms from our panel of licensed insurers, we kindly request the following missing particulars:

Required Underwriting Details:
${missingList}

Supporting Documentation:
${docsList}

Policy Commencement:
• Target Inception Date: ${targetInceptionDate}

Optional Add-on Extensions:
Please also advise if you require coverage for ${regionalWaAddOnText}.

You may reply directly to this message or attach clear photo/PDF copies. Once received, your formal comparative quotation schedule will be prepared promptly.

Yours faithfully,
Underwriting & Risk Placement Desk
${agencyName}`
  );
}

export function generateWhatsAppIntakeTemplate(lead = {}, templateType = "auto_intake") {
  return generateProfessionalIntakeSchedule(lead, null, "whatsapp");
}



