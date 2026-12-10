// src/lib/rating/commercialRatingEngine.js — PelSure Actuarial Rating Engine
// Comprehensive, deterministic multi-schedule rating for commercial enterprises across all regions.

import { REGION_PRESETS } from "../../config/regionPresets.js";
import { formatDisplayDate } from "../../utils/formatDate.js";
import { safeArray, getCommercialFamily } from "../../config/quoteFieldHelper.js";

export const CARRIER_BENCHMARK_FACTORS = {
  "etiqa": 0.96,
  "takaful-malaysia": 0.95,
  "pacific-orient": 0.94,
  "tokio": 0.97,
  "tokio-marine": 0.97,
  "msig": 0.98,
  "kurnia": 0.99,
  "allianz": 1.00,
  "berjaya-sompo": 1.01,
  "rhb-insurance": 1.02,
  "axa-affin": 1.03,
  "generali": 1.03,
  "zurich": 1.04,
  "progressive": 0.96,
  "geico": 0.94,
  "statefarm": 1.02,
  "travelers": 1.01,
  "allstate": 1.03,
  "nationwide": 1.00,
  "chubb": 1.05,
  "aig": 1.04,
  "qbe": 1.02,
  "bajaj": 0.94,
  "icici": 0.97,
  "hdfc": 1.02,
  "newindia": 0.95,
  "directasia": 0.95,
  "income": 1.00,
  "aviva": 0.98,
};

export const CARRIER_STAR_RATINGS = {
  "etiqa": "4.9",
  "allianz": "4.8",
  "zurich": "4.7",
  "msig": "4.8",
  "tokio": "4.8",
  "tokio-marine": "4.8",
  "berjaya-sompo": "4.7",
  "kurnia": "4.6",
  "rhb-insurance": "4.6",
  "takaful-malaysia": "4.7",
  "progressive": "4.8",
  "chubb": "4.9",
  "aig": "4.8",
  "travelers": "4.8",
  "icici": "4.8",
  "hdfc": "4.9",
  "income": "4.8",
};

export function resolveCarrierFactor(carrierId) {
  const cKey = String(carrierId || "").toLowerCase().trim();
  if (CARRIER_BENCHMARK_FACTORS[cKey]) return CARRIER_BENCHMARK_FACTORS[cKey];
  const charSum = cKey.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return 0.95 + ((charSum % 11) * 0.01);
}

export function resolveCarrierRating(carrierId) {
  const cKey = String(carrierId || "").toLowerCase().trim();
  if (CARRIER_STAR_RATINGS[cKey]) return CARRIER_STAR_RATINGS[cKey];
  const charSum = cKey.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return (4.5 + ((charSum % 5) * 0.1)).toFixed(1);
}

export function resolveRegionContext(regionInput) {
  let key = "MY";
  if (typeof regionInput === "string") {
    key = regionInput.toUpperCase().trim();
    if (key === "AE") key = "UAE";
    if (key === "EN" || key === "GB") key = "UK";
  } else if (regionInput && typeof regionInput === "object") {
    if (regionInput.code) key = String(regionInput.code).toUpperCase().trim();
    else if (regionInput.countryCode) key = String(regionInput.countryCode).toUpperCase().trim();
    else if (regionInput.currency === "SGD") key = "SG";
    else if (regionInput.currency === "USD") key = "US";
    else if (regionInput.currency === "GBP") key = "UK";
    else if (regionInput.currency === "AED") key = "UAE";
    else if (regionInput.currency === "INR") key = "IN";
    else if (regionInput.currency === "PHP") key = "PH";
    else if (regionInput.currency === "MYR") key = "MY";
    else if (regionInput.currency === "AUD") key = "AU";
    else if (regionInput.currencySymbol === "RM") key = "MY";
    else if (regionInput.currencySymbol === "S$") key = "SG";
    else if (regionInput.currencySymbol === "£") key = "UK";
    else if (regionInput.currencySymbol === "₹") key = "IN";
    else if (regionInput.currencySymbol === "₱") key = "PH";
    else if (regionInput.currencySymbol === "AED") key = "UAE";
    else if (regionInput.currencySymbol === "A$") key = "AU";
    else if (regionInput.currencySymbol === "$") key = "US";
  }
  const preset = REGION_PRESETS[key] || REGION_PRESETS.MY;
  return {
    ...preset,
    code: preset.code || key,
  };
}

export function isSpecialtyPolicy(pType) {
  const s = String(pType || "").toLowerCase();
  return (
    s.includes("malpractice") ||
    s.includes("medical malpractice") ||
    s.includes("professional indemnity") ||
    s.includes("errors & omissions") ||
    s.includes("e&o") ||
    s.includes("professional liability") ||
    s.includes("directors & officers") ||
    s.includes("d&o") ||
    s.includes("directors and officers") ||
    s.includes("management liability") ||
    s.includes("money") ||
    s.includes("cash in transit") ||
    s.includes("cit") ||
    s.includes("burglary & money") ||
    s.includes("trade credit") ||
    s.includes("credit insurance") ||
    s.includes("accounts receivable")
  );
}

/**
 * 1. Property & Material Damage Schedule Rating
 */
export function calculatePropertyDamagePremium(quoteData, regionCtx) {
  const assets = quoteData?.assets || {};
  const coverage = quoteData?.coverage || {};
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isSpecialty = isSpecialtyPolicy(pType);
  if (isSpecialty) {
    return {
      sumInsured: 0,
      buildingPremium: 0,
      equipPremium: 0,
      stockPremium: 0,
      otherPremium: 0,
      premium: 0,
      hasSprinkler: false,
    };
  }

  const family = getCommercialFamily(quoteData?.setup?.policyType || quoteData?.policyType || quoteData?.commercialCategory);

  // Non-property lines (CAR, Bonds, Marine, Workforce) do not rate property damage unless explicitly enabled
  if (family !== "property_package" && !coverage?.propertyDamage?.enabled && coverage?.propertyDamage !== true) {
    return {
      sumInsured: 0,
      buildingPremium: 0,
      equipPremium: 0,
      stockPremium: 0,
      otherPremium: 0,
      premium: 0,
      hasSprinkler: false,
    };
  }
  
  // 1. Check for granular item schedule from MultiLocationSchedule
  const propItems = safeArray(quoteData?.commercialPropertyItems || quoteData?.propertyItems || assets?.propertyItems);

  if (propItems.length > 0) {
    let buildingSumInsured = 0;
    let buildingPremium = 0;
    let equipSumInsured = 0;
    let equipPremium = 0;
    let stockSumInsured = 0;
    let stockPremium = 0;
    let otherSumInsured = 0;
    let otherPremium = 0;

    propItems.forEach((item) => {
      const cat = String(item.itemCategory || "").toLowerCase();
      // Business Interruption is rated in calculateBusinessInterruptionPremium
      if (cat === "business_interruption") return;

      const si = Number(item.sumInsured || 0);
      const rate = Number(item.ratePct || 0);
      const prem = Number(item.premium !== undefined && item.premium !== null && item.premium !== "" ? item.premium : (si * rate) / 100);

      if (cat === "building") {
        buildingSumInsured += si;
        buildingPremium += prem;
      } else if (cat === "plant_machinery" || cat === "equipment") {
        equipSumInsured += si;
        equipPremium += prem;
      } else if (cat === "stock_in_trade" || cat === "stock") {
        stockSumInsured += si;
        stockPremium += prem;
      } else {
        otherSumInsured += si;
        otherPremium += prem;
      }
    });

    const totalSI = buildingSumInsured + equipSumInsured + stockSumInsured + otherSumInsured;
    let totalPrem = Math.round(buildingPremium + equipPremium + stockPremium + otherPremium);

    const locs = safeArray(quoteData?.commercialLocations || quoteData?.locations || assets?.locations);
    const hasSprinkler = Boolean(assets.sprinkler || locs.some((l) => Number(l.hasSprinkler) === 1));

    return {
      sumInsured: totalSI,
      buildingPremium,
      equipPremium,
      stockPremium,
      otherPremium,
      premium: totalPrem,
      hasSprinkler,
    };
  }

  const buildings = Array.isArray(assets.buildings) ? assets.buildings : [];
  
  let buildingSumInsured = 0;
  let buildingPremium = 0;

  if (buildings.length > 0) {
    buildings.forEach((b) => {
      const val = Number(b.buildingValue || b.sumInsured || 0);
      buildingSumInsured += val;
      const cType = String(b.constructionType || b.construction || "").toLowerCase();
      // Tariffs: Class 1A (0.055%), Class 1B (0.085%), Class 2 (0.15%)
      let rate = 0.00055;
      if (cType.includes("1b")) rate = 0.00085;
      else if (cType.includes("2") || cType.includes("timber")) rate = 0.0015;
      buildingPremium += Math.round(val * rate);
    });
  } else if (coverage.propertyDamage?.enabled && coverage.propertyDamage?.sumInsured) {
    const val = Number(coverage.propertyDamage.sumInsured);
    buildingSumInsured = val;
    buildingPremium = Math.round(val * 0.00065);
  }

  // Contents, Equipment & Stock
  const equipVal = Number(assets.equipment?.value || 0);
  const stockVal = Number(assets.stock?.value || 0);
  const equipPremium = Math.round(equipVal * 0.0018);
  const stockPremium = Math.round(stockVal * 0.0022);

  let rawTotal = buildingPremium + equipPremium + stockPremium;

  // Fire Sprinkler credit (-10%)
  if (assets.sprinkler && rawTotal > 0) {
    rawTotal = Math.round(rawTotal * 0.90);
  }

  return {
    sumInsured: buildingSumInsured + equipVal + stockVal,
    buildingPremium,
    equipPremium,
    stockPremium,
    premium: rawTotal,
    hasSprinkler: Boolean(assets.sprinkler),
  };
}

/**
 * 2. Commercial General Liability (CGL / Public Liability) Rating
 */
export function calculateGeneralLiabilityPremium(quoteData, regionCtx) {
  const liability = quoteData?.liability || {};
  const business = quoteData?.business || {};
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isSpecialty = isSpecialtyPolicy(pType);
  if (isSpecialty) {
    return {
      glLimit: 0,
      baseLimitCharge: 0,
      turnoverCharge: 0,
      premium: 0,
    };
  }

  const family = getCommercialFamily(quoteData?.setup?.policyType || quoteData?.policyType || quoteData?.commercialCategory);

  // Workforce, Bonds, Engineering, Marine, Healthcare and MedMal policies use specialized indemnity, not generic third-party Public Liability!
  if ((family === "workforce" || family === "bonds" || family === "engineering" || family === "marine" || family === "healthcare") && !quoteData?.coverage?.publicLiability) {
    return {
      glLimit: 0,
      baseLimitCharge: 0,
      turnoverCharge: 0,
      premium: 0,
    };
  }

  // If this is a property policy and glLimit is not explicitly set, return 0
  if (!liability.glLimit && family !== "liability") {
    return {
      glLimit: 0,
      baseLimitCharge: 0,
      turnoverCharge: 0,
      premium: 0,
    };
  }

  const glLimitStr = String(liability.glLimit || "250000").replace(/[^0-9]/g, "");
  const glLimit = Number(glLimitStr) || 250000;
  const revenue = Number(business.annualRevenue || business.revenue || 0);

  // Limit Base Scale
  let baseLimitCharge = 450;
  if (glLimit >= 5000000) baseLimitCharge = 3800;
  else if (glLimit >= 2000000) baseLimitCharge = 2000;
  else if (glLimit >= 1000000) baseLimitCharge = 1200;
  else if (glLimit >= 500000) baseLimitCharge = 750;

  // Industry Hazard Rate on Revenue
  const ind = String(business.industry || business.industryType || "").toLowerCase();
  let indRate = 0.00035; // Standard Commercial / Sdn Bhd / LLC
  if (ind.includes("construct") || ind.includes("contract")) indRate = 0.0014;
  else if (ind.includes("manufactur") || ind.includes("chemical")) indRate = 0.0009;
  else if (ind.includes("hospitality") || ind.includes("f&b") || ind.includes("restaurant")) indRate = 0.0007;
  else if (ind.includes("trading") || ind.includes("wholesale") || ind.includes("retail")) indRate = 0.0005;

  const turnoverCharge = Math.round(revenue * indRate);
  const total = baseLimitCharge + turnoverCharge;

  return {
    glLimit,
    baseLimitCharge,
    turnoverCharge,
    premium: total,
  };
}

/**
 * 3. Commercial Umbrella / Excess Layer Rating
 */
export function calculateUmbrellaPremium(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isSpecialty = isSpecialtyPolicy(pType);
  const liability = quoteData?.liability || {};
  if (isSpecialty && !liability.hasUmbrella) return { limit: 0, premium: 0 };
  if (!liability.hasUmbrella) return { limit: 0, premium: 0 };

  const umbStr = String(liability.umbrellaLimit || "2M").toLowerCase().trim();
  let limit = 2000000;
  if (umbStr.includes("10m") || umbStr.includes("10000000")) limit = 10000000;
  else if (umbStr.includes("5m") || umbStr.includes("5000000")) limit = 5000000;
  else if (umbStr.includes("2m") || umbStr.includes("2000000")) limit = 2000000;
  else if (umbStr.includes("1m") || umbStr.includes("1000000")) limit = 1000000;
  else {
    const parsed = parseFloat(umbStr);
    if (!isNaN(parsed) && parsed > 0) {
      limit = parsed < 1000 ? parsed * 1000000 : parsed;
    }
  }

  // Excess layer rating formula: Base layer + rate per million
  const layerRate = 0.00038;
  const premium = Math.max(450, Math.round(limit * layerRate));

  return {
    limit,
    premium,
  };
}

/**
 * 4. Workers' Compensation (WC / WICA) & Employer's Liability (EL) Rating
 */
export function calculateWorkersCompPremium(quoteData, regionCtx) {
  const liability = quoteData?.liability || {};
  const business = quoteData?.business || {};
  const pTypeStr = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isSpecialty = isSpecialtyPolicy(pTypeStr);
  if (isSpecialty && !liability.hasWc) {
    return { headcount: 0, premium: 0 };
  }

  const isWorkforcePolicy = pTypeStr.includes("worker") || pTypeStr.includes("workmen") || pTypeStr.includes("fwcs") || pTypeStr.includes("skhppa") || pTypeStr.includes("wica") || pTypeStr.includes("employer's liability") || pTypeStr.includes("employers liability") || pTypeStr.includes("employee's compensation");
  const isForeignWorker = pTypeStr.includes("foreign") || pTypeStr.includes("fwcs") || pTypeStr.includes("skhppa");

  // 1. Check itemized multi-tier workforce schedule (Step 3)
  const wfSchedules = safeArray(quoteData?.commercialWorkforceSchedules || quoteData?.workforceSchedules)
    .filter((row) => row?.statutoryActCode !== "MED_MALPRACTICE");
  if (wfSchedules.length > 0) {
    let scheduleHeadcount = 0;
    let schedulePremium = 0;
    wfSchedules.forEach((row) => {
      scheduleHeadcount += Number(row.employeeHeadcount || row.headcount || 0);
      const rowPrem = (row.calculatedPremium != null && row.calculatedPremium !== "")
        ? Number(row.calculatedPremium)
        : (row.premium != null && row.premium !== "")
        ? Number(row.premium)
        : (Number(row.annualWageroll || 0) * Number(row.ratePct || 0) / 100);
      schedulePremium += Number(rowPrem || 0);
    });

    const statutoryLabel = isForeignWorker
      ? "Foreign Workers (FWCS / SKHPPA)"
      : pTypeStr.includes("workmen")
      ? "Workmen's Compensation (WCA)"
      : (pTypeStr.includes("employer's liability") || pTypeStr.includes("employers liability"))
      ? "Employer's Liability & Common Law"
      : (regionCtx?.name === "Singapore" ? "WICA (Work Injury Comp)" : "Workers' Comp & EL");

    const hasEL = liability.employersLiability !== false;
    const elLimitStr = String(liability.glLimit || liability.elLimit || "2000000").replace(/[^0-9]/g, "");
    const elLimit = Number(elLimitStr) || 2000000;
    // Standard Common Law EL extension charge: ~10% loading on statutory wage roll or min RM 350
    const elPremium = hasEL ? Math.max(350, Math.round(schedulePremium * 0.10)) : 0;

    if (schedulePremium > 0 || scheduleHeadcount > 0) {
      return {
        headcount: scheduleHeadcount || Number(business.employeeCount || 1),
        hasWc: true,
        hasEL,
        elLimit,
        elPremium,
        statutoryLabel,
        statutoryPremium: Math.round(schedulePremium),
        premium: Math.round(schedulePremium + elPremium),
      };
    }
  }

  const hasWc = Boolean(liability.hasWc || liability.employersLiability || isWorkforcePolicy || liability.wcOccupations?.length);
  if (!hasWc) return { headcount: 0, premium: 0 };

  const headcount = Number(business.employeeCount || business.employees || 1);
  const wcPayroll = Number(liability.wcPayroll || 0);

  let premium = 0;
  if (wcPayroll > 0) {
    // 0.45% of wageroll
    premium = Math.round(wcPayroll * 0.0045);
  } else {
    // Actuarial headcount tiering for corporate workforce
    let remaining = headcount;
    
    // Tier 1: 1 - 10 employees
    const t1 = Math.min(remaining, 10);
    premium += t1 * 45;
    remaining -= t1;

    // Tier 2: 11 - 50 employees
    if (remaining > 0) {
      const t2 = Math.min(remaining, 40);
      premium += t2 * 28;
      remaining -= t2;
    }

    // Tier 3: 51 - 250 employees
    if (remaining > 0) {
      const t3 = Math.min(remaining, 200);
      premium += t3 * 16;
      remaining -= t3;
    }

    // Tier 4: 251+ employees (Large corporate bulk)
    if (remaining > 0) {
      premium += remaining * 8.5;
    }

    premium = Math.round(premium);
  }

  const regName = regionCtx?.name || "Global";
  const statutoryLabel = isForeignWorker
    ? "Foreign Workers (FWCS / SKHPPA)"
    : pTypeStr.includes("workmen")
    ? "Workmen's Compensation (WCA)"
    : (pTypeStr.includes("employer's liability") || pTypeStr.includes("employers liability"))
    ? "Employer's Liability & Common Law"
    : regName === "Singapore"
    ? "WICA (Work Injury Comp)"
    : (regName === "United Kingdom" ? "Statutory Employers' Liability" : "Workers' Comp & EL");

  return {
    headcount,
    hasWc: true,
    hasEL: Boolean(liability.employersLiability),
    statutoryLabel,
    premium: Math.max(350, premium),
  };
}

/**
 * 5. Commercial Fleet Schedule Rating
 */
export function calculateFleetPremium(quoteData, regionCtx) {
  const assets = quoteData?.assets || {};
  const vehicles = assets.vehicles || {};
  const count = Number(vehicles.count || 0);
  const totalValue = Number(vehicles.totalValue || 0);

  if (count <= 0 || totalValue <= 0) return { count: 0, totalValue: 0, premium: 0 };

  // Base commercial fleet tariff 2.6%
  const baseRate = 0.026;
  const gross = totalValue * baseRate;

  // Fleet volume discount
  let fleetDiscount = 0;
  if (count >= 15) fleetDiscount = 0.20;
  else if (count >= 10) fleetDiscount = 0.15;
  else if (count >= 5) fleetDiscount = 0.10;

  const premium = Math.round(gross * (1 - fleetDiscount));

  return {
    count,
    totalValue,
    fleetDiscount: `${(fleetDiscount * 100).toFixed(0)}%`,
    premium: Math.max(count * 250, premium),
  };
}

/**
 * 6. Business Interruption (BI) Rating
 */
export function calculateBusinessInterruptionPremium(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isSpecialty = isSpecialtyPolicy(pType);
  if (isSpecialty) {
    return { enabled: false, sumInsured: 0, premium: 0 };
  }

  const coverage = quoteData?.coverage || {};
  const business = quoteData?.business || {};
  const assets = quoteData?.assets || {};
  const propItems = safeArray(quoteData?.commercialPropertyItems || quoteData?.propertyItems || assets?.propertyItems);

  // 1. Check if BI is explicitly defined in MultiLocationSchedule property items
  const biItem = propItems.find((i) => String(i.itemCategory || "").toLowerCase() === "business_interruption");
  if (biItem) {
    const si = Number(biItem.sumInsured || 0);
    const rate = Number(biItem.ratePct || 0);
    const prem = Number(biItem.premium !== undefined && biItem.premium !== null && biItem.premium !== "" ? biItem.premium : (si * rate) / 100);
    return {
      enabled: true,
      sumInsured: si,
      indemnityMonths: Number(biItem.biIndemnityMonths || 12),
      premium: Math.round(prem),
    };
  }

  if (!coverage.businessIncome) return { enabled: false, premium: 0 };

  const revenue = Number(business.annualRevenue || business.revenue || 0);
  if (revenue <= 0) return { enabled: true, premium: 650 };

  // BI indemnity factor: 0.075% of annual revenue
  const premium = Math.max(650, Math.round(revenue * 0.00075));
  return {
    enabled: true,
    revenue,
    premium,
  };
}

/**
 * 7. Optional Special Commercial Extensions Rating
 */
export function calculateSpecialExtensionsPremium(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isSpecialty = isSpecialtyPolicy(pType);
  if (isSpecialty) {
    return { extensions: [], premium: 0 };
  }

  const coverage = quoteData?.coverage || {};
  const extensions = [];
  let total = 0;

  const addExt = (key, label, cost) => {
    if (coverage[key]) {
      extensions.push({ key, label, cost });
      total += cost;
    }
  };

  addExt("cyberLiability", "Cyber Liability & Data Breach", 850);
  addExt("directorsOfficers", "Directors & Officers (D&O)", 1200);
  addExt("goodsInTransit", "Goods in Transit / Marine Inland", 450);
  addExt("moneyInsurance", "Money in Transit & Premises", 280);
  addExt("fidelityGuarantee", "Fidelity Guarantee / Crime", 320);
  addExt("equipmentBD", "Equipment Breakdown & Machinery", 420);
  addExt("productLiability", "Product Liability", 680);
  addExt("professionalLiab", "Professional Indemnity (PI)", 950);
  addExt("inlandMarine", "Inland Marine Schedule", 550);

  if (coverage.bondCoverage?.enabled) {
    const bAmt = Number(coverage.bondCoverage.bondAmount || 0);
    const bondCost = Math.max(500, Math.round(bAmt * 0.015));
    extensions.push({ key: "bondCoverage", label: "Contractor Surety Bond", cost: bondCost });
    total += bondCost;
  }

  return {
    extensions,
    premium: total,
  };
}

/**
 * 7b. Marine Cargo & Transit Schedule Rating
 */
export function calculateMarineCargoRating(quoteData, regionCtx) {
  const shipments = safeArray(quoteData?.commercialMarineShipments || quoteData?.marineShipments);
  if (!shipments.length) return { enabled: false, sumInsured: 0, premium: 0 };

  let totalSI = 0;
  let totalPrem = 0;

  shipments.forEach((s) => {
    const isSingle = s.shipmentType === "single_voyage";
    // For single voyage, SI is the single consignment value (limitPerConveyance)
    // For annual open cover, SI is the estimated annual turnover (fallback to limitPerConveyance)
    const val = isSingle
      ? Number(s.limitPerConveyance || s.cargoSumInsured || 0)
      : Number(s.estimatedAnnualTurnover || s.limitPerConveyance || s.cargoSumInsured || 0);

    totalSI += val;

    // Use user-defined marine rate pct if provided, or standard default
    const userRatePct = Number(s.marineRatePct);
    let ratePct = !isNaN(userRatePct) && userRatePct > 0 ? userRatePct : (isSingle ? 0.15 : 0.085);

    // Adjust rate by conveyance mode and war/strikes if not explicitly set
    const mode = String(s.conveyanceMode || "").toLowerCase();
    if (isNaN(userRatePct) || userRatePct <= 0) {
      if (mode.includes("air")) ratePct = isSingle ? 0.10 : 0.06;
      else if (mode.includes("road")) ratePct = isSingle ? 0.12 : 0.07;
      else if (mode.includes("rail")) ratePct = isSingle ? 0.11 : 0.065;
      if (s.hasWarStrikes || s.warStrikesIncluded) ratePct += 0.025;
    }

    const calculated = val * (ratePct / 100);
    const minPrem = isSingle ? 250 : 1200;
    totalPrem += val > 0 ? Math.max(minPrem, Math.round(calculated)) : 0;
  });

  if (totalSI <= 0 && totalPrem <= 0) {
    return { enabled: false, shipmentCount: 0, sumInsured: 0, premium: 0 };
  }

  return {
    enabled: true,
    shipmentCount: shipments.length,
    sumInsured: totalSI,
    premium: totalPrem,
  };
}

/**
 * 7c. Engineering & Contractors' All Risks (CAR/EAR) Rating
 */
export function calculateEngineeringRating(quoteData, regionCtx) {
  const projects = safeArray(quoteData?.commercialEngineeringProjects || quoteData?.engineeringProjects);
  if (!projects.length) return { enabled: false, sumInsured: 0, premium: 0 };

  let totalWorks = 0;
  let totalPrem = 0;

  projects.forEach((p) => {
    const worksVal = Number(p.contractWorksValue || 0);
    const plantVal = Number(p.plantMachineryValue || 0);
    const debrisVal = Number(p.removalOfDebrisLimit || 0);
    const tplVal = Number(p.thirdPartyLiabilityLimit || 0);
    if (worksVal <= 0 && plantVal <= 0 && debrisVal <= 0 && tplVal <= 0) return;
    totalWorks += (worksVal + plantVal + debrisVal);

    const prem = Math.round(worksVal * 0.0035 + plantVal * 0.0045 + tplVal * 0.0015);
    totalPrem += Math.max(1500, prem);
  });

  if (totalWorks <= 0 && totalPrem <= 0) {
    return { enabled: false, projectCount: 0, sumInsured: 0, premium: 0 };
  }

  return {
    enabled: true,
    projectCount: projects.length,
    sumInsured: totalWorks,
    premium: totalPrem,
  };
}

/**
 * 7d. Surety Bonds & Guarantee Schedule Rating
 */
export function calculateBondsRating(quoteData, regionCtx) {
  const bonds = safeArray(quoteData?.commercialBondsSchedules || quoteData?.bondsSchedules);
  if (!bonds.length) return { enabled: false, sumInsured: 0, premium: 0 };

  let totalBondSI = 0;
  let totalPrem = 0;

  bonds.forEach((b) => {
    const val = Number(
      b.guaranteeAmount ||
      b.bondAmount ||
      (Number(b.contractSum || 0) * Number(b.bondPercentage || 5) / 100) ||
      0
    );
    totalBondSI += val;
    const col = String(b.collateralType || b.collateralSecurityType || "").toLowerCase();
    let rate = 0.015;
    if (col.includes("100%")) rate = 0.008;
    else if (col.includes("50%")) rate = 0.011;
    else if (col.includes("sblc") || col.includes("bank")) rate = 0.009;
    else if (col.includes("corporate")) rate = 0.012;

    totalPrem += Math.max(450, Math.round(val * rate));
  });

  return {
    enabled: true,
    bondCount: bonds.length,
    sumInsured: totalBondSI,
    premium: totalPrem,
    collateralType: bonds[0]?.collateralType || bonds[0]?.collateralSecurityType || "Director Guarantee",
    bondType: bonds[0]?.bondType || "performance_bond",
  };
}

/**
 * 7e. Corporate Healthcare & Group Medical Benefits Rating
 */
export function calculateCorporateHealthcareRating(quoteData, regionCtx) {
  const plans = safeArray(quoteData?.commercialBenefitPlans || quoteData?.benefitPlans);
  if (!plans.length) return { enabled: false, livesCount: 0, premium: 0 };

  const liability = quoteData?.liability || {};
  let totalLives = 0;
  let totalPrem = 0;

  // Additional rider per-head rates
  let riderPerHead = 0;
  if (liability.dentalRider !== false) riderPerHead += 150;
  if (liability.opticalRider !== false) riderPerHead += 80;
  if (liability.maternityRider) riderPerHead += 250;

  plans.forEach((p) => {
    const headcount = Number(p.eligibleHeadcount || 0);
    totalLives += headcount;
    const baseRatePerMember = Number(p.annualPremiumPerMember || 0) || 1250;
    totalPrem += Math.round(headcount * (baseRatePerMember + riderPerHead));
  });

  return {
    enabled: true,
    livesCount: totalLives,
    premium: totalPrem,
  };
}

export const REGION_MEDMAL_BENCHMARKS = {
  MY: {
    currency: "MYR",
    symbol: "RM",
    rates: {
      gp: 3200,
      dentist: 4500,
      specialist: 7500,
      physician: 7500,
      surgeon: 18500,
      anaesthesiologist: 22000,
      anaesthetic: 22000,
      obgyn: 38000,
      nurse: 850,
      allied: 650,
      pharmacist: 650,
    },
    baseClinicEntity: 3500,
    extensionRiders: {
      goodSamaritan: 250,
      inquestDefense: 450,
      recordsDefense: 300,
      crossInfection: 350,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.50,
    },
  },
  SG: {
    currency: "SGD",
    symbol: "S$",
    rates: {
      gp: 3800,
      dentist: 5200,
      specialist: 8800,
      physician: 8800,
      surgeon: 24000,
      anaesthesiologist: 28000,
      anaesthetic: 28000,
      obgyn: 45000,
      nurse: 1100,
      allied: 850,
      pharmacist: 850,
    },
    baseClinicEntity: 4200,
    extensionRiders: {
      goodSamaritan: 300,
      inquestDefense: 550,
      recordsDefense: 350,
      crossInfection: 400,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.50,
    },
  },
  US: {
    currency: "USD",
    symbol: "$",
    rates: {
      gp: 9500,
      dentist: 6500,
      specialist: 14000,
      physician: 14000,
      surgeon: 42000,
      anaesthesiologist: 38000,
      anaesthetic: 38000,
      obgyn: 78000,
      nurse: 2800,
      allied: 1800,
      pharmacist: 1800,
    },
    baseClinicEntity: 8500,
    extensionRiders: {
      goodSamaritan: 650,
      inquestDefense: 1200,
      recordsDefense: 750,
      crossInfection: 850,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.65,
    },
  },
  UK: {
    currency: "GBP",
    symbol: "£",
    rates: {
      gp: 4200,
      dentist: 3800,
      specialist: 9500,
      physician: 9500,
      surgeon: 28000,
      anaesthesiologist: 26000,
      anaesthetic: 26000,
      obgyn: 48000,
      nurse: 1200,
      allied: 950,
      pharmacist: 950,
    },
    baseClinicEntity: 4500,
    extensionRiders: {
      goodSamaritan: 350,
      inquestDefense: 650,
      recordsDefense: 400,
      crossInfection: 450,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.50,
    },
  },
  UAE: {
    currency: "AED",
    symbol: "AED",
    rates: {
      gp: 11500,
      dentist: 14000,
      specialist: 24000,
      physician: 24000,
      surgeon: 58000,
      anaesthesiologist: 52000,
      anaesthetic: 52000,
      obgyn: 85000,
      nurse: 3200,
      allied: 2400,
      pharmacist: 2400,
    },
    baseClinicEntity: 12500,
    extensionRiders: {
      goodSamaritan: 950,
      inquestDefense: 1800,
      recordsDefense: 1100,
      crossInfection: 1200,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.50,
    },
  },
  IN: {
    currency: "INR",
    symbol: "₹",
    rates: {
      gp: 28000,
      dentist: 32000,
      specialist: 55000,
      physician: 55000,
      surgeon: 125000,
      anaesthesiologist: 110000,
      anaesthetic: 110000,
      obgyn: 210000,
      nurse: 8500,
      allied: 6500,
      pharmacist: 6500,
    },
    baseClinicEntity: 35000,
    extensionRiders: {
      goodSamaritan: 3500,
      inquestDefense: 6500,
      recordsDefense: 4000,
      crossInfection: 4500,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.50,
    },
  },
  PH: {
    currency: "PHP",
    symbol: "₱",
    rates: {
      gp: 38000,
      dentist: 42000,
      specialist: 75000,
      physician: 75000,
      surgeon: 165000,
      anaesthesiologist: 145000,
      anaesthetic: 145000,
      obgyn: 260000,
      nurse: 12000,
      allied: 9500,
      pharmacist: 9500,
    },
    baseClinicEntity: 45000,
    extensionRiders: {
      goodSamaritan: 4500,
      inquestDefense: 8500,
      recordsDefense: 5000,
      crossInfection: 6000,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.50,
    },
  },
  GLOBAL: {
    currency: "USD",
    symbol: "$",
    rates: {
      gp: 6500,
      dentist: 5500,
      specialist: 12500,
      physician: 12500,
      surgeon: 36000,
      anaesthesiologist: 32000,
      anaesthetic: 32000,
      obgyn: 65000,
      nurse: 2200,
      allied: 1400,
      pharmacist: 1400,
    },
    baseClinicEntity: 6000,
    extensionRiders: {
      goodSamaritan: 450,
      inquestDefense: 850,
      recordsDefense: 500,
      crossInfection: 600,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.35,
      10000000: 3.50,
    },
  },
};

/**
 * 7f. Medical Malpractice Liability Rating Engine
 */
export function calculateMedicalMalpracticeRating(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isMedMal = pType.includes("malpractice") || pType.includes("medical malpractice");
  if (!isMedMal) return { enabled: false, practitionersCount: 0, premium: 0 };

  const practitioners = safeArray(quoteData?.commercialMedicalPractitioners || quoteData?.medicalPractitioners);
  const liability = quoteData?.liability || {};
  const regCode = String(regionCtx?.code || regionCtx?.countryCode || "MY").toUpperCase();
  const benchmark = REGION_MEDMAL_BENCHMARKS[regCode] || REGION_MEDMAL_BENCHMARKS.GLOBAL;
  const symbol = benchmark.symbol || regionCtx?.currencySymbol || "$";

  let totalDoctors = 0;
  let baseRosterPremium = 0;

  if (practitioners.length > 0) {
    practitioners.forEach((doc) => {
      const count = Number(doc.headcount) || 1;
      totalDoctors += count;
      let unitPrem = Number(doc.annualPremiumPerPractitioner) || 0;
      const nameLower = String(doc.categoryName || "").toLowerCase();
      let matched = benchmark.rates.gp;
      for (const [k, rate] of Object.entries(benchmark.rates)) {
        if (nameLower.includes(k)) {
          matched = rate;
          break;
        }
      }
      if (!unitPrem || unitPrem <= 0 || (regCode !== "MY" && unitPrem < benchmark.rates.gp * 0.35)) {
        unitPrem = matched;
      }
      baseRosterPremium += Math.round(count * unitPrem);
    });
  } else {
    totalDoctors = 2;
    baseRosterPremium = benchmark.rates.gp * 2;
  }

  // Any One Claim (AOC) Limit Multiplier (Actuarial ILF)
  const glLimitStr = String(liability.glLimit || "1000000").replace(/[^0-9]/g, "");
  const limitAoc = Number(glLimitStr) || 1000000;
  let limitFactor = 1.00;
  if (regCode === "IN") {
    if (limitAoc >= 100000000) limitFactor = 3.50;
    else if (limitAoc >= 50000000) limitFactor = 2.35;
    else if (limitAoc >= 20000000) limitFactor = 1.45;
    else if (limitAoc >= 10000000) limitFactor = 1.00;
    else if (limitAoc >= 5000000) limitFactor = 0.85;
    else limitFactor = 1.00;
  } else {
    if (limitAoc >= 10000000) limitFactor = benchmark.ilf?.[10000000] || 3.50;
    else if (limitAoc >= 5000000) limitFactor = benchmark.ilf?.[5000000] || 2.35;
    else if (limitAoc >= 2000000) limitFactor = benchmark.ilf?.[2000000] || 1.45;
    else if (limitAoc >= 1000000) limitFactor = benchmark.ilf?.[1000000] || 1.00;
    else if (limitAoc >= 500000) limitFactor = benchmark.ilf?.[500000] || 0.85;
    else {
      limitFactor = 1.00;
    }
  }

  // Deductible factor
  const dedStr = String(liability.deductible || liability.deductibleAmount || "2500").toLowerCase();
  let dedFactor = 1.00;
  const dedNum = Number(dedStr.replace(/[^0-9]/g, "") || 0);
  if (dedStr.includes("nil") || dedNum === 0) dedFactor = 1.15;
  else if (dedNum >= 25000) dedFactor = 0.84;
  else if (dedNum >= 10000) dedFactor = 0.92;
  else if (dedNum >= 5000) dedFactor = 0.96;

  // Clinic Entity Vicarious Liability (Medical Establishment Defense)
  const entityVicariousLoading = Math.max(benchmark.baseClinicEntity, Math.round(baseRosterPremium * 0.30));

  // Telemedicine loading (+8%)
  const profile = quoteData?.practiceProfile || quoteData?.medicalPracticeProfile || {};
  const hasTelemed = profile.telemedicineOffered === "yes" || profile.hasTelemedicine === true || liability.telemedicineRider !== false;
  const telemedFactor = hasTelemed ? 1.08 : 1.00;

  // Extensions package loading in regional currency
  let extensionCharges = 0;
  const extCosts = benchmark.extensionRiders || { goodSamaritan: 250, inquestDefense: 450, recordsDefense: 300, crossInfection: 350 };
  if (liability.goodSamaritan !== false) extensionCharges += extCosts.goodSamaritan;
  if (liability.inquestDefense !== false) extensionCharges += extCosts.inquestDefense;
  if (liability.recordsDefense !== false) extensionCharges += extCosts.recordsDefense;
  if (liability.crossInfection !== false) extensionCharges += extCosts.crossInfection;

  // Total Market MedMal Rating
  const rosterNet = Math.round(baseRosterPremium * limitFactor * dedFactor * telemedFactor);
  const entityNet = Math.round(entityVicariousLoading * limitFactor * 0.85);
  const totalMalpracticePremium = Math.round(rosterNet + entityNet + extensionCharges);
  const aggregateLimit = Number(String(liability.aggregateLimit || limitAoc * 2).replace(/[^0-9]/g, "")) || (limitAoc * 2);

  return {
    enabled: true,
    practitionersCount: totalDoctors,
    limitAoc,
    aggregateLimit,
    retroactiveDate: liability.retroactiveDate || quoteData?.business?.effectiveDate || "Inception",
    premium: Math.max(Math.round(benchmark.rates.gp * 0.8), totalMalpracticePremium),
    baseRosterPremium,
    entityVicariousLoading,
    limitFactor,
    deductibleText: dedStr.includes("nil") || dedNum === 0 ? "Nil" : `${symbol}${dedNum.toLocaleString()}`,
  };
}

export const REGION_PI_BENCHMARKS = {
  MY: {
    currency: "MYR",
    symbol: "RM",
    rates: {
      it: 0.0065, tech: 0.0065, software: 0.0065, cyber: 0.0075, saas: 0.0065,
      management: 0.0035, consulting: 0.0035, hr: 0.0030, marketing: 0.0030,
      accounting: 0.0050, audit: 0.0055, tax: 0.0050,
      legal: 0.0095, law: 0.0095, advocate: 0.0095, solicitor: 0.0095,
      engineering: 0.0135, civil: 0.0145, structural: 0.0150, mep: 0.0125,
      architect: 0.0120, design: 0.0085,
      real_estate: 0.0055, valuation: 0.0060, survey: 0.0080, qs: 0.0075, quantity: 0.0075,
      financial: 0.0110, investment: 0.0115, environmental: 0.0060,
    },
    minBasePremium: 3500,
    extensionRiders: {
      lossOfDocuments: 350,
      defamation: 450,
      ipInfringement: 650,
      confidentiality: 400,
      dishonesty: 550,
      inquiryDefense: 500,
      mitigationCosts: 450,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.40,
      5000000: 2.20,
      10000000: 3.30,
    },
  },
  SG: {
    currency: "SGD",
    symbol: "S$",
    rates: {
      it: 0.0065, tech: 0.0065, software: 0.0065, cyber: 0.0075, saas: 0.0065,
      management: 0.0035, consulting: 0.0035, hr: 0.0030, marketing: 0.0030,
      accounting: 0.0050, audit: 0.0055, tax: 0.0050,
      legal: 0.0095, law: 0.0095, advocate: 0.0095, solicitor: 0.0095,
      engineering: 0.0135, civil: 0.0145, structural: 0.0150, mep: 0.0125,
      architect: 0.0120, design: 0.0085,
      real_estate: 0.0055, valuation: 0.0060, survey: 0.0080, qs: 0.0075, quantity: 0.0075,
      financial: 0.0110, investment: 0.0115, environmental: 0.0060,
    },
    minBasePremium: 4200,
    extensionRiders: {
      lossOfDocuments: 400,
      defamation: 550,
      ipInfringement: 750,
      confidentiality: 450,
      dishonesty: 650,
      inquiryDefense: 600,
      mitigationCosts: 500,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.40,
      5000000: 2.20,
      10000000: 3.30,
    },
  },
  US: {
    currency: "USD",
    symbol: "$",
    rates: {
      it: 0.0085, tech: 0.0085, software: 0.0085, cyber: 0.0095, saas: 0.0085,
      management: 0.0045, consulting: 0.0045, hr: 0.0040, marketing: 0.0040,
      accounting: 0.0065, audit: 0.0075, tax: 0.0065,
      legal: 0.0125, law: 0.0125, advocate: 0.0125, solicitor: 0.0125,
      engineering: 0.0165, civil: 0.0175, structural: 0.0185, mep: 0.0150,
      architect: 0.0150, design: 0.0110,
      real_estate: 0.0075, valuation: 0.0080, survey: 0.0095, qs: 0.0090, quantity: 0.0090,
      financial: 0.0145, investment: 0.0155, environmental: 0.0080,
    },
    minBasePremium: 8500,
    extensionRiders: {
      lossOfDocuments: 850,
      defamation: 1200,
      ipInfringement: 1600,
      confidentiality: 950,
      dishonesty: 1400,
      inquiryDefense: 1300,
      mitigationCosts: 1100,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.45,
      5000000: 2.30,
      10000000: 3.50,
    },
  },
  UK: {
    currency: "GBP",
    symbol: "£",
    rates: {
      it: 0.0060, tech: 0.0060, software: 0.0060, cyber: 0.0070, saas: 0.0060,
      management: 0.0032, consulting: 0.0032, hr: 0.0028, marketing: 0.0028,
      accounting: 0.0048, audit: 0.0052, tax: 0.0048,
      legal: 0.0098, law: 0.0098, advocate: 0.0098, solicitor: 0.0098,
      engineering: 0.0130, civil: 0.0140, structural: 0.0145, mep: 0.0120,
      architect: 0.0115, design: 0.0080,
      real_estate: 0.0052, valuation: 0.0058, survey: 0.0075, qs: 0.0070, quantity: 0.0070,
      financial: 0.0105, investment: 0.0110, environmental: 0.0058,
    },
    minBasePremium: 3800,
    extensionRiders: {
      lossOfDocuments: 450,
      defamation: 600,
      ipInfringement: 850,
      confidentiality: 500,
      dishonesty: 700,
      inquiryDefense: 650,
      mitigationCosts: 550,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.40,
      5000000: 2.20,
      10000000: 3.30,
    },
  },
  UAE: {
    currency: "AED",
    symbol: "AED",
    rates: {
      it: 0.0070, tech: 0.0070, software: 0.0070, cyber: 0.0080, saas: 0.0070,
      management: 0.0038, consulting: 0.0038, hr: 0.0032, marketing: 0.0032,
      accounting: 0.0055, audit: 0.0060, tax: 0.0055,
      legal: 0.0105, law: 0.0105, advocate: 0.0105, solicitor: 0.0105,
      engineering: 0.0145, civil: 0.0155, structural: 0.0160, mep: 0.0135,
      architect: 0.0130, design: 0.0095,
      real_estate: 0.0060, valuation: 0.0065, survey: 0.0085, qs: 0.0080, quantity: 0.0080,
      financial: 0.0118, investment: 0.0125, environmental: 0.0065,
    },
    minBasePremium: 12500,
    extensionRiders: {
      lossOfDocuments: 1200,
      defamation: 1600,
      ipInfringement: 2200,
      confidentiality: 1400,
      dishonesty: 1800,
      inquiryDefense: 1700,
      mitigationCosts: 1500,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.40,
      5000000: 2.20,
      10000000: 3.30,
    },
  },
  IN: {
    currency: "INR",
    symbol: "₹",
    rates: {
      it: 0.0060, tech: 0.0060, software: 0.0060, cyber: 0.0070, saas: 0.0060,
      management: 0.0030, consulting: 0.0030, hr: 0.0028, marketing: 0.0028,
      accounting: 0.0048, audit: 0.0052, tax: 0.0048,
      legal: 0.0095, law: 0.0095, advocate: 0.0095, solicitor: 0.0095,
      engineering: 0.0130, civil: 0.0140, structural: 0.0145, mep: 0.0120,
      architect: 0.0115, design: 0.0080,
      real_estate: 0.0050, valuation: 0.0055, survey: 0.0075, qs: 0.0070, quantity: 0.0070,
      financial: 0.0105, investment: 0.0110, environmental: 0.0058,
    },
    minBasePremium: 45000,
    extensionRiders: {
      lossOfDocuments: 4500,
      defamation: 6500,
      ipInfringement: 9500,
      confidentiality: 5500,
      dishonesty: 7500,
      inquiryDefense: 7000,
      mitigationCosts: 6000,
    },
    ilf: {
      5000000: 0.85,
      10000000: 1.00,
      20000000: 1.40,
      50000000: 2.20,
      100000000: 3.30,
    },
  },
  PH: {
    currency: "PHP",
    symbol: "₱",
    rates: {
      it: 0.0065, tech: 0.0065, software: 0.0065, cyber: 0.0075, saas: 0.0065,
      management: 0.0035, consulting: 0.0035, hr: 0.0030, marketing: 0.0030,
      accounting: 0.0050, audit: 0.0055, tax: 0.0050,
      legal: 0.0095, law: 0.0095, advocate: 0.0095, solicitor: 0.0095,
      engineering: 0.0135, civil: 0.0145, structural: 0.0150, mep: 0.0125,
      architect: 0.0120, design: 0.0085,
      real_estate: 0.0055, valuation: 0.0060, survey: 0.0080, qs: 0.0075, quantity: 0.0075,
      financial: 0.0110, investment: 0.0115, environmental: 0.0060,
    },
    minBasePremium: 55000,
    extensionRiders: {
      lossOfDocuments: 5500,
      defamation: 7500,
      ipInfringement: 11000,
      confidentiality: 6500,
      dishonesty: 9000,
      inquiryDefense: 8500,
      mitigationCosts: 7000,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.40,
      5000000: 2.20,
      10000000: 3.30,
    },
  },
  GLOBAL: {
    currency: "USD",
    symbol: "$",
    rates: {
      it: 0.0070, tech: 0.0070, software: 0.0070, cyber: 0.0080, saas: 0.0070,
      management: 0.0038, consulting: 0.0038, hr: 0.0032, marketing: 0.0032,
      accounting: 0.0055, audit: 0.0060, tax: 0.0055,
      legal: 0.0105, law: 0.0105, advocate: 0.0105, solicitor: 0.0105,
      engineering: 0.0145, civil: 0.0155, structural: 0.0160, mep: 0.0135,
      architect: 0.0130, design: 0.0095,
      real_estate: 0.0060, valuation: 0.0065, survey: 0.0085, qs: 0.0080, quantity: 0.0080,
      financial: 0.0118, investment: 0.0125, environmental: 0.0065,
    },
    minBasePremium: 6500,
    extensionRiders: {
      lossOfDocuments: 650,
      defamation: 900,
      ipInfringement: 1250,
      confidentiality: 750,
      dishonesty: 1050,
      inquiryDefense: 1000,
      mitigationCosts: 850,
    },
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.40,
      5000000: 2.20,
      10000000: 3.30,
    },
  },
};

/**
 * 7g. Professional Indemnity (PI / E&O) Rating Engine
 */
export function calculateProfessionalIndemnityRating(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isPI = pType.includes("professional indemnity") || pType.includes("errors & omissions") || pType.includes("e&o") || pType.includes("professional liability");
  if (!isPI) return { enabled: false, premium: 0 };

  const regCode = String(regionCtx?.code || regionCtx?.countryCode || "MY").toUpperCase();
  const benchmark = REGION_PI_BENCHMARKS[regCode] || REGION_PI_BENCHMARKS.GLOBAL;
  const symbol = benchmark.symbol || regionCtx?.currencySymbol || "$";

  const practice = quoteData?.commercialProfessionalPractice || quoteData?.professionalPractice || quoteData?.practiceProfile || {};
  const liability = quoteData?.liability || {};
  const business = quoteData?.business || {};

  const rawTurnover = Number(practice.annualFeeTurnover || business.annualRevenue || 500000);
  const turnover = rawTurnover > 0 ? rawTurnover : 500000;

  const disciplineStr = String(practice.discipline || business.industry || "IT & Software Development").toLowerCase();
  let baseRate = 0.0065;
  for (const [key, rate] of Object.entries(benchmark.rates)) {
    if (disciplineStr.includes(key)) {
      baseRate = rate;
      break;
    }
  }

  const baseFeePremium = Math.round(turnover * baseRate);

  const glLimitStr = String(liability.glLimit || liability.piLimit || "2000000").replace(/[^0-9]/g, "");
  const limitAoc = Number(glLimitStr) || 2000000;
  let limitFactor = 1.40;

  if (regCode === "IN") {
    if (limitAoc >= 100000000) limitFactor = 3.30;
    else if (limitAoc >= 50000000) limitFactor = 2.20;
    else if (limitAoc >= 20000000) limitFactor = 1.40;
    else if (limitAoc >= 10000000) limitFactor = 1.00;
    else if (limitAoc >= 5000000) limitFactor = 0.85;
    else limitFactor = 1.00;
  } else {
    if (limitAoc >= 10000000) limitFactor = benchmark.ilf?.[10000000] || 3.30;
    else if (limitAoc >= 5000000) limitFactor = benchmark.ilf?.[5000000] || 2.20;
    else if (limitAoc >= 2000000) limitFactor = benchmark.ilf?.[2000000] || 1.40;
    else if (limitAoc >= 1000000) limitFactor = benchmark.ilf?.[1000000] || 1.00;
    else if (limitAoc >= 500000) limitFactor = benchmark.ilf?.[500000] || 0.85;
    else limitFactor = 1.00;
  }

  const usExposure = Number(practice.usExposurePct || 0);
  let usLoading = 1.00;
  if (usExposure > 0) {
    usLoading += (usExposure / 100) * 0.75;
  }

  const subPct = Number(practice.subcontractorPct || 0);
  let subLoading = 1.00;
  if (subPct >= 30) subLoading = 1.12;
  else if (subPct >= 15) subLoading = 1.06;

  const dedStr = String(liability.deductible || liability.deductibleAmount || "2500").toLowerCase();
  const dedNum = Number(dedStr.replace(/[^0-9]/g, "") || 0);
  let dedFactor = 1.00;
  if (dedStr.includes("nil") || dedNum === 0) dedFactor = 1.15;
  else if (dedNum >= 25000) dedFactor = 0.85;
  else if (dedNum >= 10000) dedFactor = 0.92;
  else if (dedNum >= 5000) dedFactor = 0.96;

  let extensionCharges = 0;
  const extCosts = benchmark.extensionRiders || {};
  if (liability.lossOfDocuments !== false) extensionCharges += (extCosts.lossOfDocuments || 350);
  if (liability.defamationDefense !== false && liability.defamation !== false) extensionCharges += (extCosts.defamation || 450);
  if (liability.ipInfringement !== false) extensionCharges += (extCosts.ipInfringement || 650);
  if (liability.confidentialityDefense !== false && liability.confidentiality !== false) extensionCharges += (extCosts.confidentiality || 400);
  if (liability.dishonestyDefense !== false && liability.dishonesty !== false) extensionCharges += (extCosts.dishonesty || 550);
  if (liability.inquestDefense !== false && liability.inquiryDefense !== false) extensionCharges += (extCosts.inquiryDefense || 500);

  const ratedCore = Math.round(baseFeePremium * limitFactor * usLoading * subLoading * dedFactor);
  const totalPIPremium = Math.max(benchmark.minBasePremium, ratedCore + extensionCharges);
  const aggregateLimit = Number(String(liability.aggregateLimit || limitAoc * 2).replace(/[^0-9]/g, "")) || (limitAoc * 2);

  return {
    enabled: true,
    discipline: practice.discipline || "IT & Software Consultancy",
    turnover,
    limitAoc,
    aggregateLimit,
    retroactiveDate: liability.retroactiveDate || quoteData?.business?.effectiveDate || "Inception",
    premium: totalPIPremium,
    baseFeePremium,
    limitFactor,
    deductibleText: dedStr.includes("nil") || dedNum === 0 ? "Nil" : `${symbol}${dedNum.toLocaleString()}`,
  };
}

/**
 * 7h. Directors & Officers (D&O / Management Liability) Rating Benchmarks by Region
 */
export const REGION_DO_BENCHMARKS = {
  MY: {
    currency: "MYR",
    symbol: "RM",
    minBasePremium: 3800,
    baseLimit1M: 4200,
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.35,
      5000000: 1.95,
      10000000: 2.80,
    },
    extensions: {
      officialInvestigation: 600,
      eplExtension: 1200,
      crisisManagement: 450,
      corporateManslaughter: 500,
      extraditionDefense: 400,
      pollutionDefense: 450,
    },
  },
  SG: {
    currency: "SGD",
    symbol: "S$",
    minBasePremium: 2800,
    baseLimit1M: 3200,
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.35,
      5000000: 1.95,
      10000000: 2.80,
    },
    extensions: {
      officialInvestigation: 500,
      eplExtension: 950,
      crisisManagement: 400,
      corporateManslaughter: 450,
      extraditionDefense: 350,
      pollutionDefense: 400,
    },
  },
  US: {
    currency: "USD",
    symbol: "$",
    minBasePremium: 3500,
    baseLimit1M: 4500,
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.38,
      5000000: 2.05,
      10000000: 2.95,
    },
    extensions: {
      officialInvestigation: 750,
      eplExtension: 1400,
      crisisManagement: 600,
      corporateManslaughter: 650,
      extraditionDefense: 500,
      pollutionDefense: 550,
    },
  },
  UK: {
    currency: "GBP",
    symbol: "£",
    minBasePremium: 2200,
    baseLimit1M: 2600,
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.35,
      5000000: 1.95,
      10000000: 2.80,
    },
    extensions: {
      officialInvestigation: 400,
      eplExtension: 850,
      crisisManagement: 350,
      corporateManslaughter: 400,
      extraditionDefense: 300,
      pollutionDefense: 350,
    },
  },
  UAE: {
    currency: "AED",
    symbol: "AED",
    minBasePremium: 7500,
    baseLimit1M: 9500,
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.35,
      5000000: 1.95,
      10000000: 2.80,
    },
    extensions: {
      officialInvestigation: 1200,
      eplExtension: 2400,
      crisisManagement: 950,
      corporateManslaughter: 1100,
      extraditionDefense: 850,
      pollutionDefense: 950,
    },
  },
  IN: {
    currency: "INR",
    symbol: "₹",
    minBasePremium: 55000,
    baseLimit1M: 70000,
    ilf: {
      5000000: 0.85,
      10000000: 1.00,
      20000000: 1.35,
      50000000: 1.95,
      100000000: 2.80,
    },
    extensions: {
      officialInvestigation: 10000,
      eplExtension: 20000,
      crisisManagement: 8000,
      corporateManslaughter: 9000,
      extraditionDefense: 7500,
      pollutionDefense: 8000,
    },
  },
  PH: {
    currency: "PHP",
    symbol: "₱",
    minBasePremium: 65000,
    baseLimit1M: 80000,
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.35,
      5000000: 1.95,
      10000000: 2.80,
    },
    extensions: {
      officialInvestigation: 12000,
      eplExtension: 24000,
      crisisManagement: 9000,
      corporateManslaughter: 10000,
      extraditionDefense: 8000,
      pollutionDefense: 9000,
    },
  },
  GLOBAL: {
    currency: "USD",
    symbol: "$",
    minBasePremium: 3500,
    baseLimit1M: 4200,
    ilf: {
      500000: 0.85,
      1000000: 1.00,
      2000000: 1.35,
      5000000: 1.95,
      10000000: 2.80,
    },
    extensions: {
      officialInvestigation: 650,
      eplExtension: 1250,
      crisisManagement: 500,
      corporateManslaughter: 550,
      extraditionDefense: 450,
      pollutionDefense: 500,
    },
  },
};

/**
 * 7i. Directors & Officers (D&O / Management Liability) Rating Engine
 */
export function calculateDirectorsOfficersRating(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isDO = pType.includes("directors & officers") || pType.includes("d&o") || pType.includes("directors and officers") || pType.includes("management liability");
  if (!isDO) return { enabled: false, premium: 0 };

  const regCode = String(regionCtx?.code || regionCtx?.countryCode || "MY").toUpperCase();
  const benchmark = REGION_DO_BENCHMARKS[regCode] || REGION_DO_BENCHMARKS.GLOBAL;
  const symbol = benchmark.symbol || regionCtx?.currencySymbol || "$";

  const doData = quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers || {};
  const liability = quoteData?.liability || {};
  const business = quoteData?.business || {};

  const totalAssets = Number(doData.totalAssets || 0);
  const rawRev = Number(doData.annualRevenue || business.annualRevenue || 1000000);
  const annualRevenue = rawRev > 0 ? rawRev : 1000000;

  // Asset / Financial scale factor
  const financialScaleBase = Math.max(totalAssets, annualRevenue, 1000000);
  const divisor = regCode === "IN" ? 10000000 : 1000000;
  const scaleFactor = Math.min(3.5, Math.pow(Math.max(financialScaleBase, divisor) / divisor, 0.18));

  // Entity structure multiplier
  const structStr = String(doData.companyStructure || "").toLowerCase();
  let structureFactor = 1.00;
  if (structStr.includes("public listed") || structStr.includes("bursa") || structStr.includes("sgx") || structStr.includes("nyse")) {
    structureFactor = 2.50;
  } else if (structStr.includes("venture-backed") || structStr.includes("pre-ipo")) {
    structureFactor = 1.45;
  } else if (structStr.includes("holding company") || structStr.includes("conglomerate")) {
    structureFactor = 1.25;
  } else if (structStr.includes("non-profit") || structStr.includes("charity") || structStr.includes("ngo")) {
    structureFactor = 0.70;
  }

  // Solvency multiplier
  const solvStr = String(doData.solvencyStatus || "").toLowerCase();
  let solvencyFactor = 1.00;
  if (solvStr.includes("debt restructuring") || solvStr.includes("turnaround")) {
    solvencyFactor = 1.65;
  } else if (solvStr.includes("pre-revenue") || solvStr.includes("funded development")) {
    solvencyFactor = 1.25;
  } else if (solvStr.includes("reinvestment") || solvStr.includes("break-even")) {
    solvencyFactor = 1.10;
  }

  // M&A multiplier
  const maStr = String(doData.maActivity || "").toLowerCase();
  let maFactor = 1.00;
  if (maStr.includes("ipo") || maStr.includes("spin-off")) {
    maFactor = 1.50;
  } else if (maStr.includes("active mergers") || maStr.includes("acquisition")) {
    maFactor = 1.25;
  } else if (maStr.includes("private placement") || maStr.includes("debt financing")) {
    maFactor = 1.12;
  }

  // Board roster count loading
  const roster = safeArray(doData.boardRoster);
  const boardCount = roster.length > 0 ? roster.length : 4;
  const boardLoading = boardCount > 5 ? Math.min(1.35, 1.00 + (boardCount - 5) * 0.03) : 1.00;

  // US Securities exposure loading
  const usExposure = Number(doData.usSecuritiesExposurePct || 0);
  const usLoading = usExposure > 0 ? 1.00 + (usExposure / 100) * 1.25 : 1.00;

  // Increased Limit Factor (ILF)
  const glLimitStr = String(liability.glLimit || liability.doLimit || "2000000").replace(/[^0-9]/g, "");
  const limitAoc = Number(glLimitStr) || 2000000;
  let limitFactor = 1.35;

  if (regCode === "IN") {
    if (limitAoc >= 100000000) limitFactor = 2.80;
    else if (limitAoc >= 50000000) limitFactor = 1.95;
    else if (limitAoc >= 20000000) limitFactor = 1.35;
    else if (limitAoc >= 10000000) limitFactor = 1.00;
    else if (limitAoc >= 5000000) limitFactor = 0.85;
    else limitFactor = 1.00;
  } else {
    if (limitAoc >= 10000000) limitFactor = benchmark.ilf?.[10000000] || 2.80;
    else if (limitAoc >= 5000000) limitFactor = benchmark.ilf?.[5000000] || 1.95;
    else if (limitAoc >= 2000000) limitFactor = benchmark.ilf?.[2000000] || 1.35;
    else if (limitAoc >= 1000000) limitFactor = benchmark.ilf?.[1000000] || 1.00;
    else if (limitAoc >= 500000) limitFactor = benchmark.ilf?.[500000] || 0.85;
    else limitFactor = 1.00;
  }

  // Deductible factor (Side B / Side C retention)
  const dedStr = String(liability.deductible || liability.deductibleAmount || "2500").toLowerCase();
  const dedNum = Number(dedStr.replace(/[^0-9]/g, "") || 0);
  let dedFactor = 1.00;
  if (dedStr.includes("nil") || dedNum === 0) dedFactor = 1.15;
  else if (dedNum >= 25000) dedFactor = 0.85;
  else if (dedNum >= 10000) dedFactor = 0.92;
  else if (dedNum >= 5000) dedFactor = 0.96;

  // Extension riders
  let extensionCharges = 0;
  const extCosts = benchmark.extensions || {};
  if (liability.officialInvestigation !== false) extensionCharges += (extCosts.officialInvestigation || 600);
  if (liability.eplExtension !== false) extensionCharges += (extCosts.eplExtension || 1200);
  if (liability.crisisManagement !== false) extensionCharges += (extCosts.crisisManagement || 450);
  if (liability.corporateManslaughter !== false) extensionCharges += (extCosts.corporateManslaughter || 500);
  if (liability.extraditionDefense !== false) extensionCharges += (extCosts.extraditionDefense || 400);
  if (liability.pollutionDefense !== false) extensionCharges += (extCosts.pollutionDefense || 450);

  const ratedCore = Math.round(
    benchmark.baseLimit1M *
    scaleFactor *
    structureFactor *
    solvencyFactor *
    maFactor *
    boardLoading *
    limitFactor *
    usLoading *
    dedFactor
  );

  const totalDOPremium = Math.max(benchmark.minBasePremium, ratedCore + extensionCharges);
  const aggregateLimit = Number(String(liability.aggregateLimit || limitAoc).replace(/[^0-9]/g, "")) || limitAoc;

  return {
    enabled: true,
    companyStructure: doData.companyStructure || "Private Limited Company (Sdn Bhd / Ltd / LLC)",
    boardCount,
    totalAssets,
    annualRevenue,
    limitAoc,
    aggregateLimit,
    retroactiveDate: liability.retroactiveDate || quoteData?.business?.effectiveDate || "Inception",
    premium: totalDOPremium,
    ratedCore,
    scaleFactor,
    structureFactor,
    limitFactor,
    deductibleText: dedStr.includes("nil") || dedNum === 0 ? "Nil (Side A)" : `${symbol}${dedNum.toLocaleString()} (Side B/C)`,
  };
}

/**
 * 7j. Money Insurance (Cash-in-Transit & Safe Custody) Rating Benchmarks by Region
 */
export const REGION_MONEY_BENCHMARKS = {
  MY: {
    currency: "MYR",
    symbol: "RM",
    transitRate: 0.0014,        // 1.40‰ of EAC
    safeRate: 0.0030,           // 3.00‰ of Safe SI
    tillRate: 0.0035,           // 3.50‰ of Open Till SI
    outsideSafeRate: 0.0050,    // 5.00‰
    residenceRate: 0.0040,      // 4.00‰
    damageToSafeRate: 0.0080,   // 8.00‰
    paAssaultPerLife: 60,       // RM 60 / custodian life
    minBasePremium: 450,
    defaultDeductible: 250,
  },
  SG: {
    currency: "SGD",
    symbol: "S$",
    transitRate: 0.0011,
    safeRate: 0.0022,
    tillRate: 0.0026,
    outsideSafeRate: 0.0040,
    residenceRate: 0.0035,
    damageToSafeRate: 0.0070,
    paAssaultPerLife: 45,
    minBasePremium: 350,
    defaultDeductible: 250,
  },
  US: {
    currency: "USD",
    symbol: "$",
    transitRate: 0.0016,
    safeRate: 0.0032,
    tillRate: 0.0038,
    outsideSafeRate: 0.0055,
    residenceRate: 0.0045,
    damageToSafeRate: 0.0085,
    paAssaultPerLife: 65,
    minBasePremium: 500,
    defaultDeductible: 500,
  },
  UK: {
    currency: "GBP",
    symbol: "£",
    transitRate: 0.0009,
    safeRate: 0.0020,
    tillRate: 0.0024,
    outsideSafeRate: 0.0035,
    residenceRate: 0.0030,
    damageToSafeRate: 0.0060,
    paAssaultPerLife: 40,
    minBasePremium: 250,
    defaultDeductible: 200,
  },
  UAE: {
    currency: "AED",
    symbol: "AED",
    transitRate: 0.0015,
    safeRate: 0.0030,
    tillRate: 0.0035,
    outsideSafeRate: 0.0050,
    residenceRate: 0.0040,
    damageToSafeRate: 0.0080,
    paAssaultPerLife: 160,
    minBasePremium: 1200,
    defaultDeductible: 1000,
  },
  IN: {
    currency: "INR",
    symbol: "₹",
    transitRate: 0.0022,
    safeRate: 0.0040,
    tillRate: 0.0045,
    outsideSafeRate: 0.0065,
    residenceRate: 0.0050,
    damageToSafeRate: 0.0100,
    paAssaultPerLife: 350,
    minBasePremium: 4500,
    defaultDeductible: 2500,
  },
  PH: {
    currency: "PHP",
    symbol: "₱",
    transitRate: 0.0024,
    safeRate: 0.0042,
    tillRate: 0.0048,
    outsideSafeRate: 0.0070,
    residenceRate: 0.0055,
    damageToSafeRate: 0.0110,
    paAssaultPerLife: 650,
    minBasePremium: 8500,
    defaultDeductible: 5000,
  },
  GLOBAL: {
    currency: "USD",
    symbol: "$",
    transitRate: 0.0013,
    safeRate: 0.0028,
    tillRate: 0.0032,
    outsideSafeRate: 0.0045,
    residenceRate: 0.0040,
    damageToSafeRate: 0.0075,
    paAssaultPerLife: 55,
    minBasePremium: 400,
    defaultDeductible: 300,
  },
};

/**
 * 7j. Money Insurance (Cash-in-Transit & Safe Custody) Rating Engine
 */
export function calculateMoneyInsuranceRating(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isMoney = pType.includes("money") || pType.includes("cash in transit") || pType.includes("cit") || pType.includes("burglary & money");
  if (!isMoney) return { enabled: false, premium: 0 };

  const regCode = String(regionCtx?.code || regionCtx?.countryCode || "MY").toUpperCase();
  const benchmark = REGION_MONEY_BENCHMARKS[regCode] || REGION_MONEY_BENCHMARKS.GLOBAL;
  const symbol = benchmark.symbol || regionCtx?.currencySymbol || "RM";

  const moneyData = quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || {};
  const liability = quoteData?.liability || {};

  // 1. Transit components
  const eac = Number(String(moneyData.estimatedAnnualCarrying || "1200000").replace(/[^0-9.]/g, "")) || 0;
  const transitLimit = Number(String(moneyData.transitLimitAot || "50000").replace(/[^0-9.]/g, "")) || 0;
  
  // Escort multiplier
  const escortType = String(moneyData.transitEscortType || moneyData.escortProtocol || "employees_2").toLowerCase();
  let escortMultiplier = 1.00;
  if (escortType.includes("armored") || escortType.includes("carrier")) escortMultiplier = 0.75;
  else if (escortType.includes("armed")) escortMultiplier = 0.85;
  else if (escortType.includes("3") || escortType.includes("plus")) escortMultiplier = 0.95;
  else if (escortType.includes("1") || escortType.includes("single")) escortMultiplier = 1.25;

  const transitPrem = Math.round(eac * benchmark.transitRate * escortMultiplier);

  // 2. Safe & Premises components
  const safeLimit = Number(String(moneyData.safeLimitOutsideHours || "50000").replace(/[^0-9.]/g, "")) || 0;
  const safeClass = String(moneyData.safeClassification || moneyData.safeBurglaryRating || "class_1").toLowerCase();
  let safeClassMultiplier = 1.00;
  if (safeClass.includes("strongroom") || safeClass.includes("vault")) safeClassMultiplier = 0.70;
  else if (safeClass.includes("class_1") || safeClass.includes("tested")) safeClassMultiplier = 0.85;
  else if (safeClass.includes("cash_box") || safeClass.includes("cabinet")) safeClassMultiplier = 1.40;

  const safePrem = Math.round(safeLimit * benchmark.safeRate * safeClassMultiplier);

  const tillLimit = Number(String(moneyData.openTillLimitBusinessHours || moneyData.tillLimitBusinessHours || moneyData.tillCounterLimitWorkingHours || "20000").replace(/[^0-9.]/g, "")) || 0;
  const tillPrem = Math.round(tillLimit * benchmark.tillRate);

  const outsideSafeLimit = Number(String(moneyData.outsideSafeLimit || moneyData.outsideSafeLockedDrawer || moneyData.lockedDrawersLimitOutsideHours || "2500").replace(/[^0-9.]/g, "")) || 0;
  const outsideSafePrem = Math.round(outsideSafeLimit * benchmark.outsideSafeRate);

  const residenceLimit = Number(String(moneyData.privateResidenceLimit || moneyData.custodyPrivateResidence || moneyData.custodyPrivateResidenceLimit || "5000").replace(/[^0-9.]/g, "")) || 0;
  const residencePrem = Math.round(residenceLimit * benchmark.residenceRate);

  const safeDamageLimit = Number(String(moneyData.damageToSafeLimit || "10000").replace(/[^0-9.]/g, "")) || 0;
  const safeDamagePrem = Math.round(safeDamageLimit * benchmark.damageToSafeRate);

  const paHeadcount = Number(String(moneyData.paAssaultHeadcount || moneyData.cashierHeadcount || moneyData.insuredHeadcount || "4").replace(/[^0-9]/g, "")) || 0;
  const paAssaultPrem = Math.round(paHeadcount * benchmark.paAssaultPerLife);

  // Deductible factor
  const dedStr = String(liability.deductible || liability.deductibleAmount || benchmark.defaultDeductible).toLowerCase();
  const dedNum = Number(dedStr.replace(/[^0-9]/g, "") || benchmark.defaultDeductible);
  let dedFactor = 1.00;
  if (dedStr.includes("nil") || dedNum === 0) dedFactor = 1.15;
  else if (dedNum >= benchmark.defaultDeductible * 4) dedFactor = 0.85;
  else if (dedNum >= benchmark.defaultDeductible * 2) dedFactor = 0.92;

  const rawSum = transitPrem + safePrem + tillPrem + outsideSafePrem + residencePrem + safeDamagePrem + paAssaultPrem;
  const totalMoneyPremium = Math.max(benchmark.minBasePremium, Math.round(rawSum * dedFactor));

  return {
    enabled: true,
    premium: totalMoneyPremium,
    eac,
    transitLimit,
    safeLimit,
    tillLimit,
    escortType,
    safeClass,
    transitPrem,
    safePrem,
    tillPrem,
    paAssaultPrem,
    paHeadcount,
    deductibleText: dedStr.includes("nil") || dedNum === 0 ? "Nil Excess" : `${symbol}${dedNum.toLocaleString()}`,
  };
}

export const REGION_CREDIT_BENCHMARKS = {
  MY: {
    currency: "MYR",
    symbol: "RM",
    baseRate: 0.0022,
    minBasePremium: 6000,
    defaultAAD: 25000,
    defaultNQL: 5000,
    defaultDCL: 50000,
    exportLoadingRate: 0.25,
    politicalRiskRate: 0.0006,
    preShipmentLoading: 0.08,
  },
  SG: {
    currency: "SGD",
    symbol: "S$",
    baseRate: 0.0019,
    minBasePremium: 3500,
    defaultAAD: 15000,
    defaultNQL: 2500,
    defaultDCL: 50000,
    exportLoadingRate: 0.20,
    politicalRiskRate: 0.0005,
    preShipmentLoading: 0.08,
  },
  US: {
    currency: "USD",
    symbol: "$",
    baseRate: 0.0024,
    minBasePremium: 5000,
    defaultAAD: 15000,
    defaultNQL: 2500,
    defaultDCL: 50000,
    exportLoadingRate: 0.25,
    politicalRiskRate: 0.0007,
    preShipmentLoading: 0.10,
  },
  UK: {
    currency: "GBP",
    symbol: "£",
    baseRate: 0.0023,
    minBasePremium: 3500,
    defaultAAD: 10000,
    defaultNQL: 2000,
    defaultDCL: 40000,
    exportLoadingRate: 0.22,
    politicalRiskRate: 0.0006,
    preShipmentLoading: 0.08,
  },
  UAE: {
    currency: "AED",
    symbol: "AED",
    baseRate: 0.0026,
    minBasePremium: 8000,
    defaultAAD: 25000,
    defaultNQL: 5000,
    defaultDCL: 60000,
    exportLoadingRate: 0.30,
    politicalRiskRate: 0.0008,
    preShipmentLoading: 0.10,
  },
  IN: {
    currency: "INR",
    symbol: "₹",
    baseRate: 0.0028,
    minBasePremium: 75000,
    defaultAAD: 200000,
    defaultNQL: 35000,
    defaultDCL: 500000,
    exportLoadingRate: 0.35,
    politicalRiskRate: 0.0010,
    preShipmentLoading: 0.12,
  },
  PH: {
    currency: "PHP",
    symbol: "₱",
    baseRate: 0.0030,
    minBasePremium: 80000,
    defaultAAD: 250000,
    defaultNQL: 50000,
    defaultDCL: 500000,
    exportLoadingRate: 0.35,
    politicalRiskRate: 0.0010,
    preShipmentLoading: 0.12,
  },
  GLOBAL: {
    currency: "USD",
    symbol: "$",
    baseRate: 0.0022,
    minBasePremium: 4500,
    defaultAAD: 15000,
    defaultNQL: 2500,
    defaultDCL: 50000,
    exportLoadingRate: 0.25,
    politicalRiskRate: 0.0006,
    preShipmentLoading: 0.08,
  },
};

/**
 * 7k. Trade Credit Insurance (Accounts Receivable Protection) Rating Engine
 */
export function calculateTradeCreditRating(quoteData, regionCtx) {
  const pType = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  const isCredit = pType.includes("trade credit") || pType.includes("credit insurance") || pType.includes("accounts receivable");
  if (!isCredit) return { enabled: false, premium: 0 };

  const regCode = String(regionCtx?.code || regionCtx?.countryCode || "MY").toUpperCase();
  const benchmark = REGION_CREDIT_BENCHMARKS[regCode] || REGION_CREDIT_BENCHMARKS.GLOBAL;
  const symbol = benchmark.symbol || regionCtx?.currencySymbol || "RM";

  const creditData = quoteData?.commercialTradeCredit || quoteData?.tradeCredit || {};
  const business = quoteData?.business || {};

  // 1. Turnover Basis
  const turnover = Number(
    String(
      creditData.insurableTurnover ||
      creditData.annualCreditSales ||
      business.annualRevenue ||
      "10000000"
    ).replace(/[^0-9.]/g, "")
  ) || 0;

  // 2. Domestic vs Export Exposure
  const domesticPct = creditData.domesticSalesPct !== undefined ? Number(creditData.domesticSalesPct) : 70;
  const exportPct = creditData.exportSalesPct !== undefined ? Number(creditData.exportSalesPct) : (100 - domesticPct);
  const domesticShare = Math.max(0, Math.min(100, domesticPct)) / 100;
  const exportShare = Math.max(0, Math.min(100, exportPct)) / 100;

  const exportMultiplier = 1 + (exportShare * benchmark.exportLoadingRate);
  let basePrem = turnover * benchmark.baseRate * exportMultiplier;

  // 3. Named Buyers Portfolio Quality Factor
  const namedBuyers = safeArray(creditData.namedBuyers);
  let buyerGradeMultiplier = 1.0;
  let totalNamedLimit = 0;

  if (namedBuyers.length > 0) {
    let weightedGradeSum = 0;
    namedBuyers.forEach((b) => {
      const limit = Number(String(b.creditLimit || 0).replace(/[^0-9.]/g, "")) || 0;
      totalNamedLimit += limit;
      const g = String(b.riskGrade || "grade_2").toLowerCase();
      let weight = 1.0;
      if (g.includes("1")) weight = 0.85;
      else if (g.includes("2")) weight = 0.95;
      else if (g.includes("3")) weight = 1.05;
      else if (g.includes("4")) weight = 1.25;
      else if (g.includes("5")) weight = 1.50;
      weightedGradeSum += limit * weight;
    });

    if (totalNamedLimit > 0) {
      buyerGradeMultiplier = weightedGradeSum / totalNamedLimit;
    }
  }

  // 4. Maximum Credit Terms Duration Factor
  const terms = String(creditData.maxCreditDays || "60_days").toLowerCase();
  let termsMultiplier = 1.0;
  if (terms.includes("30")) termsMultiplier = 0.92;
  else if (terms.includes("60")) termsMultiplier = 1.00;
  else if (terms.includes("90")) termsMultiplier = 1.10;
  else if (terms.includes("120")) termsMultiplier = 1.22;
  else if (terms.includes("lc")) termsMultiplier = 0.88;
  else if (terms.includes("cad")) termsMultiplier = 0.95;

  // 5. Indemnity % Factor
  const indemnity = Number(creditData.indemnityPercentage || 90);
  let indemnityMultiplier = 1.0;
  if (indemnity <= 85) indemnityMultiplier = 0.92;
  else if (indemnity >= 95) indemnityMultiplier = 1.12;

  // 6. Specialty Extension Riders
  let ridersMultiplier = 1.0;
  let politicalRiskPrem = 0;
  if (creditData.hasPoliticalRisk !== false && exportShare > 0) {
    politicalRiskPrem = Math.round(turnover * exportShare * benchmark.politicalRiskRate);
  }
  if (creditData.hasPreShipment) {
    ridersMultiplier += benchmark.preShipmentLoading;
  }

  // 7. Deductible (AAD & NQL) Factor
  const aad = Number(String(creditData.annualAggregateDeductible || benchmark.defaultAAD).replace(/[^0-9.]/g, "")) || benchmark.defaultAAD;
  const nql = Number(String(creditData.nqlThreshold || benchmark.defaultNQL).replace(/[^0-9.]/g, "")) || benchmark.defaultNQL;
  let dedFactor = 1.0;
  if (aad >= benchmark.defaultAAD * 2) dedFactor = 0.88;
  else if (aad <= benchmark.defaultAAD * 0.5) dedFactor = 1.10;

  // 8. Adverse History Surcharge
  const pastBadDebt = Number(String(creditData.pastBadDebtLosses || "0").replace(/[^0-9.]/g, "")) || 0;
  const currentOverdue = Number(String(creditData.currentOverdueDebts || "0").replace(/[^0-9.]/g, "")) || 0;
  let adverseLossFactor = 1.0;
  if (pastBadDebt > 0 || currentOverdue > 0) {
    const adverseRatio = (pastBadDebt + currentOverdue) / Math.max(1, turnover);
    if (adverseRatio > 0.05) adverseLossFactor = 1.25;
    else if (adverseRatio > 0.02) adverseLossFactor = 1.12;
    else adverseLossFactor = 1.05;
  }

  const ratedSubtotal = (basePrem * buyerGradeMultiplier * termsMultiplier * indemnityMultiplier * ridersMultiplier * dedFactor * adverseLossFactor) + politicalRiskPrem;
  const finalTradeCreditPremium = Math.max(benchmark.minBasePremium, Math.round(ratedSubtotal));

  return {
    enabled: true,
    premium: finalTradeCreditPremium,
    turnover,
    domesticPct,
    exportPct,
    indemnity,
    terms,
    aad,
    nql,
    totalNamedLimit,
    namedBuyersCount: namedBuyers.length,
    hasPoliticalRisk: creditData.hasPoliticalRisk !== false,
    hasPreShipment: Boolean(creditData.hasPreShipment),
    deductibleText: `AAD: ${symbol}${aad.toLocaleString()} / NQL: ${symbol}${nql.toLocaleString()}`,
  };
}

/**
 * 8. Comprehensive Commercial Master Rating Engine (All Regions)
 */
export function calculateCommercialRating(quoteData, carrierId = "allianz", region = null) {
  const regionCtx = resolveRegionContext(region || quoteData?.setup?.region || quoteData?.region);
  const symbol = regionCtx?.currencySymbol || "RM";
  const carrierFactor = resolveCarrierFactor(carrierId);
  const starRating = resolveCarrierRating(carrierId);

  const prop = calculatePropertyDamagePremium(quoteData, regionCtx);
  const gl = calculateGeneralLiabilityPremium(quoteData, regionCtx);
  const umb = calculateUmbrellaPremium(quoteData, regionCtx);
  const wc = calculateWorkersCompPremium(quoteData, regionCtx);
  const fleet = calculateFleetPremium(quoteData, regionCtx);
  const bi = calculateBusinessInterruptionPremium(quoteData, regionCtx);
  const ext = calculateSpecialExtensionsPremium(quoteData, regionCtx);
  const marine = calculateMarineCargoRating(quoteData, regionCtx);
  const eng = calculateEngineeringRating(quoteData, regionCtx);
  const bonds = calculateBondsRating(quoteData, regionCtx);
  const health = calculateCorporateHealthcareRating(quoteData, regionCtx);
  const medMal = calculateMedicalMalpracticeRating(quoteData, regionCtx);
  const pi = calculateProfessionalIndemnityRating(quoteData, regionCtx);
  const doRating = calculateDirectorsOfficersRating(quoteData, regionCtx);
  const money = calculateMoneyInsuranceRating(quoteData, regionCtx);
  const credit = calculateTradeCreditRating(quoteData, regionCtx);

  const breakdownItems = [];

  if (prop.premium > 0) {
    breakdownItems.push({
      category: "Property & Assets",
      description: `Building, Plant & Stock (Sum Insured: ${symbol}${prop.sumInsured.toLocaleString()})${prop.hasSprinkler ? " [Sprinkler -10%]" : ""}`,
      premium: prop.premium,
    });
  }

  if (gl.premium > 0) {
    const isPublicAndProducts = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase().includes("product");
    breakdownItems.push({
      category: isPublicAndProducts ? "Public & Products Liability" : "General Liability",
      description: isPublicAndProducts
        ? `Combined Public & Products Liability (Limit: ${symbol}${gl.glLimit.toLocaleString()} AOO / AGG)`
        : `Public Liability (Occurrence Limit: ${symbol}${gl.glLimit.toLocaleString()})`,
      premium: gl.premium,
    });
  }

  if (umb.premium > 0) {
    breakdownItems.push({
      category: "Umbrella Liability",
      description: `Commercial Excess Layer (Limit: ${symbol}${umb.limit.toLocaleString()})`,
      premium: umb.premium,
    });
  }

  if (wc.premium > 0) {
    const elSuffix = wc.hasEL
      ? ` + Employer's Liability (Common Law ${symbol}${(wc.elLimit || 2000000).toLocaleString()} AOO)`
      : " (Statutory Acts Only)";
    breakdownItems.push({
      category: wc.statutoryLabel || "Workmen Compensation",
      description: `${wc.statutoryLabel} for ${wc.headcount.toLocaleString()} Employees${elSuffix}`,
      premium: wc.premium,
    });
  }

  if (fleet.premium > 0) {
    breakdownItems.push({
      category: "Commercial Fleet",
      description: `${fleet.count} Commercial Vehicles (Fleet Value: ${symbol}${fleet.totalValue.toLocaleString()}) [${fleet.fleetDiscount} Fleet Disc]`,
      premium: fleet.premium,
    });
  }

  if (bi.premium > 0) {
    breakdownItems.push({
      category: "Business Interruption",
      description: bi.sumInsured
        ? `Loss of Gross Profit / Business Income Cover (Sum Insured: ${symbol}${bi.sumInsured.toLocaleString()}${bi.indemnityMonths ? `, ${bi.indemnityMonths} Mos Indemnity` : ""})`
        : "Loss of Gross Profit / Business Income Cover",
      premium: bi.premium,
    });
  }

  if (marine.premium > 0) {
    const shipments = safeArray(quoteData?.commercialMarineShipments || quoteData?.marineShipments);
    const isSingle = shipments[0]?.shipmentType === "single_voyage";
    breakdownItems.push({
      category: "Marine Cargo & Transit",
      description: isSingle
        ? `Single Voyage Transit Cover (Consignment Value: ${symbol}${marine.sumInsured.toLocaleString()})`
        : `Annual Open Cover (Annual Turnover: ${symbol}${marine.sumInsured.toLocaleString()})`,
      premium: marine.premium,
    });
  }

  if (eng.premium > 0) {
    breakdownItems.push({
      category: "Engineering & CAR",
      description: `Contractors' All Risks (${eng.projectCount} Projects, Contract Value: ${symbol}${eng.sumInsured.toLocaleString()})`,
      premium: eng.premium,
    });
  }

  if (bonds.premium > 0) {
    breakdownItems.push({
      category: "Surety & Guarantee Bond",
      description: `Surety Bond (${bonds.bondCount} Guarantee, Bond Amount: ${symbol}${bonds.sumInsured.toLocaleString()})`,
      premium: bonds.premium,
    });
  }

  if (health.premium > 0) {
    breakdownItems.push({
      category: "Corporate Group Medical",
      description: `Group Hospitalisation & Surgical (${health.livesCount} Lives Covered)`,
      premium: health.premium,
    });
  }

  if (medMal.premium > 0) {
    breakdownItems.push({
      category: "Medical Malpractice Liability",
      description: `Clinical Negligence & Defense Indemnity (${medMal.practitionersCount} Insured Doctors/Staff, Limit: ${symbol}${medMal.limitAoc.toLocaleString()} AOC / ${symbol}${medMal.aggregateLimit.toLocaleString()} AGG, Retroactive: ${medMal.retroactiveDate})`,
      premium: medMal.premium,
    });
  }

  if (pi.premium > 0) {
    breakdownItems.push({
      category: "Professional Indemnity (PI)",
      description: `Civil Liability & Defense Indemnity (${pi.discipline}, Limit: ${symbol}${pi.limitAoc.toLocaleString()} AOC / ${symbol}${pi.aggregateLimit.toLocaleString()} AGG, Retroactive: ${pi.retroactiveDate})`,
      premium: pi.premium,
    });
  }

  if (doRating.premium > 0) {
    breakdownItems.push({
      category: "Directors & Officers (D&O) Indemnity",
      description: `Management Liability & Legal Defense (${doRating.companyStructure}, ${doRating.boardCount} Insured Directors/Officers, Limit: ${symbol}${doRating.limitAoc.toLocaleString()} AOC / ${symbol}${doRating.aggregateLimit.toLocaleString()} AGG, Retroactive: ${doRating.retroactiveDate})`,
      premium: doRating.premium,
    });
  }

  if (money.premium > 0) {
    breakdownItems.push({
      category: "Money in Transit & Premises",
      description: `Cash-in-Transit (EAC: ${symbol}${money.eac.toLocaleString()}, Limit: ${symbol}${money.transitLimit.toLocaleString()}) & Safe Storage (Limit: ${symbol}${money.safeLimit.toLocaleString()})`,
      premium: money.premium,
    });
  }

  if (credit.premium > 0) {
    breakdownItems.push({
      category: "Trade Credit & Receivables",
      description: `Accounts Receivable Cover (Insurable Turnover: ${symbol}${credit.turnover.toLocaleString()}, ${credit.indemnity}% Indemnity, ${credit.namedBuyersCount} Named Buyers [Limit: ${symbol}${credit.totalNamedLimit.toLocaleString()}])`,
      premium: credit.premium,
    });
  }

  ext.extensions.forEach((e) => {
    breakdownItems.push({
      category: "Coverage Rider",
      description: e.label,
      premium: e.cost,
    });
  });

  // Calculate Raw Subtotal
  let rawSubtotal = prop.premium + gl.premium + umb.premium + wc.premium + fleet.premium + bi.premium + ext.premium + marine.premium + eng.premium + bonds.premium + health.premium + medMal.premium + pi.premium + doRating.premium + money.premium + credit.premium;

  // If minimal fields entered, guarantee standard base commercial minimum
  if (!medMal.enabled && !pi.enabled && !doRating.enabled && !money.enabled && !credit.enabled && rawSubtotal < 1500) {
    rawSubtotal = Math.max(1500, rawSubtotal);
  }

  // Risk Surcharges
  const business = quoteData?.business || {};
  const liability = quoteData?.liability || {};
  let surchargeMultiplier = 1.0;
  const surchargeReasons = [];

  if (business.priorLapses && String(business.priorLapses).toLowerCase().includes("yes")) {
    surchargeMultiplier += 0.08;
    surchargeReasons.push("Prior Policy Lapse (+8%)");
  }

  if (liability.claimsHistory && !String(liability.claimsHistory).toLowerCase().includes("none")) {
    surchargeMultiplier += 0.15;
    surchargeReasons.push("Prior 5-Year Claims History (+15%)");
  }

  const subtotalAfterSurcharge = Math.round(rawSubtotal * surchargeMultiplier);
  const annual = Math.round(subtotalAfterSurcharge * carrierFactor);
  const monthly = Math.max(1, Math.round(annual / 12));

  // Dynamic Highlights based on actual policy schedules
  const highlights = [];
  const pTypeStr = String(quoteData?.setup?.policyType || quoteData?.policyType || "").toLowerCase();
  if (pTypeStr.includes("burglary") || pTypeStr.includes("theft")) {
    highlights.push("Burglary, Forcible Break-in & Armed Hold-Up Protection");
  }
  if (pTypeStr.includes("product") || quoteData?.coverage?.productLiability) {
    highlights.push("Product Liability & Completed Operations Protection");
  }
  if (pTypeStr.includes("foreign") || pTypeStr.includes("fwcs") || pTypeStr.includes("skhppa")) {
    highlights.push("Mandatory FWCS & SKHPPA Statutory Foreign Worker Compliance");
  }
  if (prop.premium > 0) highlights.push(`Property & Assets Cover (${symbol}${prop.sumInsured.toLocaleString()})`);
  if (gl.premium > 0) highlights.push(`Public & General Liability (${symbol}${gl.glLimit.toLocaleString()} Limit)`);
  if (umb.premium > 0) highlights.push(`Umbrella Excess Protection (${symbol}${umb.limit.toLocaleString()} Limit)`);
  if (wc.premium > 0) {
    highlights.push(`${wc.statutoryLabel} (${wc.headcount.toLocaleString()} Headcount)`);
    if (wc.hasEL) {
      highlights.push(`Employer's Liability Common Law Extension (${symbol}${(wc.elLimit || 2000000).toLocaleString()} AOO)`);
    }
  }
  if (fleet.premium > 0) highlights.push(`Fleet Policy Schedule (${fleet.count} Vehicles Cover)`);
  if (bi.premium > 0) highlights.push("Business Interruption & Gross Profit Indemnity");
  if (marine.premium > 0) {
    const shipments = safeArray(quoteData?.commercialMarineShipments || quoteData?.marineShipments);
    const isSingle = shipments[0]?.shipmentType === "single_voyage";
    highlights.push(isSingle ? `Single Voyage Cargo Transit (${symbol}${marine.sumInsured.toLocaleString()})` : `Annual Open Cover Marine (${symbol}${marine.sumInsured.toLocaleString()})`);
  }
  if (eng.premium > 0) highlights.push(`Contractors' All Risks (${symbol}${eng.sumInsured.toLocaleString()})`);
  if (bonds.premium > 0) highlights.push(`Surety Guarantee Bond (${symbol}${bonds.sumInsured.toLocaleString()})`);
  if (health.premium > 0) highlights.push(`Group Healthcare (${health.livesCount} Lives Covered)`);
  if (medMal.premium > 0) {
    highlights.push(`Clinical Malpractice Indemnity (${medMal.practitionersCount} Doctors/Practitioners, ${symbol}${medMal.limitAoc.toLocaleString()} AOC)`);
    highlights.push("Claims-Made Coverage & Statutory Medical Council Defense");
  }
  if (pi.premium > 0) {
    highlights.push(`Professional Civil Liability (${pi.discipline}, ${symbol}${pi.limitAoc.toLocaleString()} AOC)`);
    highlights.push("Claims-Made Basis & Professional Legal Inquiries Defense");
  }
  if (doRating.premium > 0) {
    highlights.push(`D&O Management Liability (${doRating.boardCount} Directors/Officers, ${symbol}${doRating.limitAoc.toLocaleString()} AOC)`);
    highlights.push("Side A/B/C Comprehensive Executive Protection & Regulatory Defense");
  }
  if (money.premium > 0) {
    highlights.push(`Money in Transit & Premises (AOT: ${symbol}${money.transitLimit.toLocaleString()}, Safe: ${symbol}${money.safeLimit.toLocaleString()})`);
    highlights.push(`Cash-in-Transit (EAC: ${symbol}${money.eac.toLocaleString()}) & Dual Custody Protection`);
  }
  if (credit.premium > 0) {
    highlights.push(`Trade Credit Protection (Turnover: ${symbol}${credit.turnover.toLocaleString()}, ${credit.indemnity}% Indemnity)`);
    highlights.push(`Commercial Insolvency & Protracted Default Coverage (${credit.deductibleText})`);
    if (credit.hasPoliticalRisk) {
      highlights.push("Cross-Border Export Political Risk & Transfer Embargo Included");
    }
  }
  if (highlights.length === 0) highlights.push("Comprehensive Commercial Package Protection");

  const primaryRef = quoteData?.setup?.refNum || quoteData?.refNum || "QUO-2026";
  const cKey = String(carrierId || "").toLowerCase().trim();
  const carrierRefSuffix = cKey.replace(/[^a-z0-9]/g, "").toUpperCase().slice(0, 4) || "001";

  return {
    carrierId,
    monthly,
    annual,
    deductible: medMal.enabled
      ? `${medMal.deductibleText} Malpractice Excess`
      : pi.enabled
      ? `${pi.deductibleText} Professional Excess`
      : doRating.enabled
      ? `${doRating.deductibleText}`
      : money.enabled
      ? `${money.deductibleText} per Loss`
      : credit.enabled
      ? `${credit.deductibleText}`
      : `${symbol}1,000 Standard Commercial Excess`,
    rating: starRating,
    highlights,
    quoteRef: `${primaryRef}-${carrierRefSuffix}`,
    validUntil: formatDisplayDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), { format: regionCtx?.dateFormat }),
    fetchedAt: quoteData?.fetchedAt || new Date().toISOString(),
    isCommercial: true,
    region: regionCtx.name,
    currencySymbol: symbol,
    taxLabel: regionCtx.taxLabel,
    commercialBreakdown: {
      items: breakdownItems,
      rawSubtotal,
      surcharges: surchargeReasons,
      carrierMultiplier: carrierFactor,
      annualTotal: annual,
    },
  };
}
