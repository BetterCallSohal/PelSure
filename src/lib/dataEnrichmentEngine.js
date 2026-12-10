// src/lib/dataEnrichmentEngine.js — Shared Policy Ledger Synchronization Engine

export function enrichPoliciesWithTransactions(storePolicies = [], storeTxns = []) {
  const policies = Array.isArray(storePolicies) ? storePolicies.filter(Boolean) : [];
  const transactions = Array.isArray(storeTxns) ? storeTxns.filter(Boolean) : [];

  const validPolicies = policies.filter((p) => p && p.id);
  if (transactions.length === 0) {
    return validPolicies.map((policy) => {
      if (policy.status === "Pending" || !policy.status) {
        const hasPremium = (Number(policy.premium || policy.premiumAmount) || 0) > 0;
        const hasEffectiveDate = !!(policy.effectiveDate || policy.startDate);
        if (hasPremium && hasEffectiveDate) {
          return { ...policy, status: "Active" };
        }
      }
      return policy;
    });
  }

  const normalizeRef = (str) => String(str || "").toLowerCase().replace(/[\s\-_]/g, "");

  // Pre-index transactions into O(1) Map lookups
  const txByPolicyId = new Map();
  const txByPolicyNo = new Map();

  for (const t of transactions) {
    if (!t) continue;
    if (t.policyId) {
      const pid = String(t.policyId);
      if (!txByPolicyId.has(pid)) txByPolicyId.set(pid, []);
      txByPolicyId.get(pid).push(t);
    }
    const tPolNo = normalizeRef(t.policyNo || t.policyNumber);
    if (tPolNo) {
      if (!txByPolicyNo.has(tPolNo)) txByPolicyNo.set(tPolNo, []);
      txByPolicyNo.get(tPolNo).push(t);
    }
  }

  return validPolicies.map((policy) => {
    const idKey = policy.id ? String(policy.id) : null;
    const noKey = normalizeRef(policy.policyNo || policy.policyNumber);

    let policyTx = idKey && txByPolicyId.has(idKey) ? txByPolicyId.get(idKey) : null;
    if (!policyTx && noKey && txByPolicyNo.has(noKey)) {
      policyTx = txByPolicyNo.get(noKey);
    }

    // Determine net lifecycle status from transaction ledger
    let hasRefundOrCancel = false;
    let hasNewBusinessOrInvoice = false;

    if (policyTx && policyTx.length > 0) {
      for (const t of policyTx) {
        const type = String(t.txType || t.type || t.event || "").toLowerCase();
        if (type.includes("cancel") || type.includes("refund")) {
          hasRefundOrCancel = true;
        }
        if (type.includes("new business") || type.includes("invoice") || type.includes("inception") || type.includes("bound")) {
          hasNewBusinessOrInvoice = true;
        }
      }
    }

    // 1. Refund/Cancellation always wins (enterprise audit: terminal state)
    if (hasRefundOrCancel) {
      return { ...policy, status: "Cancelled" };
    }

    // 2. Explicit New Business / Invoice upgrades Pending → Active
    if (hasNewBusinessOrInvoice && (policy.status === "Pending" || !policy.status)) {
      return { ...policy, status: "Active" };
    }

    // 3. Implicit inception: policy has premium > 0 AND effective date → treat as Active
    if (policy.status === "Pending" || !policy.status) {
      const hasPremium = (Number(policy.premium || policy.premiumAmount) || 0) > 0;
      const hasEffectiveDate = !!(policy.effectiveDate || policy.startDate);
      if (hasPremium && hasEffectiveDate) {
        return { ...policy, status: "Active" };
      }
    }

    return policy;
  });
}

export function decodeNationalId(idString = "", regionCode = "MY") {
  if (!idString) return null;
  const clean = String(idString).replace(/[\s\-_]/g, "");
  const reg = String(regionCode || "MY").toUpperCase();

  // Malaysia: 12-digit NRIC (YYMMDD-PB-###G)
  if (reg === "MY" && clean.length === 12 && /^\d+$/.test(clean)) {
    const yearPrefix = parseInt(clean.substring(0, 2), 10) > 30 ? "19" : "20";
    const dob = `${yearPrefix}${clean.substring(0, 2)}-${clean.substring(2, 4)}-${clean.substring(4, 6)}`;
    const genderDigit = parseInt(clean.substring(11, 12), 10);
    const gender = genderDigit % 2 === 0 ? "Female" : "Male";
    return { dob, gender, isValid: true, demographics: { isoDob: dob, gender } };
  }

  // Singapore: 9-character NRIC/FIN (e.g. S1234567A, T1234567A)
  if (reg === "SG" && /^[STFGM]\d{7}[A-Z]$/i.test(clean)) {
    const firstChar = clean[0].toUpperCase();
    const yearDigits = clean.substring(1, 3);
    const century = (firstChar === "S" || firstChar === "F") ? "19" : "20";
    const approxYear = `${century}${yearDigits}`;
    return { dob: `${approxYear}-01-01`, gender: "Unspecified", isValid: true, demographics: { isoDob: `${approxYear}-01-01`, gender: "Unspecified" } };
  }

  // United States: 9-digit SSN (XXX-XX-XXXX)
  if (reg === "US" && /^\d{9}$/.test(clean)) {
    return { isValid: true, demographics: { isoDob: null, gender: "Unspecified" } };
  }

  // United Kingdom: 9-character National Insurance Number (NIN)
  if (reg === "UK" && /^[A-CEGHJ-PR-TW-Z]{2}\d{6}[A-D]$/i.test(clean)) {
    return { isValid: true, demographics: { isoDob: null, gender: "Unspecified" } };
  }

  // India: 10-char PAN or 12-digit Aadhaar
  if (reg === "IN") {
    if (/^[A-Z]{5}\d{4}[A-Z]$/i.test(clean) || /^\d{12}$/.test(clean)) {
      return { isValid: true, demographics: { isoDob: null, gender: "Unspecified" } };
    }
  }

  // UAE: 15-digit Emirates ID (784-YYYY-XXXXXXX-X)
  if ((reg === "UAE" || reg === "AE") && /^(?:784)?\d{12,15}$/.test(clean)) {
    return { isValid: true, demographics: { isoDob: null, gender: "Unspecified" } };
  }

  return { isValid: false, demographics: {} };
}

export function resolveVehicleSpecification(plateNo = "", makeModelStr = "") {
  const text = `${plateNo} ${makeModelStr}`.trim();
  if (!text) {
    return {
      make: "",
      model: "",
      year: null,
      cubicCapacity: null,
      marketValue: null,
      ncdPercent: null,
    };
  }

  // Detect Year (e.g. 1990 - 2030)
  const yearMatch = text.match(/\b(19\d\d|20[0-3]\d)\b/);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

  // Detect Engine Capacity cc
  const ccMatch = text.match(/(\d{3,4})\s*(?:cc|l)?/i);
  const cubicCapacity = ccMatch ? parseInt(ccMatch[1], 10) : null;

  // Detect common makes
  const MAKES = [
    "Toyota", "Honda", "Nissan", "Mazda", "Proton", "Perodua", "BMW", "Mercedes", "Mercedes-Benz",
    "Audi", "Volkswagen", "Ford", "Hyundai", "Kia", "Tesla", "Subaru", "Volvo", "Mitsubishi",
    "Porsche", "Lexus", "BYD", "Chery", "Peugeot", "Land Rover", "Jaguar", "Suzuki", "Isuzu"
  ];
  let detectedMake = "";
  for (const m of MAKES) {
    if (new RegExp(`\\b${m}\\b`, "i").test(text)) {
      detectedMake = m;
      break;
    }
  }

  // Extract model name
  let detectedModel = "";
  if (detectedMake) {
    const makeRegex = new RegExp(`\\b${detectedMake}\\s+([a-zA-Z0-9.-]+(?:\\s+[a-zA-Z0-9.-]+)?)`, "i");
    const mMatch = text.match(makeRegex);
    detectedModel = mMatch ? mMatch[1] : "";
  } else if (makeModelStr) {
    const parts = makeModelStr.trim().split(/\s+/);
    detectedMake = parts[0] || "";
    detectedModel = parts.slice(1).join(" ");
  }

  return {
    make: detectedMake || "",
    model: detectedModel || "",
    year,
    cubicCapacity,
    marketValue: null,
    ncdPercent: null,
  };
}

export function getActuarialSmartDefaults(lob = "Motor", regionCode = "MY") {
  const reg = String(regionCode || "MY").toUpperCase();
  const SYMBOLS = {
    MY: "RM",
    SG: "S$",
    UK: "£",
    US: "$",
    IN: "₹",
    UAE: "AED",
    AE: "AED",
    AU: "A$",
    PH: "₱"
  };
  return {
    effectiveDate: new Date().toISOString().split("T")[0],
    expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    currency: SYMBOLS[reg] || "$"
  };
}

export function enrichLeadData(lead = {}, regionCode = "MY") {
  let parsedData = {};
  if (lead.data) {
    try {
      parsedData = typeof lead.data === "string" ? JSON.parse(lead.data) : (lead.data || {});
    } catch {
      parsedData = {};
    }
  }

  const icInput = lead.icNumber || parsedData.icNumber || lead.idNumber || lead.icNo || "";
  const plateInput = lead.vehiclePlate || parsedData.vehiclePlate || lead.plateNo || "";
  const decodedId = decodeNationalId(icInput, regionCode);
  const vehicleSpec = resolveVehicleSpecification(plateInput, lead.riskSummary || lead.vehicleModel || parsedData.vehicleModel || "");
  const defaults = getActuarialSmartDefaults(lead.lineOfBusiness || parsedData.lineOfBusiness, regionCode);

  return {
    ...lead,
    ...defaults,
    // Address & geographical location
    address: lead.address || parsedData.address || "",
    postalCode: lead.postalCode || lead.postal_code || parsedData.postalCode || parsedData.postal_code || "",
    city: lead.city || parsedData.city || "",
    state: lead.state || parsedData.state || "",
    country: lead.country || parsedData.country || regionCode,
    // Personal / Commercial underwriting particulars
    contactPerson: lead.contactPerson || parsedData.contactPerson || "",
    designation: lead.designation || parsedData.designation || "",
    occupation: lead.occupation || parsedData.occupation || "",
    // Flatten vehicle properties without hallucinated fallbacks
    vehiclePlate: lead.vehiclePlate || parsedData.vehiclePlate || plateInput || "",
    vehicleMake: lead.vehicleMake || parsedData.vehicleMake || vehicleSpec?.make || "",
    vehicleModel: lead.vehicleModel || parsedData.vehicleModel || vehicleSpec?.model || "",
    vehicleYear: lead.vehicleYear || parsedData.vehicleYear || (vehicleSpec?.year ? String(vehicleSpec.year) : ""),
    engineNo: lead.engineNo || parsedData.engineNo || "",
    chassisNo: lead.chassisNo || parsedData.chassisNo || "",
    cubicCapacity: lead.cubicCapacity || parsedData.cubicCapacity || "",
    sumInsured: Number(lead.sumInsured || parsedData.sumInsured || lead.estimatedPremium || 0),
    ncd: lead.ncd !== undefined ? lead.ncd : (parsedData.ncd !== undefined ? parsedData.ncd : (lead.ncdPercent || "")),
    coverageType: lead.coverageType || parsedData.coverageType || "Comprehensive",
    windscreen: lead.windscreen || parsedData.windscreen || "",
    specialPerils: Boolean(lead.specialPerils || parsedData.specialPerils),
    llop: Boolean(lead.llop || parsedData.llop),
    // Nested objects
    vehicle: vehicleSpec,
    dob: decodedId?.dob || lead.dob || parsedData.dob || null,
    gender: decodedId?.gender || lead.gender || parsedData.gender || null,
    demographics: {
      isoDob: decodedId?.dob || lead.dob || parsedData.dob || null,
      gender: decodedId?.gender || lead.gender || parsedData.gender || null,
    }
  };
}

export function calculateRegionalComparativeQuotes(draft = {}, regionCode = "MY") {
  const reg = String(regionCode || "MY").toUpperCase();
  const sumInsured = Number(draft.sumInsured || draft.marketValue || 50000);
  const baseRate = 0.025;
  const base = sumInsured * baseRate;
  const ncdVal = Number(draft.ncd || draft.ncdPercent || 0);
  const ncdRatio = ncdVal / 100;
  const ncdDiscount = Math.round(base * ncdRatio);
  const net = base - ncdDiscount;

  const taxRates = {
    MY: 0.08,
    SG: 0.09,
    IN: 0.18,
    UK: 0.12,
    AU: 0.10,
    UAE: 0.05,
    AE: 0.05,
    US: 0.00,
  };
  const taxRate = taxRates[reg] ?? 0.08;
  const tax = Math.round(net * taxRate);
  const stampDuty = reg === "MY" ? 10 : reg === "IN" ? 20 : 0;

  const SYMBOLS = {
    MY: "RM",
    SG: "S$",
    UK: "£",
    US: "$",
    IN: "₹",
    UAE: "AED",
    AE: "AED",
    AU: "A$",
    PH: "₱"
  };
  const sym = SYMBOLS[reg] || "$";

  // Regional carriers catalog
  const CARRIERS_MAP = {
    MY: [
      { name: "Allianz Malaysia", badge: "Fast Settlement", perk: "Free 24/7 Towing (Unlimited) + Windscreen" },
      { name: "Etiqa Insurance", badge: "Best Value", perk: "10% Online Rebate + Instant JPJ Cover Note" },
      { name: "Zurich Insurance", badge: "Top Rated", perk: "Agreed Value Guarantee + 0% Excess" },
    ],
    SG: [
      { name: "NTUC Income", badge: "Market Leader", perk: "24/7 Orange Force Accident Assistance" },
      { name: "Great Eastern", badge: "Comprehensive", perk: "Complimentary Medical & Key Cover" },
      { name: "Singlife", badge: "Best Value", perk: "Zero Excess for Named Drivers" },
    ],
    IN: [
      { name: "ICICI Lombard", badge: "Top Rated", perk: "Cashless Claims across 9,000+ Garages" },
      { name: "HDFC ERGO", badge: "Fast Settlement", perk: "Instant Claim Approval via AI Video Survey" },
      { name: "Bajaj Allianz", badge: "Best Value", perk: "DriveSmart Telematics & 24/7 Roadside Assist" },
    ],
    UK: [
      { name: "Aviva", badge: "Market Leader", perk: "Named Driver No Claims Discount Protection" },
      { name: "Direct Line", badge: "Top Rated", perk: "Guaranteed Courtesy Car + Free Legal Assist" },
      { name: "Admiral", badge: "MultiCover", perk: "MultiCar Discount + Comprehensive Vandalism Cover" },
    ],
    AU: [
      { name: "QBE Insurance", badge: "Top Rated", perk: "Lifetime Guarantee on Authorized Repairs" },
      { name: "Suncorp Insurance", badge: "Best Value", perk: "New for Old Car Replacement up to 2 Years" },
      { name: "IAG (NRMA)", badge: "Most Trusted", perk: "Complete Roadside Response & Windscreen Protection" },
    ],
    UAE: [
      { name: "Sukoon Insurance", badge: "Premium Cover", perk: "Agency Repair for 3 Years + Roadside Assist" },
      { name: "GIG Gulf (AXA)", badge: "Global Support", perk: "GCC Wide Cover + Free Replacement Car" },
      { name: "Orient Insurance", badge: "Best Value", perk: "Zero Depreciation on Battery & Tyres" },
    ],
    AE: [
      { name: "Sukoon Insurance", badge: "Premium Cover", perk: "Agency Repair for 3 Years + Roadside Assist" },
      { name: "GIG Gulf (AXA)", badge: "Global Support", perk: "GCC Wide Cover + Free Replacement Car" },
      { name: "Orient Insurance", badge: "Best Value", perk: "Zero Depreciation on Battery & Tyres" },
    ],
    US: [
      { name: "State Farm", badge: "Market Leader", perk: "Drive Safe & Save Discount + Premier Roadside" },
      { name: "Progressive", badge: "Best Value", perk: "Snapshot Telematics & Name Your Price Tool" },
      { name: "Travelers", badge: "Top Rated", perk: "Premier Responsible Driver Plan" },
    ],
  };

  const list = CARRIERS_MAP[reg] || CARRIERS_MAP.MY;

  const multiplier = [1.0, 0.95, 1.03];

  return list.map((item, idx) => {
    const carrierGross = Math.round(base * multiplier[idx]);
    const carrierDiscount = Math.round(carrierGross * ncdRatio);
    const carrierNet = carrierGross - carrierDiscount;
    const carrierTax = Math.round(carrierNet * taxRate);
    const netPayable = carrierNet + carrierTax + stampDuty;
    const commissionRate = 0.10;
    const commissionAmount = Math.round(carrierGross * commissionRate);

    return {
      id: `quote-${item.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${idx}`,
      carrierName: item.name,
      carrier: item.name,
      badge: item.badge,
      currencySymbol: sym,
      perk: item.perk,
      carrierGross,
      grossPremium: carrierGross,
      taxAmount: carrierTax,
      netPayable,
      ncdDiscount: carrierDiscount,
      commissionAmount,
      commissionRate: "10%",
      sumInsured,
    };
  });
}

export function formatPortalPayload(draft = {}) {
  return JSON.stringify(draft, null, 2);
}

export function formatWhatsAppQuoteSchedule(draft = {}, quotesOrClient = {}) {
  // Support both (draft, comparativeQuotesArray) and (draft, clientObject) signatures
  if (Array.isArray(quotesOrClient) && quotesOrClient.length > 0) {
    const quotes = quotesOrClient;
    const prospect = draft.name || draft.clientName || draft.insuredName || "Valued Customer";
    const ref = draft.leadNumber || draft.quoteRef || "QUO-MY-2026-0010";
    const vehicle = draft.vehiclePlate ? `Vehicle: ${draft.vehiclePlate} (${draft.vehicleMake || ""} ${draft.vehicleModel || ""})` : `LOB: ${draft.lineOfBusiness || "Insurance"}`;
    const sumIns = draft.sumInsured ? `\nSum Insured: ${quotes[0].currencySymbol} ${Number(draft.sumInsured).toLocaleString()}` : "";

    let lines = `*INSURANCE COMPARISON SCHEDULE*\n`;
    lines += `Prospect: *${prospect}*\n`;
    lines += `Ref: \`${ref}\`\n`;
    lines += `${vehicle}${sumIns}\n\n`;
    lines += `*Top Recommended Insurer Options:*\n`;

    quotes.forEach((q, i) => {
      lines += `\n${i + 1}. *${q.carrierName}* [${q.badge}]\n`;
      lines += `   Total Payable: *${q.currencySymbol} ${q.netPayable.toLocaleString()}* (all-in)\n`;
      lines += `   Perk: _${q.perk}_\n`;
    });

    lines += `\n_Please reply with your preferred option (1, 2, or 3) to bind your policy instantly._`;
    return lines;
  }

  // Fallback signature (draft, client)
  const client = quotesOrClient || {};
  const name = client.fullName || client.displayName || draft.name || draft.insuredName || "Valued Client";
  const ref = draft.quoteRef || draft.policyNo || draft.leadNumber || "QUO-2026-0010";
  const prem = draft.premium || draft.premiumAmount || draft.estimatedPremium || "0.00";
  const sym = draft.currencySymbol || client.currencySymbol || draft.currency || "$";
  return `Hello ${name},\n\nHere is your insurance quotation (${ref}):\nTotal Premium: ${sym} ${prem}\n\nPlease reply to bind or inspect options.`;
}
