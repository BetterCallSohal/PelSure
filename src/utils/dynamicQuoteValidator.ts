/**
 * src/utils/dynamicQuoteValidator.ts
 * Declarative Regional Validation Engine for PelSure
 * Programmatically validates quote data against quoteFieldConfig rules per region.
 */

import {
  RegionCode,
  RegionalFieldRule,
  MOTOR_FIELDS,
  COMMERCIAL_FIELDS,
  isFieldVisible,
  isFieldRequired,
} from "../config/quoteFieldConfig";
import { verifyIdentityCrossMatch } from "../lib/validation/idExtractors.js";
import { validateIdNumber } from "../lib/validation/regionalRules.js";
import { getCommercialFamily } from "../config/quoteFieldHelper.js";

export interface ValidationError {
  step: number;
  field?: string;
  message: string;
}

const SECTION_STEP_MAP_MOTOR: Record<string, number> = {
  setup: 1,
  policy: 1,
  vehicle: 2,
  drivers: 2,
  incidents: 3,
  coverage: 4,
};

const SECTION_STEP_MAP_COMMERCIAL: Record<string, number> = {
  setup: 0,
  business: 1,
  assets: 2,
  liability: 3,
  coverage: 4,
};

/**
 * Validates any arbitrary set of RegionalFieldRule[] against a given data slice for a specific region.
 */
export function validateFieldRules(
  rules: RegionalFieldRule[],
  data: Record<string, any>,
  region: RegionCode,
  sectionStepMap: Record<string, number> = SECTION_STEP_MAP_MOTOR
): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const rule of rules) {
    if (!isFieldVisible(rule, region)) {
      continue;
    }

    if (isFieldRequired(rule, region)) {
      const val = data?.[rule.name];
      const isEmpty =
        val === undefined ||
        val === null ||
        (typeof val === "string" && val.trim() === "") ||
        (typeof val === "number" && isNaN(val)) ||
        (Array.isArray(val) && val.length === 0);

      if (isEmpty) {
        const step = sectionStepMap[rule.section] ?? 1;
        errors.push({
          step,
          field: rule.name,
          message: `${rule.label} is required for ${getRegionDisplayName(region)}`,
        });
      }
    }
  }

  return errors;
}

/**
 * Validates complete motor / auto quote data against MOTOR_FIELDS and common logic.
 */
export function validateMotorQuote(
  quoteData: Record<string, any>,
  policyType: string,
  region: RegionCode
): ValidationError[] {
  const errors: ValidationError[] = [];
  const sType = String(policyType || "").toLowerCase().trim();
  const isDwelling =
    Boolean(sType) &&
    (sType.includes("dwelling") ||
      sType.includes("homeowner") ||
      sType.includes("houseowner") ||
      sType.includes("householder") ||
      sType.includes("home") ||
      sType.includes("fire") ||
      sType.includes("bharat griha") ||
      sType.includes("sfsp") ||
      sType.includes("sookshma") ||
      sType.includes("laghu") ||
      sType.includes("building") ||
      sType.includes("contents") ||
      sType.includes("property") ||
      /\b(?:ho-[1234568]|dp-[123])\b/i.test(sType));

  // Common dates check
  const effDate = quoteData?.policy?.effectiveDate ? String(quoteData.policy.effectiveDate).trim().split("T")[0] : "";
  const expDate = quoteData?.policy?.expiryDate ? String(quoteData.policy.expiryDate).trim().split("T")[0] : "";
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  if (!effDate) {
    errors.push({ step: 1, field: "effectiveDate", message: "Effective date is required" });
  } else if (effDate < todayStr) {
    errors.push({ step: 1, field: "effectiveDate", message: "Effective date cannot be in the past. Quotes must begin today or on a future date." });
  }

  if (!expDate) {
    errors.push({ step: 1, field: "expiryDate", message: "Expiry date is required" });
  } else if (effDate && expDate <= effDate) {
    errors.push({ step: 1, field: "expiryDate", message: "Expiry date must be after the effective date." });
  }

  if (isDwelling) {
    const dPolicy = quoteData?.policy || {};
    const bldgVal = Number(dPolicy.buildingSumInsured) || 0;
    const cntVal = Number(dPolicy.contentsSumInsured) || 0;

    // Dynamic Sum Insured validation based on policyType
    const isPureContents = sType === "householder" || sType === "contents insurance" || sType === "contents coverage" || sType.includes("renter") || sType.includes("ho-4") || sType.includes("tenant contents");
    const isPureBuilding = sType === "houseowner" || sType === "buildings insurance" || sType === "building coverage" || sType.includes("dp-3") || sType.includes("fire only");

    if (!isPureContents) {
      if (bldgVal <= 0) {
        errors.push({ step: 1, field: "buildingSumInsured", message: "Building sum insured is required" });
      }
    }

    if (!isPureBuilding) {
      if (cntVal <= 0 && (isPureContents || sType.includes("householder") || sType.includes("combined") || sType.includes("bharat griha") || sType.includes("ho-3"))) {
        errors.push({ step: 1, field: "contentsSumInsured", message: "Contents sum insured is required" });
      }
    }

    // Step 2: Dwelling Info
    if (!dPolicy.propertyType) {
      errors.push({ step: 2, field: "propertyType", message: "Property type is required" });
    }

    // Step 3: Address
    if (!dPolicy.riskAddress || String(dPolicy.riskAddress).trim() === "") {
      errors.push({ step: 3, field: "riskAddress", message: "Risk address is required" });
    }
    if (!dPolicy.riskCity || String(dPolicy.riskCity).trim() === "") {
      errors.push({ step: 3, field: "riskCity", message: "City / Town is required" });
    }
    if (!dPolicy.riskState || String(dPolicy.riskState).trim() === "") {
      errors.push({ step: 3, field: "riskState", message: "State / Region is required" });
    }
    const postal = dPolicy.postalCode || dPolicy.riskPostal;
    if (!postal || String(postal).trim() === "") {
      errors.push({ step: 3, field: "postalCode", message: "Postal / PIN / ZIP code is required" });
    }

    return errors;
  }

  const drivers = quoteData?.drivers?.drivers || [];
  const vehicles = quoteData?.drivers?.vehicles || [];

  if (drivers.length === 0) {
    errors.push({ step: 2, field: "drivers", message: "At least one driver is required" });
  }
  if (vehicles.length === 0) {
    errors.push({ step: 2, field: "vehicles", message: "At least one vehicle is required" });
  }

  // Validate each vehicle against vehicle section rules
  const vehicleRules = MOTOR_FIELDS.filter((f) => f.section === "vehicle");
  vehicles.forEach((veh: Record<string, any>, idx: number) => {
    const prefix = `Vehicle ${idx + 1}`;
    if (!veh?.coverType) {
      errors.push({ step: 2, field: "coverType", message: `${prefix}: Cover type is required` });
    }

    for (const rule of vehicleRules) {
      if (isFieldVisible(rule, region) && isFieldRequired(rule, region)) {
        const val = resolveVehicleFieldValue(veh, rule.name);
        if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
          errors.push({
            step: 2,
            field: rule.name,
            message: `${prefix}: ${rule.label} is required for ${getRegionDisplayName(region)}`,
          });
        }
      }
    }
  });

  // Validate drivers against driver section rules
  const driverRules = MOTOR_FIELDS.filter((f) => f.section === "drivers");
  drivers.forEach((drv: Record<string, any>, idx: number) => {
    const prefix = `Driver ${idx + 1}`;
    const name = drv?.name || `${drv?.firstName || ""} ${drv?.lastName || ""}`.trim();
    if (!name) {
      errors.push({ step: 2, field: "firstName", message: `${prefix}: Name is required` });
    }

    for (const rule of driverRules) {
      if (isFieldVisible(rule, region) && isFieldRequired(rule, region)) {
        const val = resolveDriverFieldValue(drv, rule.name);
        if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
          errors.push({
            step: 2,
            field: rule.name,
            message: `${prefix}: ${rule.label} is required for ${getRegionDisplayName(region)}`,
          });
        }
      }
    }

    if (drv.dob) {
      const parts = String(drv.dob).trim().split("-").map(Number);
      if (parts.length === 3 && parts[0] > 1900) {
        const bDate = new Date(parts[0], parts[1] - 1, parts[2]);
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        if (bDate > today) {
          errors.push({ step: 2, field: "dob", message: `${prefix}: Date of birth cannot be in the future` });
        } else {
          let age = today.getFullYear() - bDate.getFullYear();
          const mDiff = today.getMonth() - bDate.getMonth();
          if (mDiff < 0 || (mDiff === 0 && today.getDate() < bDate.getDate())) {
            age--;
          }
          const minDriveAge = region === "UK" ? 17 : 18;
          if (age < minDriveAge) {
            errors.push({ step: 2, field: "dob", message: `${prefix}: Driver must be at least ${minDriveAge} years old to operate a vehicle (current age: ${age})` });
          } else if (age > 100) {
            errors.push({ step: 2, field: "dob", message: `${prefix}: Please enter a valid date of birth (maximum 100 years)` });
          }
        }
      }
    }

    // Bi-directional cross-match check between driver DOB and National ID / DL
    const drvDob = drv?.dob ? String(drv.dob).trim().split("T")[0] : "";
    const drvId = resolveDriverFieldValue(drv, "nationalId");
    const drvGender = resolveDriverFieldValue(drv, "gender");
    if (drvId) {
      const idType = region === "MY" ? "MyKad" : region === "SG" ? "NRIC" : region === "UAE" ? "Emirates ID" : region === "UK" ? "Driving Licence" : "ID";
      const idRes = validateIdNumber(idType, String(drvId), region, false, drvDob || null, drvGender || null);
      if (!idRes.valid) {
        errors.push({ step: 2, field: "nationalId", message: `${prefix}: ${idRes.message}` });
        if (idRes.message.includes("Date of Birth") || idRes.message.includes("birth date") || idRes.message.includes("Birth year") || idRes.message.includes("born in")) {
          errors.push({ step: 2, field: "dob", message: `${prefix}: ${idRes.message}` });
        }
      } else if (drvDob) {
        const crossCheck = (verifyIdentityCrossMatch as any)({
          idType,
          idNumber: String(drvId),
          dob: String(drvDob),
          gender: drvGender ? String(drvGender) : undefined,
          regionCode: region,
        });
        if (!crossCheck.valid && crossCheck.errors.dob) {
          errors.push({ step: 2, field: "dob", message: `${prefix}: ${crossCheck.errors.dob}` });
        }
      }
    }
  });

  // Validate incidents if not clean record
  if (quoteData?.incidents?.noIncidents === false && Array.isArray(quoteData?.incidents?.incidents)) {
    quoteData.incidents.incidents.forEach((inc: Record<string, any>, idx: number) => {
      const prefix = `Incident ${idx + 1}`;
      if (!inc?.type) {
        errors.push({ step: 3, field: "incidentType", message: `${prefix}: Violation/Claim type is required` });
      }
      if (!inc?.date) {
        errors.push({ step: 3, field: "incidentDate", message: `${prefix}: Date is required` });
      }
    });
  }

  // Validate coverage section
  const coverageRules = MOTOR_FIELDS.filter((f) => f.section === "coverage");
  const coverageData = quoteData?.coverage || {};
  for (const rule of coverageRules) {
    if (isFieldVisible(rule, region) && isFieldRequired(rule, region)) {
      const val = coverageData[rule.name];
      if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
        errors.push({
          step: 4,
          field: rule.name,
          message: `${rule.label} is required for ${getRegionDisplayName(region)}`,
        });
      }
    }
  }

  return errors;
}

export function resolveCommercialFieldValue(
  sectionData: Record<string, any>,
  quoteData: Record<string, any>,
  ruleName: string
): any {
  const direct = sectionData?.[ruleName] ?? quoteData?.[ruleName];
  if (direct !== undefined && direct !== null && (typeof direct !== "string" || direct.trim() !== "")) {
    return direct;
  }

  if (ruleName === "industryType" || ruleName === "industry") {
    return sectionData?.industry ?? sectionData?.industryType ?? quoteData?.industry ?? quoteData?.industryType;
  }
  if (ruleName === "businessRegistration" || ruleName === "businessRegNo" || ruleName === "ssmNo" || ruleName === "uen" || ruleName === "ein") {
    return sectionData?.businessRegistration ?? sectionData?.businessRegNo ?? sectionData?.ssmNo ?? sectionData?.uen ?? sectionData?.ein ??
      quoteData?.businessRegistration ?? quoteData?.businessRegNo ?? quoteData?.ssmNo ?? quoteData?.uen ?? quoteData?.ein;
  }
  if (ruleName === "taxId" || ruleName === "taxRegNo" || ruleName === "sstRegNo" || ruleName === "gstRegNo" || ruleName === "vatRegNo") {
    return sectionData?.taxId ?? sectionData?.taxRegNo ?? sectionData?.sstRegNo ?? sectionData?.gstRegNo ?? sectionData?.vatRegNo ??
      quoteData?.taxId ?? quoteData?.taxRegNo ?? quoteData?.sstRegNo ?? quoteData?.gstRegNo ?? quoteData?.vatRegNo;
  }
  if (ruleName === "businessName" || ruleName === "name") {
    return sectionData?.businessName ?? sectionData?.name ?? quoteData?.businessName ?? quoteData?.clientName ?? quoteData?.name;
  }
  if (ruleName === "annualRevenue" || ruleName === "revenue" || ruleName === "turnover") {
    return sectionData?.annualRevenue ?? sectionData?.revenue ?? sectionData?.turnover ?? quoteData?.annualRevenue;
  }
  if (ruleName === "employeeCount" || ruleName === "employees" || ruleName === "headcount") {
    return sectionData?.employeeCount ?? sectionData?.employees ?? sectionData?.headcount ?? quoteData?.employeeCount;
  }
  if (ruleName === "riskAddress" || ruleName === "address") {
    return sectionData?.riskAddress ?? sectionData?.address ?? quoteData?.riskAddress ?? quoteData?.address;
  }
  if (ruleName === "riskPostal" || ruleName === "postal" || ruleName === "zip") {
    return sectionData?.riskPostal ?? sectionData?.postal ?? sectionData?.zip ?? quoteData?.riskPostal;
  }

  // Asset building checks
  if (Array.isArray(sectionData?.buildings) && sectionData.buildings.length > 0) {
    const b0 = sectionData.buildings[0];
    if (ruleName === "constructionType") return b0.construction ?? b0.constructionType;
    if (ruleName === "roofType") return b0.roof ?? b0.roofType;
    if (ruleName === "buildingValue") return b0.buildingValue ?? b0.sumInsured;
    if (ruleName === "contentsValue") return b0.contentsValue;
  }

  return undefined;
}

/**
 * Validates commercial lines quote data against COMMERCIAL_FIELDS.
 */
export function validateCommercialQuote(
  quoteData: Record<string, any>,
  region: RegionCode
): ValidationError[] {
  const errors: ValidationError[] = [];

  // Setup checks
  if (!quoteData?.setup?.policyType) {
    errors.push({ step: 0, field: "policyType", message: "Policy Type is required" });
  }

  const businessData = quoteData?.business || quoteData || {};
  const businessRules = COMMERCIAL_FIELDS.filter((f) => f.section === "business");

  const bizName = resolveCommercialFieldValue(businessData, quoteData, "businessName");
  if (!bizName || (typeof bizName === "string" && bizName.trim() === "")) {
    errors.push({ step: 1, field: "businessName", message: "Business Name is required" });
  }

  // Dates
  const commEff = businessData?.effectiveDate ? String(businessData.effectiveDate).trim().split("T")[0] : "";
  const commExp = businessData?.expiryDate ? String(businessData.expiryDate).trim().split("T")[0] : "";
  const commNow = new Date();
  const commTodayStr = `${commNow.getFullYear()}-${String(commNow.getMonth() + 1).padStart(2, "0")}-${String(commNow.getDate()).padStart(2, "0")}`;

  if (!commEff) {
    errors.push({ step: 1, field: "effectiveDate", message: "Effective Date is required" });
  } else if (commEff < commTodayStr) {
    errors.push({ step: 1, field: "effectiveDate", message: "Effective Date cannot be in the past. Quotes must begin today or on a future date." });
  }

  if (!commExp) {
    errors.push({ step: 1, field: "expiryDate", message: "Expiry Date is required" });
  } else if (commEff && commExp <= commEff) {
    errors.push({ step: 1, field: "expiryDate", message: "Expiry Date must be after the effective date." });
  }

  for (const rule of businessRules) {
    if (rule.name === "businessName" || rule.name === "effectiveDate" || rule.name === "expiryDate") continue;
    if (isFieldVisible(rule, region) && isFieldRequired(rule, region)) {
      const val = resolveCommercialFieldValue(businessData, quoteData, rule.name);
      if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
        errors.push({
          step: 1,
          field: rule.name === "industryType" ? "industry" : rule.name,
          message: `${rule.label} is required for ${getRegionDisplayName(region)}`,
        });
      }
    }
  }

  const policyType = quoteData?.setup?.policyType || "";
  const family = getCommercialFamily(policyType);

  // Step 2: Underwriting Schedule Checks (Family-Specific)
  if (family === "property_package") {
    const assetsData = quoteData?.assets || {};
    const assetRules = COMMERCIAL_FIELDS.filter((f) => f.section === "assets");
    for (const rule of assetRules) {
      if (isFieldVisible(rule, region) && isFieldRequired(rule, region)) {
        const val = resolveCommercialFieldValue(assetsData, quoteData, rule.name);
        if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
          errors.push({
            step: 2,
            field: rule.name,
            message: `${rule.label} is required for ${getRegionDisplayName(region)}`,
          });
        }
      }
    }
  } else if (family === "marine") {
    const marineShipments = quoteData?.commercialMarineShipments || quoteData?.marineShipments;
    const marineLegacy = quoteData?.marine || {};
    const hasShipment = (Array.isArray(marineShipments) && marineShipments.length > 0) ||
      Boolean(marineLegacy.marine_sum_insured || marineLegacy.vessel_name || marineLegacy.port_of_origin);
    if (!hasShipment) {
      errors.push({ step: 2, field: "marine", message: "Marine Cargo shipment / voyage schedule is required" });
    }
  } else if (family === "workforce") {
    const wfList = quoteData?.commercialWorkforceSchedules || quoteData?.workforceSchedules || quoteData?.wcOccupations;
    const fwLegacy = quoteData?.foreignWorker || {};
    const hasWf = (Array.isArray(wfList) && wfList.length > 0) || Boolean(fwLegacy.fw_worker_count);
    if (!hasWf) {
      errors.push({ step: 2, field: "workforce", message: "Workforce headcount & wage roll schedule is required" });
    }
  } else if (family === "engineering") {
    const engList = quoteData?.commercialEngineeringProjects || quoteData?.engineeringProjects;
    const p0 = Array.isArray(engList) && engList.length > 0 ? engList[0] : null;
    const hasWorksVal = Number(p0?.contractWorksValue || 0) > 0;
    const hasTitle = Boolean(String(p0?.contractTitle || "").trim());
    const hasLegacy = Boolean(quoteData?.iar?.iar_sum_insured);

    if (!p0 && !hasLegacy) {
      errors.push({ step: 2, field: "engineering", message: "Contract Works project schedule is required" });
    } else if (p0) {
      if (!hasTitle) {
        errors.push({ step: 2, field: "contractTitle", message: "Project / Contract Title is required" });
      }
      if (!hasWorksVal) {
        errors.push({ step: 2, field: "contractWorksValue", message: "Contract Works Value is required" });
      }
    }
  } else if (family === "bonds") {
    const bondsList = quoteData?.commercialBondsSchedules || quoteData?.bondsSchedules;
    const b0 = Array.isArray(bondsList) && bondsList.length > 0 ? bondsList[0] : null;
    const hasContractSum = Number(b0?.contractSum || 0) > 0;
    const hasGuarantee = Number(b0?.guaranteeAmount || b0?.bondAmount || 0) > 0;
    const hasLegacy = Boolean(quoteData?.bonds?.guaranteeAmount);
    if (!b0 && !hasLegacy) {
      errors.push({ step: 2, field: "bonds", message: "Bond guarantee schedule and contract details are required" });
    } else if (b0 && !hasContractSum && !hasGuarantee) {
      errors.push({ step: 2, field: "contractSum", message: "Contract Sum or Guarantee Amount is required" });
    }
  } else if (family === "healthcare") {
    const ebList = quoteData?.commercialBenefitPlans || quoteData?.benefitPlans;
    const ebLegacy = quoteData?.eb || {};
    const hasEb = (Array.isArray(ebList) && ebList.length > 0) || Boolean(ebLegacy.eb_headcount);
    if (!hasEb) {
      errors.push({ step: 2, field: "eb", message: "Employee benefit plans and headcount schedule are required" });
    }
  } else if (family === "liability") {
    const isMedMal = String(policyType || "").toLowerCase().includes("malpractice");
    const isPI = String(policyType || "").toLowerCase().includes("professional indemnity") || String(policyType || "").toLowerCase().includes("errors & omissions") || String(policyType || "").toLowerCase().includes("e&o") || String(policyType || "").toLowerCase().includes("professional liability");
    const isDO = String(policyType || "").toLowerCase().includes("directors & officers") || String(policyType || "").toLowerCase().includes("d&o") || String(policyType || "").toLowerCase().includes("directors and officers") || String(policyType || "").toLowerCase().includes("management liability");
    if (isMedMal) {
      const medDocs = quoteData?.commercialMedicalPractitioners || quoteData?.medicalPractitioners;
      const hasDocs = Array.isArray(medDocs) && medDocs.length > 0 && medDocs.some((d: any) => Number(d.headcount) > 0);
      if (!hasDocs) {
        errors.push({ step: 2, field: "medicalPractitioners", message: "Clinical practitioners roster and headcount are required" });
      }
    } else if (isPI) {
      const practice = quoteData?.commercialProfessionalPractice || quoteData?.professionalPractice || quoteData?.practiceProfile;
      const turnover = Number(practice?.annualFeeTurnover || quoteData?.business?.annualRevenue || 0);
      if (!turnover || turnover <= 0) {
        errors.push({ step: 2, field: "professionalPractice", message: "Annual gross fee income / turnover is required for Professional Indemnity rating" });
      }
    } else if (isDO) {
      const doData = quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers;
      const roster = Array.isArray(doData?.boardRoster) ? doData.boardRoster : [];
      if (roster.length === 0) {
        errors.push({ step: 2, field: "directorsOfficers", message: "Board of Directors & Officers roster is required" });
      }
    }
  } else if (family === "money") {
    const moneyData = quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || {};
    const eac = Number(moneyData?.estimatedAnnualCarrying || 0);
    const transitLimit = Number(moneyData?.transitLimitAot || 0);
    const safeLimit = Number(moneyData?.safeLimitOutsideHours || 0);
    const tillLimit = Number(moneyData?.openTillLimitBusinessHours || 0);
    if (eac <= 0 && transitLimit <= 0 && safeLimit <= 0 && tillLimit <= 0) {
      errors.push({ step: 2, field: "moneyInsurance", message: "At least one Cash-in-Transit (EAC/AOT) or Safe/Till storage limit is required" });
    }
  } else if (family === "credit") {
    const creditData = quoteData?.commercialTradeCredit || quoteData?.tradeCredit || {};
    const turnover = Number(creditData?.insurableTurnover || quoteData?.business?.annualRevenue || 0);
    if (turnover <= 0) {
      errors.push({ step: 2, field: "tradeCredit", message: "Gross insurable annual credit turnover is required for Trade Credit rating" });
    }
  }

  // Step 3: Liability & Limits Checks (Family-Specific)
  if (family === "liability") {
    const isMedMal = String(policyType || "").toLowerCase().includes("malpractice");
    const isPI = String(policyType || "").toLowerCase().includes("professional indemnity") || String(policyType || "").toLowerCase().includes("errors & omissions") || String(policyType || "").toLowerCase().includes("e&o") || String(policyType || "").toLowerCase().includes("professional liability");
    const isDO = String(policyType || "").toLowerCase().includes("directors & officers") || String(policyType || "").toLowerCase().includes("d&o") || String(policyType || "").toLowerCase().includes("directors and officers") || String(policyType || "").toLowerCase().includes("management liability");
    const liabilityData = quoteData?.liability || {};
    const glLimit = liabilityData?.glLimit || quoteData?.commercial?.liabilityLimitAoo || quoteData?.liabilityLimitAoo;
    if (isMedMal) {
      if (!glLimit) {
        errors.push({ step: 3, field: "glLimit", message: "Any One Claim (AOC) Indemnity Limit is required" });
      }
      if (!liabilityData?.retroactiveDate) {
        errors.push({ step: 3, field: "retroactiveDate", message: "Retroactive Date is mandatory for claims-made Medical Malpractice cover" });
      }
    } else if (isPI) {
      if (!glLimit) {
        errors.push({ step: 3, field: "glLimit", message: "Any One Claim (AOC) Limit of Indemnity is required" });
      }
      if (!liabilityData?.retroactiveDate) {
        errors.push({ step: 3, field: "retroactiveDate", message: "Retroactive Date is mandatory for claims-made Professional Indemnity cover" });
      }
    } else if (isDO) {
      if (!glLimit) {
        errors.push({ step: 3, field: "glLimit", message: "Any One Claim (AOC) / Each Wrongful Act Limit is required" });
      }
      if (!liabilityData?.retroactiveDate) {
        errors.push({ step: 3, field: "retroactiveDate", message: "Retroactive Date is mandatory for claims-made Directors & Officers cover" });
      }
    } else {
      if (!glLimit) {
        errors.push({ step: 3, field: "glLimit", message: "General Liability Occurrence Limit is required" });
      }
    }
  }

  return errors;
}

function getRegionDisplayName(region: RegionCode): string {
  const map: Record<RegionCode, string> = {
    IN: "India",
    MY: "Malaysia",
    SG: "Singapore",
    UAE: "United Arab Emirates",
    US: "United States",
    UK: "United Kingdom",
    PH: "Philippines",
    GLOBAL: "Global",
  };
  return map[region] || region;
}

export function resolveVehicleFieldValue(veh: Record<string, any>, ruleName: string): any {
  if (!veh) return undefined;
  if (veh[ruleName] !== undefined && veh[ruleName] !== "") return veh[ruleName];

  switch (ruleName) {
    case "yearOfManufacture":
    case "year":
      return veh.year ?? veh.yearOfManufacture;
    case "sumInsured":
      return veh.sumInsured ?? veh.marketValue ?? veh.idv ?? veh.agreedValue;
    case "vehicleRegNo":
      return veh.vehicleRegNo ?? veh.plateNo ?? veh.regNo ?? veh.regNumber;
    case "engineNo":
      return veh.engineNo ?? veh.engineNumber;
    case "chassisNo":
      return veh.chassisNo ?? veh.chassisNumber;
    case "rtoCode":
      return veh.rtoCode ?? veh.rtoCity;
    case "coeExpiry":
      return veh.coeExpiry;
    case "vin":
      return veh.vin ?? veh.vinNumber;
    default:
      return veh[ruleName];
  }
}

export function resolveDriverFieldValue(drv: Record<string, any>, ruleName: string): any {
  if (!drv) return undefined;
  if (drv[ruleName] !== undefined && drv[ruleName] !== "") return drv[ruleName];

  switch (ruleName) {
    case "driverDob":
    case "dob":
      return drv.dob ?? drv.driverDob ?? drv.birthDate ?? drv.dateOfBirth;
    case "nationalId":
      return drv.nationalId ?? drv.icNumber ?? drv.driverIcNo ?? drv.ssn ?? drv.nric ?? drv.emiratesId ?? drv.panNumber ?? drv.aadharNumber;
    case "drivingExperienceYears":
      return drv.drivingExperienceYears ?? drv.yearsLicensed ?? drv.experience;
    default:
      return drv[ruleName];
  }
}

