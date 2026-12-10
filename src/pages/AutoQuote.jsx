// src/pages/AutoQuote.jsx — PelSure Personal Lines
import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  ArrowClockwise, ArrowLeft, ArrowRight, Buildings, Car, Motorcycle, CaretDown,
  CaretLeft, CaretRight, Check, CheckCircle, ChatCircle,
  EnvelopeSimple, Export, FilePdf, FloppyDisk,
  MagnifyingGlass, Plus, Shield, ShieldCheck, Star, User, Warning, X, House, MapPin,
} from "@phosphor-icons/react";
import { WarningCircle } from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import FormField from "../components/shared/FormField";
import { useCurrency } from "../hooks/useCurrency";
import { useQuoteDraftRestore } from "../hooks/useQuoteDraftRestore";
import { validateFields, isValid, scrollToFirstError } from "../utils/validate";
import { FieldError } from "../components/FieldError";
import { SetupSection } from "./CommercialLines.jsx";
import ClientSidebarRail from "../components/clients/ClientSidebarRail.jsx";
import { showToast } from "../utils/showToast.js";
import { dbGetQuoteDrafts, dbInsertQuoteDraft, dbUpdateQuoteDraft } from "../db/queries.ts";
import { stableStringify } from "../db/useAppStore.db";
import { buildQuoteDraftPayload } from "../lib/quoteDraftPayload.js";
import {
  getDriverIdLabel,
  getDriverIdPlaceholder,
  getPlatePlaceholder,
  getGeoLimitPlaceholder,
  getMotorNcdOptions,
  getNcdLabel,
  getCarriersForCountry,
  getDwellingPolicyTypes,
  getDwellingPropertyTypes,
  getConstructionClasses,
  getPriorInsurerPlaceholder,
  getCityPlaceholder,
  getStatePlaceholder,
  getPostalCodeLabel,
  getPostalCodePlaceholder,
  getMortgageeBanks,
  isBuildingRequired,
  isContentsRequired,
} from "../config/quoteFieldHelper.js";
import {
  MOTOR_FIELDS,
  isFieldVisible,
  isFieldRequired,
  getFieldPlaceholder,
  getFieldOptions,
} from "../config/quoteFieldConfig";
import { validateMotorQuote } from "../utils/dynamicQuoteValidator";
import { validateIdNumber } from "../lib/validation/regionalRules.js";
import { verifyIdentityCrossMatch, extractIdentityMetadata } from "../lib/validation/idExtractors.js";
import CustomFieldsRenderer from "../components/shared/CustomFieldsRenderer";
import { fetchVehicleFromGovRegistry } from "../lib/registryConnectors/index.js";
import { formatDateHuman } from "../utils/formatDate.js";

function getDisplayName(c) {
  if (!c) return "Unknown";
  return c.displayName || c.name || c.fullName ||
    `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
    c.businessName || "Unknown";
}
function getInitials(n) {
  const safe = String(n || "").trim();
  if (!safe) return "??";
  return safe.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase() || "??";
}
function uid() { return Math.random().toString(36).slice(2, 9); }

const STEPS = [
  { key: "setup",     label: "Setup" },
  { key: "policy",    label: "Quote" },
  { key: "drivers",   label: "Drivers" },
  { key: "incidents", label: "Incidents" },
  { key: "coverage",  label: "Coverage"  },
  { key: "review",    label: "Review"    },
];

// Country-specific carriers
const CARRIERS_BY_COUNTRY = {
  US: [
    { id: "progressive", name: "Progressive", enabled: true,  isCustom: false },
    { id: "travelers",   name: "Travelers",   enabled: false, isCustom: false },
    { id: "nationwide",  name: "Nationwide",  enabled: false, isCustom: false },
    { id: "allstate",    name: "Allstate",    enabled: false, isCustom: false },
    { id: "geico",       name: "GEICO",       enabled: false, isCustom: false },
    { id: "statefarm",   name: "State Farm",  enabled: false, isCustom: false },
  ],
  IN: [
    { id: "bajaj",       name: "Bajaj",         enabled: true,  isCustom: false },
    { id: "hdfc",        name: "HDFC ERGO",     enabled: false, isCustom: false },
    { id: "icici",       name: "ICICI Lombard", enabled: false, isCustom: false },
    { id: "newindia",    name: "New India",     enabled: false, isCustom: false },
    { id: "reliancegeneral", name: "Reliance General", enabled: false, isCustom: false },
    { id: "futuregeneral",   name: "Future Generali",  enabled: false, isCustom: false },
  ],
  MY: [
    { id: "allianz",        name: "Allianz",              enabled: true,  isCustom: false },
    { id: "axa-affin",      name: "AXA Affin",            enabled: false, isCustom: false },
    { id: "berjaya-sompo",  name: "Berjaya Sompo",        enabled: false, isCustom: false },
    { id: "etiqa",          name: "Etiqa",                enabled: false, isCustom: false },
    { id: "kurnia",         name: "Kurnia",               enabled: false, isCustom: false },
    { id: "msig",           name: "MSIG",                 enabled: false, isCustom: false },
    { id: "pacific-orient", name: "Pacific & Orient",     enabled: false, isCustom: false },
    { id: "rhb-insurance",  name: "RHB Insurance",        enabled: false, isCustom: false },
    { id: "takaful-malaysia", name: "Takaful Malaysia",  enabled: false, isCustom: false },
    { id: "zurich",         name: "Zurich",               enabled: false, isCustom: false },
  ],
  SG: [
    { id: "directasia",  name: "Direct Asia", enabled: true,  isCustom: false },
    { id: "etiqa",       name: "ETIQA",       enabled: false, isCustom: false },
    { id: "axa",         name: "AXA",         enabled: false, isCustom: false },
    { id: "zurich",      name: "Zurich",      enabled: false, isCustom: false },
    { id: "oic",         name: "OIC",         enabled: false, isCustom: false },
    { id: "allians",     name: "Allianz",     enabled: false, isCustom: false },
  ],
  GB: [
    { id: "directline",  name: "Direct Line", enabled: true,  isCustom: false },
    { id: "aviva",       name: "Aviva",       enabled: false, isCustom: false },
    { id: "churchill",   name: "Churchill",   enabled: false, isCustom: false },
    { id: "sainsburys",  name: "Sainsbury's", enabled: false, isCustom: false },
    { id: "hastings",    name: "Hastings",    enabled: false, isCustom: false },
    { id: "elephant",    name: "Elephant",    enabled: false, isCustom: false },
  ],
};

function getDefaultCarriers(countryCode = "MY") {
  return getCarriersForCountry(countryCode);
}

const DEFAULT_CARRIERS = getCarriersForCountry("MY");
const RELATIONSHIPS   = ["Named Insured","Spouse","Child","Parent","Employee","Other"];
const VEHICLE_USES    = ["Private Car","Company Car","Motorcycle","Commercial Vehicle (Goods)","Commercial Vehicle (Passenger)","Special Type"];
const POLICY_TYPES    = ["Personal Auto","Commercial Auto","SR-22","Non-Owner"];
const BI_LIMITS       = ["25/50","50/100","100/300","250/500","500/1000"];
const PD_LIMITS       = ["25,000","50,000","100,000","300,000"];
const DEDUCTIBLES     = ["250","500","1,000","2,500","None"];
const VIOLATION_TYPES = ["Speeding","At-Fault Accident","Not-at-Fault Accident","DUI/DWI","Reckless Driving","Other"];
const NCD_OPTIONS     = ["0", "25", "30", "38.33", "45", "55"];
const DWELLING_COUNTRIES = [
  "India",
  "Malaysia",
  "Singapore",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
  "Global",
];
const COUNTRY_NAME_BY_CODE = {
  IN: "India",
  MY: "Malaysia",
  SG: "Singapore",
  GB: "United Kingdom",
  US: "United States",
  UAE: "United Arab Emirates",
};

function isDwellingType(value) {
  const s = String(value || "").toLowerCase();
  return (
    s.includes("dwelling") ||
    s.includes("householder") ||
    s.includes("houseowner") ||
    s.includes("homeowner") ||
    s.includes("home / dwelling") ||
    s.includes("bharat griha") ||
    s.includes("griha suvidha") ||
    s.includes("hdb fire") ||
    s.includes("rumahku") ||
    s.includes("homeshield") ||
    s.includes("home shield") ||
    s.includes("tiq home") ||
    s.includes("homeplus") ||
    /\b(?:ho-[1234568]|dp-[123])\b/i.test(s) ||
    (s.includes("fire") && !s.includes("commercial") && !s.includes("business") && !s.includes("industrial") && !s.includes("third party"))
  );
}

function canonicalPolicyType(pt) {
  if (!pt) return "Motor Vehicle";
  const str = String(pt).trim();
  const lower = str.toLowerCase();
  if (
    lower === "motorcycle" ||
    lower === "bike" ||
    lower.includes("two wheeler") ||
    lower.includes("two-wheeler") ||
    lower.includes("bike warrior") ||
    lower.includes("motor cyclist")
  ) {
    return "Motorcycle";
  }
  if (
    lower === "motor" ||
    lower === "motor vehicle" ||
    lower === "auto" ||
    lower === "personal auto" ||
    lower === "commercial auto" ||
    lower === "private car" ||
    lower === "car" ||
    lower === "vehicle" ||
    lower.includes("road warrior") ||
    lower.includes("motor") ||
    lower.includes("vehicle") ||
    lower.includes("driveshield") ||
    lower.includes("smartdrive") ||
    lower.includes("drivo") ||
    lower.includes("autoplus") ||
    lower.includes("motormax") ||
    lower.includes("z-driver") ||
    lower.includes("auto 360") ||
    lower.includes("ez-drive") ||
    lower.includes("own damage") ||
    lower.includes("saod") ||
    lower.includes("mulkiya") ||
    lower.includes("hayaza") ||
    lower.includes("green slip") ||
    lower === "comprehensive" ||
    lower.includes("third party")
  ) {
    return "Motor Vehicle";
  }
  if (isDwellingType(lower) || lower === "home" || lower === "homeowners") {
    return "Dwelling / Fire";
  }
  if (lower === "commercial" || lower === "commercial lines" || lower === "business") return "Commercial Lines";
  if (lower === "medical / health" || lower === "health" || lower.includes("health") || lower.includes("medical")) return "Medical / Health";
  if (lower === "life") return "Life Insurance";
  if (lower === "travel" || lower.includes("traveleasy") || lower.includes("smarttraveller")) return "Travel Insurance";
  return str.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}

function sanitizeQuoteDataForPolicyType(data, policyType) {
  let source = data;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source);
    } catch {
      source = {};
    }
  }
  if (!source || typeof source !== "object") source = {};

  const isMoto = policyType === "Motorcycle" || String(policyType || "").toLowerCase().includes("bike") || String(policyType || "").toLowerCase().includes("motorcycle");
  if (isDwellingType(policyType)) {
    return {
      ...source,
      drivers: { drivers: [], vehicles: [] },
      vehicles: [],
      incidents: {},
      business: {},
      assets: {},
      liability: {},
    };
  }

  const topVehicles = Array.isArray(source.vehicles)
    ? source.vehicles
    : (Array.isArray(source.drivers?.vehicles) ? source.drivers.vehicles : []);

  const normalizedDrivers = normalizeDriversSection(source.drivers, topVehicles);

  if (isMoto && Array.isArray(normalizedDrivers.vehicles)) {
    normalizedDrivers.vehicles = normalizedDrivers.vehicles.map((v) => ({
      ...v,
      use: "Motorcycle",
      vehicleSubuse: v.vehicleSubuse || "Private",
    }));
  }

  return {
    ...source,
    drivers: normalizedDrivers,
    vehicles: normalizedDrivers.vehicles,
    business: {},
    assets: {},
    liability: {},
  };
}

const HAS_DATA = (o) => o && Object.values(o).some((v) => v !== "" && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0));
const INPUT_CLS = "flex h-9 w-full rounded-sm border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/60 focus:ring-1 focus:ring-primary/20 hover:border-primary/40";
const CARD_CLS  = "rounded border border-border bg-card shadow-sm overflow-hidden";
const BTN_GHOST = "flex items-center justify-center rounded-sm border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer";

const pickNonEmpty = (draftSection, loadedSection) => (HAS_DATA(draftSection) ? draftSection : loadedSection);

function normalizeDriverEntry(driver = {}) {
  return {
    ...driver,
    firstName: driver.firstName ?? "",
    lastName: driver.lastName ?? "",
    gender: driver.gender ?? "",
    yearsLicensed: driver.yearsLicensed ?? "",
    relationship: driver.relationship ?? "Named Insured",
    licenseNumber: driver.licenseNumber ?? driver.licenseNum ?? "",
    licenseNum: driver.licenseNum ?? driver.licenseNumber ?? "",
    icNumber: driver.icNumber ?? driver.driverIcNo ?? "",
    driverIcNo: driver.driverIcNo ?? driver.icNumber ?? "",
  };
}

function normalizeDriversSection(section, fallbackVehicles = []) {
  const fallbackList = Array.isArray(fallbackVehicles) ? fallbackVehicles : [];

  if (Array.isArray(section)) {
    return {
      drivers: section.map((driver) => normalizeDriverEntry(driver)),
      vehicles: fallbackList.map((v) => ({ ...v })),
    };
  }

  if (!section || typeof section !== "object") {
    return { drivers: [], vehicles: fallbackList.map((v) => ({ ...v })) };
  }

  const existingVehicles = Array.isArray(section.vehicles) && section.vehicles.length > 0
    ? section.vehicles
    : fallbackList;

  return {
    ...section,
    drivers: Array.isArray(section.drivers) ? section.drivers.map((driver) => normalizeDriverEntry(driver)) : [],
    vehicles: existingVehicles.map((vehicle) => ({ ...vehicle })),
  };
}

function buildClientAddressSource(client, fallbackCountry = "") {
  if (!client) return null;
  if (typeof client === "string") {
    return {
      riskAddress: client,
      riskCity: "",
      riskState: "",
      postalCode: "",
      riskPostal: "",
      country: fallbackCountry,
    };
  }

  const riskAddress = [client.addressLine1, client.addressLine2].filter(Boolean).join(", ");

  return {
    riskAddress: client.riskAddress || riskAddress || "",
    riskCity: client.riskCity || client.city || "",
    riskState: client.riskState || client.stateProvince || client.state || "",
    postalCode: client.postalCode || "",
    riskPostal: client.riskPostal || client.postalCode || "",
    country: client.country || fallbackCountry || "",
  };
}

function prefillFromClient(client, policyType, regionName = "") {
  if (!client) return {};

  const clientDataParsed = typeof client.data === "string"
    ? (() => { try { return JSON.parse(client.data); } catch { return {}; } })()
    : (client.data || {});

  const appState = useAppStore.getState?.() || {};
  const leads = appState.leads || [];
  const linkedLead = (client.originLeadId && leads.find((l) => l.id === client.originLeadId))
    || leads.find((l) => l.matchedClientId === client.id || l.client_id === client.id || (client.id && l.clientId === client.id))
    || null;

  const leadDataParsed = linkedLead
    ? (typeof linkedLead.data === "string" ? (() => { try { return JSON.parse(linkedLead.data); } catch { return {}; } })() : (linkedLead.data || {}))
    : {};

  const clientVehicleData = client.vehicleData || clientDataParsed.vehicleData || null;

  const rawName = String(
    client.name ||
    client.displayName ||
    client.fullName ||
    client.personalInfo?.fullName ||
    clientDataParsed.name ||
    clientDataParsed.fullName ||
    linkedLead?.name ||
    [client.firstName || client.personalInfo?.firstName || clientDataParsed.firstName, client.lastName || client.personalInfo?.lastName || clientDataParsed.lastName].filter(Boolean).join(" ") ||
    ""
  ).trim();
  const nameParts = rawName ? rawName.split(/\s+/) : [];
  const combinedFL = [client.firstName, client.lastName].filter(Boolean).join(" ").trim();
  const flMatchesRaw = Boolean(combinedFL && rawName && combinedFL.toLowerCase() === rawName.toLowerCase());
  const firstName = flMatchesRaw
    ? ((client.firstName && client.firstName.trim()) || nameParts[0] || "")
    : (nameParts[0] || (client.firstName && client.firstName.trim()) || (client.personalInfo?.firstName && client.personalInfo.firstName.trim()) || "");
  const lastName = flMatchesRaw
    ? ((client.lastName && client.lastName.trim()) || nameParts.slice(1).join(" ") || "")
    : (nameParts.length > 1 ? nameParts.slice(1).join(" ") : ((client.lastName && client.lastName.trim()) || ""));
  const riskAddress = client.riskAddress || client.address || [client.addressLine1 || clientDataParsed.addressLine1, client.addressLine2 || clientDataParsed.addressLine2].filter(Boolean).join(", ") || linkedLead?.address || "";
  const relationship = client.relationship || client.personalInfo?.relationship || clientDataParsed.relationship || "Named Insured";
  const yearsLicensed = client.yearsLicensed ?? client.personalInfo?.yearsLicensed ?? client.drivingYears ?? client.licenseYears ?? clientDataParsed.yearsLicensed ?? "";
  const gender = client.gender ?? client.personalInfo?.gender ?? clientDataParsed.gender ?? linkedLead?.gender ?? "";
  const dob = client.dob || client.dateOfBirth || client.personalInfo?.dob || client.personalInfo?.dateOfBirth || clientDataParsed.dob || clientDataParsed.dateOfBirth || linkedLead?.dob || "";
  const idNumber = String(
    client.idNumber ||
    client.nric ||
    client.icNumber ||
    client.driverIcNo ||
    client.panNumber ||
    client.aadharNumber ||
    client.regulatorId ||
    client.personalInfo?.idNumber ||
    client.personalInfo?.nric ||
    client.personalInfo?.icNumber ||
    clientDataParsed.idNumber ||
    clientDataParsed.regulatorId ||
    clientDataParsed.nric ||
    clientDataParsed.panNumber ||
    clientDataParsed.aadharNumber ||
    linkedLead?.icNumber ||
    leadDataParsed?.icNumber ||
    ""
  ).trim();

  const idType = client.idType || client.personalInfo?.idType || clientDataParsed.idType || "";
  const licenseNumber = String(
    client.licenseNumber ||
    client.licenseNum ||
    client.drivingLicense ||
    client.driverLicenseNo ||
    client.personalInfo?.licenseNumber ||
    client.personalInfo?.licenseNum ||
    client.personalInfo?.drivingLicense ||
    clientDataParsed.licenseNumber ||
    clientDataParsed.licenseNum ||
    clientDataParsed.drivingLicense ||
    clientDataParsed.driverLicenseNo ||
    linkedLead?.licenseNumber ||
    linkedLead?.licenseNum ||
    linkedLead?.drivingLicense ||
    linkedLead?.driverLicenseNo ||
    leadDataParsed?.licenseNumber ||
    leadDataParsed?.licenseNum ||
    leadDataParsed?.drivingLicense ||
    clientVehicleData?.licenseNumber ||
    clientVehicleData?.licenseNum ||
    (idType && String(idType).toLowerCase().includes("driver") ? idNumber : "") ||
    ""
  ).trim();

  // Vehicle extraction
  const isMoto = policyType === "Motorcycle" || String(policyType || "").toLowerCase().includes("bike") || String(policyType || "").toLowerCase().includes("motorcycle");

  const plate = String(
    clientVehicleData?.vehiclePlate ||
    clientVehicleData?.plateNumber ||
    clientVehicleData?.plate ||
    clientVehicleData?.regNo ||
    linkedLead?.vehiclePlate ||
    linkedLead?.vehicle_plate ||
    linkedLead?.plateNumber ||
    leadDataParsed?.vehiclePlate ||
    leadDataParsed?.plateNumber ||
    client.vehiclePlate ||
    client.plateNumber ||
    clientDataParsed.vehiclePlate ||
    clientDataParsed.plateNumber ||
    ""
  ).trim();

  const make = String(
    clientVehicleData?.make ||
    clientVehicleData?.vehicleMake ||
    linkedLead?.vehicleMake ||
    linkedLead?.vehicle_make ||
    linkedLead?.make ||
    leadDataParsed?.vehicleMake ||
    leadDataParsed?.make ||
    client.vehicleMake ||
    client.make ||
    clientDataParsed.vehicleMake ||
    clientDataParsed.make ||
    ""
  ).trim();

  const model = String(
    clientVehicleData?.model ||
    clientVehicleData?.vehicleModel ||
    linkedLead?.vehicleModel ||
    linkedLead?.vehicle_model ||
    linkedLead?.model ||
    leadDataParsed?.vehicleModel ||
    leadDataParsed?.model ||
    client.vehicleModel ||
    client.model ||
    clientDataParsed.vehicleModel ||
    clientDataParsed.model ||
    ""
  ).trim();

  const year = String(
    clientVehicleData?.year ||
    clientVehicleData?.vehicleYear ||
    linkedLead?.vehicleYear ||
    linkedLead?.vehicle_year ||
    linkedLead?.year ||
    leadDataParsed?.vehicleYear ||
    leadDataParsed?.year ||
    client.vehicleYear ||
    client.year ||
    clientDataParsed.vehicleYear ||
    clientDataParsed.year ||
    ""
  ).trim();

  const engineNo = String(
    clientVehicleData?.engineNo ||
    clientVehicleData?.engineNumber ||
    linkedLead?.engineNumber ||
    linkedLead?.engine_number ||
    leadDataParsed?.engineNumber ||
    client.engineNumber ||
    clientDataParsed.engineNumber ||
    ""
  ).trim();

  const chassisNo = String(
    clientVehicleData?.chassisNo ||
    clientVehicleData?.chassisNumber ||
    clientVehicleData?.vin ||
    linkedLead?.chassisNumber ||
    linkedLead?.chassis_number ||
    linkedLead?.vin ||
    leadDataParsed?.chassisNumber ||
    leadDataParsed?.vin ||
    client.chassisNumber ||
    clientDataParsed.chassisNumber ||
    ""
  ).trim();

  const cubicCapacity = String(
    clientVehicleData?.cubicCapacity ||
    clientVehicleData?.engineCapacity ||
    clientVehicleData?.cc ||
    linkedLead?.cubicCapacity ||
    linkedLead?.engineCapacity ||
    leadDataParsed?.cubicCapacity ||
    client.cubicCapacity ||
    clientDataParsed.cubicCapacity ||
    ""
  ).trim();

  const marketValue = String(
    clientVehicleData?.marketValue ||
    clientVehicleData?.sumInsured ||
    linkedLead?.sumInsured ||
    linkedLead?.marketValue ||
    linkedLead?.estimatedValue ||
    leadDataParsed?.sumInsured ||
    leadDataParsed?.marketValue ||
    client.sumInsured ||
    client.marketValue ||
    clientDataParsed.sumInsured ||
    clientDataParsed.marketValue ||
    ""
  ).trim();

  const ncd = String(
    clientVehicleData?.ncd ??
    linkedLead?.ncd ??
    leadDataParsed?.ncd ??
    client.ncd ??
    clientDataParsed.ncd ??
    ""
  ).replace("%", "").trim();

  const coverType = String(
    clientVehicleData?.coverageType ||
    linkedLead?.coverageType ||
    leadDataParsed?.coverageType ||
    client.coverageType ||
    clientDataParsed.coverageType ||
    "Comprehensive"
  ).trim();

  const windscreen = String(
    clientVehicleData?.windscreen ??
    linkedLead?.windscreen ??
    leadDataParsed?.windscreen ??
    client.windscreen ??
    clientDataParsed.windscreen ??
    ""
  ).trim();

  const specialPerils = Boolean(
    clientVehicleData?.specialPerils ??
    linkedLead?.specialPerils ??
    leadDataParsed?.specialPerils ??
    client.specialPerils ??
    clientDataParsed.specialPerils
  );

  const llop = Boolean(
    clientVehicleData?.llop ??
    linkedLead?.llop ??
    leadDataParsed?.llop ??
    client.llop ??
    clientDataParsed.llop
  );

  const todayNow = new Date();
  const todayStr = `${todayNow.getFullYear()}-${String(todayNow.getMonth() + 1).padStart(2, "0")}-${String(todayNow.getDate()).padStart(2, "0")}`;
  const nextYearStr = `${todayNow.getFullYear() + 1}-${String(todayNow.getMonth() + 1).padStart(2, "0")}-${String(todayNow.getDate()).padStart(2, "0")}`;

  const rawEff = String(
    clientVehicleData?.effectiveDate ||
    linkedLead?.effectiveDate ||
    leadDataParsed?.effectiveDate ||
    client.effectiveDate ||
    clientDataParsed.effectiveDate ||
    ""
  ).trim();

  // If effective date is missing or in the past, default to today
  const effectiveDate = (!rawEff || rawEff < todayStr) ? todayStr : rawEff;

  const rawExp = String(
    clientVehicleData?.expiryDate ||
    linkedLead?.expiryDate ||
    leadDataParsed?.expiryDate ||
    client.expiryDate ||
    clientDataParsed.expiryDate ||
    ""
  ).trim();

  // If expiry date is missing or not after effective date, default to 1 year after effectiveDate
  let expiryDate = rawExp;
  if (!expiryDate || expiryDate <= effectiveDate) {
    try {
      const [ey, em, ed] = effectiveDate.split("-").map(Number);
      expiryDate = `${ey + 1}-${String(em).padStart(2, "0")}-${String(ed).padStart(2, "0")}`;
    } catch {
      expiryDate = nextYearStr;
    }
  }

  const hasVehicleDetails = Boolean(plate || make || model || year || engineNo || chassisNo || marketValue);
  const prefillVehicle = hasVehicleDetails ? {
    ...blankVehicle(isMoto),
    vehicleRegNo: plate.toUpperCase(),
    make,
    model,
    year,
    engineNo,
    chassisNo,
    cubicCapacity,
    marketValue,
    ncd,
    ownership: "Owned",
    primaryUse: "Personal",
    use: isMoto ? "Motorcycle" : "Private Car",
    coverType: coverType || "Comprehensive",
    vehicleSubuse: isMoto ? "Private" : "",
    previousPolicyNo: "",
  } : null;

  return {
    clientId: client.id,
    clientName: client.fullName || client.displayName || client.name || getDisplayName(client),
    clientPhone: client.phone || clientDataParsed.phone || linkedLead?.phone || "",
    clientEmail: client.email || clientDataParsed.email || linkedLead?.email || "",
    clientIdType: idType,
    clientIdNo: idNumber,
    licenseNumber: licenseNumber || "",
    licenseNum: licenseNumber || "",
    drivers: [{
      id: uid(),
      firstName,
      lastName,
      dob,
      gender: gender ? (String(gender).toLowerCase().startsWith("f") ? "Female" : "Male") : "Male",
      icNumber: idNumber,
      driverIcNo: idNumber,
      yearsLicensed: yearsLicensed || "",
      relationship: relationship || "Named Insured",
      licenseNumber: licenseNumber || "",
      licenseNum: licenseNumber || "",
    }],
    vehicles: prefillVehicle ? [prefillVehicle] : [],
    coverage: {
      comprehensive: "500",
      coverType: coverType || "Comprehensive",
      windscreen: windscreen || "",
      specialPerils: Boolean(specialPerils),
      llop: Boolean(llop),
    },
    effectiveDate,
    expiryDate,
    ncd,
    riskAddress,
    riskCity: client.riskCity ?? client.city ?? clientDataParsed.city ?? linkedLead?.city ?? "",
    riskState: client.riskState ?? client.state ?? clientDataParsed.state ?? clientDataParsed.stateProvince ?? linkedLead?.state ?? "",
    riskPostal: client.riskPostal ?? client.postalCode ?? clientDataParsed.postalCode ?? linkedLead?.postalCode ?? "",
    postalCode: client.postalCode ?? clientDataParsed.postalCode ?? linkedLead?.postalCode ?? "",
    riskCountry: regionName || client.country || clientDataParsed.country || "",
    businessName: client.name ?? clientDataParsed.businessName ?? "",
    industry: client.businessType ?? client.industry ?? clientDataParsed.industry ?? "",
    annualRevenue: client.annualRevenue ?? client.turnover ?? clientDataParsed.annualTurnover ?? clientDataParsed.income ?? "",
    employeeCount: client.employees ?? client.employeeCount ?? clientDataParsed.numEmployees ?? clientDataParsed.employees ?? "",
    businessDescription: client.businessDescription ?? clientDataParsed.businessDescription ?? "",
    priorInsurer: client.currentInsurer ?? clientDataParsed.currentInsurer ?? clientDataParsed.insurer ?? "",
    preferredInsurer: client.preferredInsurer ?? client.preferredCarrier ?? clientDataParsed.preferredInsurer ?? "",
  };
}

function Toggle({ checked, onChange }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onChange(!checked)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onChange(!checked)}
      style={{
        position:        "relative",
        display:         "inline-flex",
        alignItems:      "center",
        width:           "36px",
        height:          "20px",
        borderRadius:    "999px",
        cursor:          "pointer",
        flexShrink:      0,
        boxSizing:       "border-box",
        transition:      "background-color 0.2s, border-color 0.2s",
        backgroundColor: checked ? "hsl(var(--primary))" : "rgba(100,116,139,0.25)",
        border:          checked ? "1px solid hsl(var(--primary))" : "1px solid rgba(100,116,139,0.55)",
      }}
    >
      <div style={{
        position:        "absolute",
        width:           "14px",
        height:          "14px",
        borderRadius:    "50%",
        transition:      "transform 0.2s, background-color 0.2s",
        backgroundColor: checked ? "#ffffff" : "rgba(100,116,139,0.85)",
        transform:       checked ? "translateX(16px)" : "translateX(2px)",
      }} />
    </div>
  );
}

function FieldWrap({ label, name, required, children, className = "", error = "" }) {
  const fieldKey = name || (label ? String(label).toLowerCase().replace(/[^a-z0-9]/g, "_") : "");
  return (
    <div data-field={fieldKey} className={"flex flex-col gap-1 " + className}>
      {label && <label className="text-xs font-medium text-muted-foreground">{label}{required && <span className="ml-0.5 text-destructive font-bold">*</span>}</label>}
      {children}
      {error && <span className="text-[11px] text-destructive leading-tight">{error}</span>}
    </div>
  );
}

function PolicyTypePlaceholderSection({ policyType, client }) {
  return (
    <div className={CARD_CLS + " border-dashed"}>
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-foreground">{policyType || "Policy"} setup</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          This policy type does not have a dedicated wizard yet, so the generic quote shell is shown instead.
        </p>
      </div>
      <div className="grid gap-3 px-4 py-4 text-sm text-muted-foreground md:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-[0.08em]">Client</p>
          <p className="mt-1 text-foreground">{client?.fullName || client?.name || "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.08em]">Email</p>
          <p className="mt-1 text-foreground">{client?.email || "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.08em]">Phone</p>
          <p className="mt-1 text-foreground">{client?.phone || "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.08em]">Address</p>
          <p className="mt-1 text-foreground">{client?.address || client?.riskAddress || "—"}</p>
        </div>
      </div>
    </div>
  );
}

const MONTHS_CAL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_CAL = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const MONTH_MAP_CAL = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function parseDateInput(raw) {
  if (!raw) return "";
  const s = String(raw).trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const textMatch1 = s.match(/^(\d{1,2})[\s\-\,\.\/]+([a-zA-Z]+)[\s\-\,\.\/]+(\d{4})$/);
  if (textMatch1) {
    const [, d, mStr, y] = textMatch1;
    const mNum = MONTH_MAP_CAL[mStr.toLowerCase()];
    if (mNum) return `${y}-${String(mNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const textMatch2 = s.match(/^([a-zA-Z]+)[\s\-\,\.\/]+(\d{1,2})[\s\-\,\.\/]+(\d{4})$/);
  if (textMatch2) {
    const [, mStr, d, y] = textMatch2;
    const mNum = MONTH_MAP_CAL[mStr.toLowerCase()];
    if (mNum) return `${y}-${String(mNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  try {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      if (y >= 1900 && y <= 2100) {
        return `${y}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }
    }
  } catch {}
  return null;
}

function formatDateDisplay(iso) {
  if (!iso) return "";
  return formatDateHuman(iso);
}

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function addOneYear(iso) {
  if (!iso) return "";
  const clean = parseDateInput(iso);
  if (!clean) return "";
  const [y, m, d] = clean.split("-").map(Number);
  const targetYear = y + 1;
  const maxDays = getDaysInMonth(targetYear, m - 1);
  const targetDay = Math.min(d, maxDays);
  return `${targetYear}-${String(m).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
}

function isoToParts(iso) {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
}

function getCalendarPosition(anchorEl) {
  if (!anchorEl || typeof window === "undefined") return null;
  const r = anchorEl.getBoundingClientRect();
  if (r.width === 0 && r.height === 0 && r.top === 0 && r.left === 0) return null;
  const popupW = 264;
  const popupH = 304;
  const spaceBelow = window.innerHeight - r.bottom;
  const openAbove = spaceBelow < popupH && r.top > popupH;
  let top = openAbove ? r.top - popupH - 2 : r.bottom + 4;
  let left = r.left;
  if (left + popupW > window.innerWidth - 8) {
    left = Math.max(8, window.innerWidth - popupW - 8);
  }
  if (left < 8) left = 8;
  top = Math.max(8, Math.min(top, window.innerHeight - popupH - 8));
  return { top, left, width: popupW };
}

function CalendarPopup({ value, onChange, onClose, anchorRef, minDate, maxDate }) {
  const today = new Date();
  const parts = isoToParts(value);
  const [viewYear, setViewYear] = useState(parts?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(parts?.month ?? today.getMonth());
  const [mode, setMode] = useState("days");
  const popupRef = useRef(null);
  const yearBase = Math.floor(viewYear / 16) * 16;
  const [pos, setPos] = useState(() => getCalendarPosition(anchorRef?.current));

  useLayoutEffect(() => {
    const handleReposition = () => {
      const p = getCalendarPosition(anchorRef?.current);
      if (p) setPos(p);
    };
    handleReposition();
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [anchorRef]);

  useEffect(() => {
    const handler = (e) => {
      if (
        popupRef.current && !popupRef.current.contains(e.target) &&
        anchorRef.current && !anchorRef.current.contains(e.target)
      ) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [anchorRef, onClose]);

  if (!pos) return null;

  const firstDow = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const cells = [];
  for (let i = 0; i < firstDow; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const selParts = isoToParts(value);
  const isSelected = (d) => selParts && d && selParts.year === viewYear && selParts.month === viewMonth && selParts.day === d;
  const isToday = (d) => d && today.getFullYear() === viewYear && today.getMonth() === viewMonth && today.getDate() === d;
  const BTN = "border-none bg-transparent cursor-pointer transition-colors";

  const selectDay = (day) => {
    onChange(`${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    onClose();
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return createPortal(
    <div
      ref={popupRef}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed z-[9999] overflow-hidden rounded border border-border bg-card shadow-2xl pointer-events-auto"
      style={{ top: pos.top, left: pos.left, width: pos.width }}
    >
      <div className="flex items-center justify-between border-b border-border px-2 py-2">
        {mode === "days" ? (
          <button type="button" onClick={prevMonth} className={`flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground ${BTN}`}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        ) : (
          <div className="w-7" />
        )}
        <div className="flex items-center gap-0.5">
          <button type="button" onClick={() => setMode((m) => (m === "months" ? "days" : "months"))} className={`h-7 px-2 rounded-sm text-sm font-semibold text-foreground hover:bg-muted ${BTN}`}>
            {MONTHS_CAL[viewMonth]}
          </button>
          <button type="button" onClick={() => setMode((m) => (m === "years" ? "days" : "years"))} className={`h-7 px-2 rounded-sm text-sm font-semibold text-foreground hover:bg-muted ${BTN}`}>
            {viewYear}
          </button>
        </div>
        {mode === "days" ? (
          <button type="button" onClick={nextMonth} className={`flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground ${BTN}`}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        ) : (
          <div className="w-7" />
        )}
      </div>

      {mode === "days" && (
        <div className="p-2">
          <div className="grid grid-cols-7 mb-1">
            {DAYS_CAL.map((d) => (
              <div key={d} className="flex h-7 items-center justify-center text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px">
            {cells.map((day, i) => {
              const sel = isSelected(day);
              const tod = isToday(day);
              const dayIso = day ? `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` : null;
              const isOutOfRange = !day || Boolean((minDate && dayIso < minDate) || (maxDate && dayIso > maxDate));
              return (
                <button
                  key={i}
                  type="button"
                  disabled={isOutOfRange}
                  onClick={() => day && !isOutOfRange && selectDay(day)}
                  className={`h-8 w-full flex items-center justify-center rounded-sm text-sm ${BTN} ${!day ? "invisible" : ""} ${
                    isOutOfRange
                      ? "opacity-25 cursor-not-allowed text-muted-foreground pointer-events-none"
                      : !sel && !tod
                      ? "text-foreground hover:bg-muted"
                      : ""
                  }`}
                  style={
                    sel
                      ? { background: "hsl(var(--primary))", color: "var(--primary-foreground)", fontWeight: 700 }
                      : tod && !isOutOfRange
                        ? { color: "hsl(var(--primary))", fontWeight: 600, outline: "1px solid hsl(var(--primary)/0.4)", outlineOffset: "-1px" }
                        : {}
                  }
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === "months" && (
        <div className="grid grid-cols-3 gap-1 p-3">
          {MONTHS_CAL.map((m, i) => {
            const sel = i === viewMonth;
            const mStart = `${viewYear}-${String(i + 1).padStart(2, "0")}-01`;
            const lastDay = getDaysInMonth(viewYear, i);
            const mEnd = `${viewYear}-${String(i + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
            const isMonthOutOfRange = Boolean((maxDate && mStart > maxDate) || (minDate && mEnd < minDate));
            return (
              <button
                key={m}
                type="button"
                disabled={isMonthOutOfRange}
                onClick={() => {
                  if (!isMonthOutOfRange) {
                    setViewMonth(i);
                    setMode("days");
                  }
                }}
                className={`h-9 rounded-sm text-sm font-medium ${BTN} ${
                  isMonthOutOfRange
                    ? "opacity-25 cursor-not-allowed text-muted-foreground pointer-events-none"
                    : !sel
                    ? "text-foreground hover:bg-muted"
                    : ""
                }`}
                style={sel ? { background: "hsl(var(--primary))", color: "var(--primary-foreground)", fontWeight: 700 } : {}}
              >
                {m.slice(0, 3)}
              </button>
            );
          })}
        </div>
      )}

      {mode === "years" && (
        <div className="p-2">
          <div className="mb-2 flex items-center justify-between px-1">
            <button type="button" onClick={() => setViewYear((y) => y - 16)} className={`flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted ${BTN}`}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <span className="text-xs text-muted-foreground">{yearBase} - {yearBase + 15}</span>
            <button type="button" onClick={() => setViewYear((y) => y + 16)} className={`flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted ${BTN}`}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: 16 }, (_, i) => yearBase + i).map((y) => {
              const sel = y === viewYear;
              const yStart = `${y}-01-01`;
              const yEnd = `${y}-12-31`;
              const isYearOutOfRange = Boolean((maxDate && yStart > maxDate) || (minDate && yEnd < minDate));
              return (
                <button
                  key={y}
                  type="button"
                  disabled={isYearOutOfRange}
                  onClick={() => {
                    if (!isYearOutOfRange) {
                      setViewYear(y);
                      setMode("days");
                    }
                  }}
                  className={`h-9 rounded-sm text-sm font-medium ${BTN} ${
                    isYearOutOfRange
                      ? "opacity-25 cursor-not-allowed text-muted-foreground pointer-events-none"
                      : !sel
                      ? "text-foreground hover:bg-muted"
                      : ""
                  }`}
                  style={sel ? { background: "hsl(var(--primary))", color: "var(--primary-foreground)", fontWeight: 700 } : {}}
                >
                  {y}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border px-3 py-1.5">
        <span className="text-[11px] text-muted-foreground">Click month/year to jump</span>
        <button
          type="button"
          onClick={() => {
            const t = new Date();
            setViewYear(t.getFullYear());
            setViewMonth(t.getMonth());
            setMode("days");
          }}
          className={`text-xs font-medium ${BTN}`}
          style={{ color: "hsl(var(--primary))" }}
        >
          Today
        </button>
      </div>
    </div>,
    document.body
  );
}

function DateInput({ value, onChange, minDate, maxDate }) {
  const wrapRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value ? formatDateDisplay(value) : "");

  useEffect(() => {
    if (!editing) setText(value ? formatDateDisplay(value) : "");
  }, [value, editing]);

  const commit = (raw) => {
    setEditing(false);
    const parsed = parseDateInput(raw);
    if (parsed === null) {
      setText(value ? formatDateDisplay(value) : "");
      return;
    }
    if (parsed !== value) onChange(parsed);
    setText(parsed ? formatDateDisplay(parsed) : "");
  };

  return (
    <div ref={wrapRef} className="relative flex items-center" style={{ minWidth: 0 }}>
      <input
        type="text"
        value={editing ? text : value ? formatDateDisplay(value) : text}
        onFocus={() => {
          setEditing(true);
          setText(value || "");
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(e.target.value);
          }
          if (e.key === "Escape") {
            setEditing(false);
            setText(value ? formatDateDisplay(value) : "");
            setOpen(false);
          }
        }}
        placeholder="DD/MM/YYYY or YYYY-MM-DD"
        className={INPUT_CLS + " pr-8"}
        style={{ minWidth: 0 }}
        autoComplete="off"
      />
      <button
        type="button"
        tabIndex={-1}
        title="Pick date"
        onClick={() => setOpen((o) => !o)}
        className="absolute right-2 flex h-5 w-5 items-center justify-center border-none bg-transparent p-0 text-white/95 transition-colors hover:text-white cursor-pointer"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>
      {open && (
        <CalendarPopup
          value={value}
          minDate={minDate}
          maxDate={maxDate}
          anchorRef={wrapRef}
          onChange={(iso) => {
            onChange(iso);
            setText(formatDateDisplay(iso));
            setEditing(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function Field({ label, name, required, type = 'text', value, onChange, placeholder, className, prefix, disabled = false, step, min, max, maxLength, error }) {
  if (type === 'date') return (
    <FieldWrap label={label} name={name} required={required} className={className} error={error}>
      <DateInput value={value} onChange={onChange} minDate={min} maxDate={max} />
    </FieldWrap>
  )
  return (
    <FieldWrap label={label} name={name} required={required} className={className} error={error}>
      {prefix ? (
        <div className="flex items-center border border-border rounded-md overflow-hidden">
          <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap select-none">{prefix}</span>
          <input
            name={name}
            type={type}
            step={step}
            min={min}
            max={max}
            maxLength={maxLength}
            value={value}
            disabled={disabled}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            className={`flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            style={{ textAlign: 'left', direction: 'ltr' }}
          />
        </div>
      ) : (
        <div className="relative">
          <input
            name={name}
            type={type}
            step={step}
            min={min}
            max={max}
            maxLength={maxLength}
            value={value}
            disabled={disabled}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            className={INPUT_CLS + (type === 'number' ? " text-left" : "") + (disabled ? " cursor-not-allowed opacity-60" : "")}
          />
        </div>
      )}
    </FieldWrap>
  )
}

function Dropdown({ label, name, required, value, onChange, options, placeholder = "Select", className = "", disabled = false }) {
  const [open, setOpen] = useState(false);
  const [maxListHeight, setMaxListHeight] = useState(208);
  const [pos,  setPos]  = useState({ top: 0, bottom: undefined, left: 0, width: 0 });
  const btnRef  = useRef(null);
  const listRef = useRef(null);

  const updatePosition = () => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const spaceAbove = r.top;
    const preferredHeight = 220;
    const openAbove = spaceBelow < preferredHeight && spaceAbove > spaceBelow;
    const computedMaxHeight = Math.max(120, Math.floor((openAbove ? spaceAbove : spaceBelow) - 16));
    setMaxListHeight(computedMaxHeight);

    const width = Math.max(r.width, 180);
    let left = r.left;
    if (left + width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - width - 8);
    }
    left = Math.max(8, left);

    setPos({
      top: openAbove ? undefined : r.bottom + 4,
      bottom: openAbove ? window.innerHeight - r.top + 4 : undefined,
      left,
      width: r.width,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const close = (e) => {
      const inBtn  = btnRef.current  && btnRef.current.contains(e.target);
      const inList = listRef.current && listRef.current.contains(e.target);
      if (!inBtn && !inList) setOpen(false);
    };
    const handleScrollOrResize = () => updatePosition();
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open]);

  const toggle = () => {
    if (disabled) return;
    if (!open) updatePosition();
    setOpen((p) => !p);
  };

  const select = (v) => { onChange(v); setOpen(false); };
  const safeOptions = Array.isArray(options) ? options.filter((o) => o !== null && o !== undefined) : [];
  const getLabel = (v) => {
    const m = safeOptions.find((o) => (typeof o === "string" ? o : o.value) === v);
    return m ? (typeof m === "string" ? m : m.label) : null;
  };

  return (
    <FieldWrap label={label} name={name} required={required} className={className}>
      <button ref={btnRef} type="button" onClick={toggle}
        disabled={disabled}
        className={INPUT_CLS + " flex items-center justify-between gap-2 cursor-pointer " + (open ? "border-primary/60 ring-1 ring-primary/20" : "") + (disabled ? " cursor-not-allowed opacity-60" : "") }>
        <span className={"truncate " + (value ? "" : "text-muted-foreground")}>
          {value ? (getLabel(value) ?? value) : placeholder}
        </span>
        <CaretDown size={12} className="shrink-0 text-muted-foreground transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }} />
      </button>
      {open && createPortal(
        <div ref={listRef}
          style={{ 
            position: "fixed",
            top: pos.top,
            bottom: pos.bottom,
            left: pos.left,
            width: pos.width, 
            zIndex: 99999,
            backgroundColor: "hsl(var(--card))"
          }}
          className="rounded border border-border bg-card shadow-2xl">
          <div className="overflow-y-auto py-1" style={{ maxHeight: maxListHeight }}>
            {safeOptions.map((o, idx) => {
              const v = typeof o === "string" ? o : (o.value ?? idx);
              const l = typeof o === "string" ? o : (o.label ?? String(v));
              const sel = v === value;
              return (
                <button key={`${v}-${idx}`} type="button"
                  onMouseDown={(e) => { e.preventDefault(); select(v); }}
                  className={"w-full flex items-center justify-between px-3 py-1.5 text-sm cursor-pointer border-none transition-colors " + (sel ? "font-medium" : "bg-transparent text-foreground hover:bg-muted/50")}
                  style={sel ? { background: "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)", color: "hsl(var(--primary))" } : {}}>
                  <span>{l}</span>
                  {sel && <Check size={11} style={{ color: "hsl(var(--primary))" }} />}
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </FieldWrap>
  );
}

function SectionCard({ icon, title, subtitle, children }) {
  return (
    <div className={CARD_CLS}>
      <div className="flex items-center gap-2.5 px-4 py-2.5 border-b border-border">
        <div className="flex h-7 w-7 items-center justify-center rounded-sm shrink-0" style={{ background: "color-mix(in srgb, hsl(var(--primary)) 15%, transparent)" }}>
          <span style={{ color: "hsl(var(--primary))" }}>{icon}</span>
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function CollapsibleCard({ icon, color, title, badge, onRemove, children }) {
  const [exp, setExp] = useState(true);
  return (
    <div className={CARD_CLS + " bg-background"}>
      <div role="button" tabIndex={0} onClick={() => setExp((p) => !p)}
        onKeyDown={(e) => e.key === "Enter" && setExp((p) => !p)}
        className="w-full flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-muted/30 transition-colors select-none">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-sm" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>{icon}</div>
          <span className="text-sm font-semibold text-foreground">{title}</span>
          {badge && <span className="text-[11px] px-1.5 py-0.5 rounded-sm" style={{ background: `color-mix(in srgb, ${color} 10%, transparent)`, color }}>{badge}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }}
            className="flex h-6 w-6 items-center justify-center rounded-sm hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer border-none bg-transparent">
            <X size={12} />
          </button>
          <CaretDown size={13} className="text-muted-foreground transition-transform duration-200" style={{ transform: exp ? "rotate(180deg)" : "rotate(0deg)" }} />
        </div>
      </div>
      {exp && <div className="grid grid-cols-2 gap-3 px-4 pb-4 border-t border-border pt-3 bg-muted/10">{children}</div>}
    </div>
  );
}

function AddCarrierModal({ onAdd, onClose }) {
  const [name,  setName]  = useState("");
  const [site,  setSite]  = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleAdd = () => {
    if (!name.trim()) { setError("Carrier name is required"); return; }
    onAdd({ id: "custom_" + Date.now(), name: name.trim(), website: site.trim() || null, enabled: true, isCustom: true });
    onClose();
  };
  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.55)" }}
    >
      <div className="w-full max-w-sm rounded border border-border bg-card shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <p className="text-sm font-semibold text-foreground">Add Offline Carrier</p>
            <p className="text-xs text-muted-foreground mt-0.5">No plugin — broker visits site manually</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-sm hover:bg-muted text-muted-foreground cursor-pointer border-none bg-transparent"><X size={14} /></button>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3">
          <FieldWrap label="Carrier Name *">
            <input autoFocus className={INPUT_CLS} value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder="e.g. HDFC ERGO, Bajaj Allianz" />
            {error && <span className="text-[11px] text-destructive">{error}</span>}
          </FieldWrap>
          <FieldWrap label="Website / Portal URL">
            <input className={INPUT_CLS} value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://carrier-portal.com" />
            <p className="text-[11px] text-muted-foreground">Shown as a link on the results page</p>
          </FieldWrap>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-border">
          <button type="button" onClick={onClose} className="inline-flex items-center h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium text-foreground hover:bg-muted cursor-pointer transition-colors">Cancel</button>
          <button type="button" onClick={handleAdd}
            className="inline-flex items-center gap-1.5 h-8 px-4 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90"
            style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
            <Check size={13} /> Add Carrier
          </button>
        </div>
      </div>
    </div>
  );
}

function ClientSidebar(props) {
  return <ClientSidebarRail {...props} />;
}

function StepBar({ current, completion = {}, onSelect, policyType, stepStatusMap = null }) {
  const isDwelling = isDwellingType(policyType);
  return (
    <div className="shrink-0 border-b border-border bg-card">
      <div className="flex items-stretch overflow-x-auto">
        {STEPS.map((step, i) => {
          const isActive = i === current;
          const status = stepStatusMap?.[step.key];
          const hasError = status ? Boolean(status.hasError) : completion[step.key] === "error";
          const isDone = status
            ? Boolean(status.isDone) && !hasError
            : (completion[step.key] === "complete" || (completion[step.key] === "partial" && i < current)) && !hasError;
          const circleBg = isActive
            ? "hsl(var(--primary))"
            : hasError
            ? "color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)"
            : isDone
            ? "color-mix(in srgb, #22c55e 18%, transparent)"
            : "hsl(var(--muted))";
          const circleColor = isActive
            ? "var(--primary-foreground)"
            : hasError
            ? "hsl(var(--destructive))"
            : isDone
            ? "#22c55e"
            : "var(--muted-foreground)";
          return (
            <button key={step.key} type="button" onClick={() => onSelect(i)}
              className="relative flex items-center gap-2 px-4 py-3 cursor-pointer border-none bg-transparent transition-colors hover:bg-muted/30 whitespace-nowrap shrink-0">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: circleBg, color: circleColor }}>
                {hasError && !isActive ? (
                  <Warning size={12} weight="fill" />
                ) : isDone && !isActive ? (
                  <Check size={11} weight="bold" />
                ) : (
                  i + 1
                )}
              </div>
              <span
                className="text-xs font-medium"
                style={{
                  color: isActive
                    ? "hsl(var(--primary))"
                    : hasError
                    ? "hsl(var(--destructive))"
                    : isDone
                    ? "#22c55e"
                    : "var(--muted-foreground)",
                }}
              >
                {{
                  setup: "Setup",
                  policy: isDwelling ? "Dwelling Details" : "Quote",
                  drivers: isDwelling ? "Dwelling Info" : "Drivers",
                  incidents: isDwelling ? "Address" : "Incidents",
                  coverage: "Coverage",
                  review: "Review",
                }[step.key] || step.label}
              </span>
              {isActive && <span className="absolute bottom-0 left-0 right-0 h-0.5" style={{ background: "hsl(var(--primary))" }} />}
              {i < STEPS.length - 1 && (
                <span
                  className="ml-1 h-px w-4 shrink-0 rounded-full"
                  style={{
                    background: hasError ? "hsl(var(--destructive))" : isDone ? "#22c55e" : "var(--border)",
                  }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepFooter({ onBack, onNext, onSave, isFirst, isLast, currentStep, draftSaved, validationErrors = [] }) {
  const hasErrors = validationErrors.length > 0;
  return (
    <div className="shrink-0 border-t border-border bg-card px-6 py-3 flex items-center justify-between gap-3">
      <button type="button" onClick={onBack}
        className="flex items-center gap-2 h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer">
        <ArrowLeft size={13} /> Back
      </button>
      <span className="text-xs text-muted-foreground">{currentStep + 1} / {STEPS.length}</span>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onSave} disabled={draftSaved}
          className="flex items-center gap-2 h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          style={{ color: draftSaved ? "#22c55e" : "var(--foreground)", borderColor: draftSaved ? "#22c55e" : "var(--border)" }}>
          {draftSaved ? <><CheckCircle size={13} weight="fill" style={{ color: "#22c55e" }} /> Saved!</> : <><FloppyDisk size={13} /> Save Draft</>}
        </button>
        <button type="button" onClick={onNext} disabled={isLast && hasErrors}
          className="flex items-center gap-2 h-8 px-5 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
          style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
          {isLast ? <><CheckCircle size={13} /> Submit Quote</> : <>Continue <ArrowRight size={13} /></>}
        </button>
      </div>
    </div>
  );
}

function VehicleDetailsTop({ data, onChange, regionPreset }) {
  // Labels are passed to `FormField` which handles i18n internally.
  const safe = data || {};
  const vehicles = safe.vehicles?.length > 0 ? safe.vehicles : [blankVehicle()];
  const vehicle = vehicles[0] || blankVehicle();
  const currentYear = new Date().getFullYear();

  const subuseOptionsFor = (use) => {
    switch ((use || "").toLowerCase()) {
      case "private car":
      case "personal":
        return [{ value: "Personal Use", label: "Personal Use" }, { value: "Business Use", label: "Business Use" }];
      case "commercial vehicle (goods)":
      case "commercial goods":
        return [
          { value: "Goods A Permit", label: "Goods A Permit" },
          { value: "Goods C Permit", label: "Goods C Permit" },
          { value: "Trailer", label: "Trailer" },
        ];
      case "commercial vehicle (passenger)":
      case "commercial passenger":
        return [
          { value: "Passenger", label: "Passenger" },
        ];
      case "motorcycle":
        return [{ value: "Private", label: "Private" }, { value: "Business", label: "Business" }, { value: "Trade", label: "Trade" }];
      case "special type":
      case "others":
        return [{ value: "Special Type", label: "Special Type" }];
      default:
        return [];
    }
  };

  const emit = (next) => {
    const nv = [{ ...vehicle, ...next }, ...vehicles.slice(1)];
    onChange({ drivers: safe.drivers || [], vehicles: nv });
  };

  const useValue = vehicle.use || "";
  const subuseOptions = subuseOptionsFor(useValue);

  return (
    <div className="px-6 pb-3">
      <CollapsibleCard icon={<Car size={12} />} color="hsl(var(--primary))" title={"Vehicle Details"} onRemove={() => {}}>
        {/* Vehicle Identity */}
        <div className="mb-3">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Vehicle Identity</p>
          <div className="grid grid-cols-2 gap-4 w-full">
            <FormField label="Registration No." name="reg_number" required value={vehicle.vehicleRegNo} onChange={(e) => emit({ vehicleRegNo: e.target.value })} />
            <FormField label="Make (e.g. Toyota)" name="make" required value={vehicle.make} onChange={(e) => emit({ make: e.target.value })} />
            <FormField label="Model (e.g. Vios)" name="model" required value={vehicle.model} onChange={(e) => emit({ model: e.target.value })} />
            <FormField label="Year of Manufacture" name="year" type="number" required value={vehicle.year} onChange={(e) => {
              const v = e.target.value; if (v && (Number(v) < 1980 || Number(v) > currentYear)) return; emit({ year: v });
            }} placeholder={`${1980}`} />
          </div>
        </div>

        {/* Technical Details */}
        <div className="mb-3">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Technical Details</p>
          <div className="grid grid-cols-2 gap-4 w-full">
            <FormField label="Engine CC" name="engine_cc" type="number" value={vehicle.cubicCapacity} onChange={(e) => emit({ cubicCapacity: e.target.value })} />
            <FormField label="Engine No." name="engine_number" value={vehicle.engineNo} onChange={(e) => emit({ engineNo: e.target.value })} />
            <FormField label="Chassis No." name="chassis_number" value={vehicle.chassisNo} onChange={(e) => emit({ chassisNo: e.target.value })} />
          </div>
        </div>

        {/* Usage & Coverage */}
        <div className="mb-3">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Usage & Coverage</p>
          <div className="grid grid-cols-2 gap-4 w-full">
            <FormField label="Vehicle Use" name="vehicle_use" type="select" required value={vehicle.use} onChange={(e) => {
              const val = e.target.value; emit({ use: val, vehicleSubuse: '' });
            }} options={[
              { value: 'Private Car', label: 'Private Car' },
              { value: 'Company Car', label: 'Company Car' },
              { value: 'Motorcycle', label: 'Motorcycle' },
              { value: 'Commercial Vehicle (Goods)', label: 'Commercial Vehicle (Goods)' },
              { value: 'Commercial Vehicle (Passenger)', label: 'Commercial Vehicle (Passenger)' },
              { value: 'Special Type', label: 'Special Type' },
            ]} />
            <FormField label="Vehicle Subuse" name="vehicle_subuse" type="select" value={vehicle.vehicleSubuse || ''} onChange={(e) => emit({ vehicleSubuse: e.target.value })} options={subuseOptions} />
            <FormField label="NCD (%)" name="ncd" type="decimal" value={vehicle.ncd} onChange={(e) => emit({ ncd: e.target.value })} suffix="%" />
            <FormField label="Cover Type" name="cover_type" type="select" required value={vehicle.coverType} onChange={(e) => emit({ coverType: e.target.value })} options={[{ value: 'Comprehensive', label: 'Comprehensive' }, { value: 'Third Party Fire & Theft', label: 'Third Party Fire & Theft' }, { value: 'Third Party Only', label: 'Third Party Only' }]} />
            <FormField label="Sum Insured (Market Value)" name="sum_insured_vehicle" type="decimal" required value={vehicle.marketValue} onChange={(e) => emit({ marketValue: e.target.value })} prefix={regionPreset?.currencySymbol || ''} />
          </div>
        </div>

        {/* Previous Policy */}
        <div>
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Previous Policy</p>
          <div className="grid grid-cols-2 gap-4 w-full">
            <FormField label="Previous Policy No." name="previous_policy_no" value={vehicle.previousPolicyNo} onChange={(e) => emit({ previousPolicyNo: e.target.value })} />
          </div>
        </div>

        {/* Custom Vehicle Fields */}
        <div className="mt-3">
          <CustomFieldsRenderer
            section="vehicle"
            appliesTo="motor"
            values={vehicle.customFields || vehicle}
            onChange={(k, v) => emit({ customFields: { ...(vehicle.customFields || {}), [k]: v }, [k]: v })}
          />
        </div>
      </CollapsibleCard>
    </div>
  );
}

function calculateRegionalNcd(years, lapses, countryCode = "MY") {
  if (lapses && (String(lapses).toLowerCase().includes("over 30") || String(lapses).toLowerCase() === "yes")) {
    return "0";
  }
  const yr = parseInt(years, 10);
  if (isNaN(yr) || yr <= 0) return "0";
  const code = (countryCode || "MY").toUpperCase();
  if (code === "SG") {
    if (yr >= 5) return "50";
    if (yr === 4) return "40";
    if (yr === 3) return "30";
    if (yr === 2) return "20";
    if (yr === 1) return "10";
    return "0";
  }
  if (code === "IN") {
    if (yr >= 5) return "50";
    if (yr === 4) return "45";
    if (yr === 3) return "35";
    if (yr === 2) return "25";
    if (yr === 1) return "20";
    return "0";
  }
  if (code === "UK") {
    return yr >= 9 ? "9+ Years" : String(yr);
  }
  // Default (MY / standard PIAM tariff)
  if (yr >= 5) return "55";
  if (yr === 4) return "45";
  if (yr === 3) return "38.33";
  if (yr === 2) return "30";
  if (yr === 1) return "25";
  return "0";
}

function PolicySection({ data, onChange, policyType, settings, countryCode = "MY", preset }) {
  const safeData = data || {};
  const defaultHandler = settings?.brokerName || settings?.profile?.name || "";
  const isMotor = policyType === "Motor Vehicle" || policyType === "Motorcycle";
  const [form, setForm] = useState({
    policyType:    safeData.policyType    ?? "",
    effectiveDate: safeData.effectiveDate ?? "",
    expiryDate:    safeData.expiryDate    ?? "",
    priorInsurer:  safeData.priorInsurer  ?? "",
    priorExpiry:   safeData.priorExpiry   ?? "",
    priorLapses:   safeData.priorLapses   ?? "No",
    yearsInsured:  safeData.yearsInsured  ?? "",
    ncd:           safeData.ncd           ?? "0",
    coverNoteNo:   safeData.coverNoteNo   ?? "",
    policyHandler: safeData.policyHandler ?? defaultHandler,
    ...(isMotor ? { motorQuoteValidity: safeData.motorQuoteValidity ?? "", newRenew: safeData.newRenew ?? "" } : {}),
  });

  // Sync form when data prop changes
  useEffect(() => {
    setForm({
      policyType:    safeData.policyType    ?? "",
      effectiveDate: safeData.effectiveDate ?? "",
      expiryDate:    safeData.expiryDate    ?? "",
      priorInsurer:  safeData.priorInsurer  ?? "",
      priorExpiry:   safeData.priorExpiry   ?? "",
      priorLapses:   safeData.priorLapses   ?? "No",
      yearsInsured:  safeData.yearsInsured  ?? "",
      ncd:           safeData.ncd           ?? "0",
      coverNoteNo:   safeData.coverNoteNo   ?? "",
      policyHandler: safeData.policyHandler ?? defaultHandler,
      ...(isMotor ? { motorQuoteValidity: safeData.motorQuoteValidity ?? "", newRenew: safeData.newRenew ?? "" } : {}),
    });
  }, [data]);

  const ncdPresetOptions = useMemo(() => getMotorNcdOptions(preset, countryCode), [preset, countryCode]);
  const ncdFieldLabel = useMemo(() => getNcdLabel(countryCode), [countryCode]);

  const todayNow = new Date();
  const todayStr = `${todayNow.getFullYear()}-${String(todayNow.getMonth() + 1).padStart(2, "0")}-${String(todayNow.getDate()).padStart(2, "0")}`;
  const effectiveError = form.effectiveDate && String(form.effectiveDate).trim().split("T")[0] < todayStr
    ? "Effective date cannot be in the past (must be today or future)"
    : "";
  const expiryError = form.expiryDate && form.effectiveDate && String(form.expiryDate).trim().split("T")[0] <= String(form.effectiveDate).trim().split("T")[0]
    ? "Expiry date must be after the effective date"
    : "";

  const upd = (k, v) => {
    const n = { ...form, [k]: v };
    if (k === "effectiveDate" && v) {
      const autoExp = addOneYear(v);
      if (autoExp) {
        n.expiryDate = autoExp;
      }
    }
    if (k === "newRenew") {
      if (v === "New") {
        n.ncd = "0";
      } else if (v === "Renewal" && n.yearsInsured) {
        n.ncd = calculateRegionalNcd(n.yearsInsured, n.priorLapses, countryCode);
      }
    }
    if (k === "yearsInsured" && (form.newRenew === "Renewal" || !form.newRenew)) {
      n.ncd = calculateRegionalNcd(v, form.priorLapses, countryCode);
    }
    if (k === "priorLapses") {
      if (v === "Yes — over 30 days") {
        n.ncd = "0";
      } else if (form.yearsInsured) {
        n.ncd = calculateRegionalNcd(form.yearsInsured, v, countryCode);
      }
    }
    setForm(n);
    onChange(n);
  };
  return (
    <div className="flex flex-col gap-4 px-6 py-4 overflow-y-auto flex-1">
      <SectionCard icon={<Shield size={14} />} title="Quote Details" subtitle="Coverage dates, terms, and rating mechanics">
        <div className="grid grid-cols-2 gap-3">
          <Field required name="effectiveDate" label="Effective Date" type="date" value={form.effectiveDate} onChange={(v) => upd("effectiveDate", v)} min={todayStr} error={effectiveError} />
          <Field required name="expiryDate"    label="Expiry Date"    type="date" value={form.expiryDate}    onChange={(v) => upd("expiryDate",    v)} min={form.effectiveDate || todayStr} error={expiryError} />
          {isMotor ? (
            <>
              <Dropdown required label="New / Renewal" value={form.newRenew} onChange={(v) => upd("newRenew", v)} options={["New","Renewal","Endorsement"]} />
              <Field name="motorQuoteValidity" label="Quote Validity" value={form.motorQuoteValidity} onChange={(v) => upd("motorQuoteValidity", v)} placeholder="e.g. 30 days" />
            </>
          ) : (
            <Dropdown label="New / Renewal" value={form.newRenew} onChange={(v) => upd("newRenew", v)} options={["New","Renewal","Endorsement"]} />
          )}
          <Field label="Cover Note No" value={form.coverNoteNo} onChange={(v) => upd("coverNoteNo", v)} placeholder="e.g. CN/2026/12345" />
          <Field label="Policy Handler / Servicing Broker" value={form.policyHandler} onChange={(v) => upd("policyHandler", v)} placeholder="e.g. Servicing Broker" />
        </div>
      </SectionCard>
      <SectionCard icon={<Shield size={14} />} title="Prior Insurance" subtitle="Previous coverage and claims history">
        {form.newRenew === "New" ? (
          <div className="flex flex-col gap-3">
            <div className="rounded border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs text-primary flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle size={15} className="shrink-0 text-primary" weight="fill" />
                <span>Brand new policy / first-time vehicle registration — No Claim Discount (NCD) set to <strong>0%</strong>.</span>
              </div>
              <span className="font-semibold px-2 py-0.5 rounded bg-primary/10 border border-primary/30">NCD: 0%</span>
            </div>
            <div className="grid grid-cols-2 gap-3 opacity-60">
              <Field label="Prior Insurer" value="" disabled placeholder="Not applicable (New policy)" />
              <Field label="Prior Policy Expiry" type="date" value="" disabled />
              <Dropdown label="Any Lapses?" value="No" disabled options={["No"]} />
              <Field label="Years Continuously Insured" value="0" disabled placeholder="0" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prior Insurer" value={form.priorInsurer} onChange={(v) => upd("priorInsurer", v)} placeholder="e.g. Progressive / Allianz" />
            <Field label="Prior Policy Expiry" type="date" value={form.priorExpiry} onChange={(v) => upd("priorExpiry", v)} />
            <Dropdown label="Any Lapses?" value={form.priorLapses} onChange={(v) => upd("priorLapses", v)} options={["No","Yes — under 30 days","Yes — over 30 days"]} />
            <Field label="Years Continuously Insured" type="number" min="0" max="40" value={form.yearsInsured} onChange={(v) => upd("yearsInsured", v)} placeholder="e.g. 3" />
            
            {isMotor && (
              <div className="col-span-2 rounded border border-border/80 bg-muted/20 p-3 mt-1">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      {ncdFieldLabel}
                    </span>
                    <span className="text-[11px] text-muted-foreground font-normal">
                      ({countryCode} Standard)
                    </span>
                  </div>
                  {form.yearsInsured && !isNaN(parseInt(form.yearsInsured, 10)) && parseInt(form.yearsInsured, 10) > 0 && (
                    <span className="text-[11px] text-primary font-medium">
                      Auto-calculated for {form.yearsInsured} continuous clean year{parseInt(form.yearsInsured, 10) > 1 ? "s" : ""}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                  <div className="flex items-center gap-2">
                    <div className="w-36">
                      <Field
                        label=""
                        type="number"
                        step="0.01"
                        min="0"
                        max="75"
                        value={form.ncd}
                        onChange={(v) => upd("ncd", v)}
                        placeholder="0"
                        prefix="%"
                      />
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">Discount Rate</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 justify-end">
                    <span className="text-[11px] text-muted-foreground mr-1">Quick Select:</span>
                    {ncdPresetOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => upd("ncd", opt)}
                        className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer ${
                          String(form.ncd) === String(opt)
                            ? "bg-primary text-primary-foreground border-primary font-semibold shadow-sm"
                            : "bg-card border-border hover:bg-muted text-foreground"
                        }`}
                      >
                        {opt}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="col-span-2">
              <CustomFieldsRenderer
                section="coverage"
                appliesTo="motor"
                values={form.customFields || form}
                onChange={(k, v) => upd("customFields", { ...(form.customFields || {}), [k]: v })}
              />
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function DwellingPolicySection({ data, onChange, countryCode = "MY", currencySymbol = "RM", settings, policyType }) {
  const safeData = data || {};
  const defaultHandler = settings?.brokerName || settings?.profile?.name || "";
  const bldgReq = isBuildingRequired(policyType);
  const cntReq = isContentsRequired(policyType);
  const isPureContents = !bldgReq;
  const isPureBldg = !cntReq;

  const [form, setForm] = useState({
    effectiveDate:      safeData.effectiveDate      ?? "",
    expiryDate:         safeData.expiryDate         ?? "",
    buildingSumInsured: safeData.buildingSumInsured ?? "",
    contentsSumInsured: safeData.contentsSumInsured ?? "",
    priorInsurer:       safeData.priorInsurer       ?? "",
    priorExpiry:        safeData.priorExpiry        ?? "",
    priorLapses:        safeData.priorLapses        ?? "",
    coverNoteNo:        safeData.coverNoteNo        ?? "",
    policyHandler:      safeData.policyHandler      ?? defaultHandler,
    newRenew:           safeData.newRenew           ?? "",
  });

  useEffect(() => {
    setForm({
      effectiveDate:      safeData.effectiveDate      ?? "",
      expiryDate:         safeData.expiryDate         ?? "",
      buildingSumInsured: safeData.buildingSumInsured ?? "",
      contentsSumInsured: safeData.contentsSumInsured ?? "",
      priorInsurer:       safeData.priorInsurer       ?? "",
      priorExpiry:        safeData.priorExpiry        ?? "",
      priorLapses:        safeData.priorLapses        ?? "",
      coverNoteNo:        safeData.coverNoteNo        ?? "",
      policyHandler:      safeData.policyHandler      ?? defaultHandler,
      newRenew:           safeData.newRenew           ?? "",
    });
  }, [data]);

  const buildingSumInsured = Number(form.buildingSumInsured) || 0;
  const explicitRate = Number(safeData.rate ?? safeData.buildingRate ?? safeData.premiumRate ?? safeData.annualRate);
  const fallbackRate = Number(safeData.annualPremium) > 0 && Number(safeData.buildingSumInsured) > 0
    ? Number(safeData.annualPremium) / Number(safeData.buildingSumInsured)
    : Number.NaN;
  const inferredRate = Number.isFinite(explicitRate) && explicitRate > 0 ? explicitRate : fallbackRate;
  const annualPremium = Number.isFinite(inferredRate) && inferredRate > 0 && buildingSumInsured > 0
    ? buildingSumInsured * inferredRate
    : Number(safeData.annualPremium ?? 0) || 0;

  const todayNow = new Date();
  const todayStr = `${todayNow.getFullYear()}-${String(todayNow.getMonth() + 1).padStart(2, "0")}-${String(todayNow.getDate()).padStart(2, "0")}`;
  const effectiveError = form.effectiveDate && String(form.effectiveDate).trim().split("T")[0] < todayStr
    ? "Effective date cannot be in the past (must be today or future)"
    : "";
  const expiryError = form.expiryDate && form.effectiveDate && String(form.expiryDate).trim().split("T")[0] <= String(form.effectiveDate).trim().split("T")[0]
    ? "Expiry date must be after the effective date"
    : "";

  const upd = (k, v) => {
    const next = { ...form, [k]: v, policyType: "Dwelling" };
    if (k === "effectiveDate" && v) {
      try {
        const cleanV = String(v).trim().split("T")[0];
        const [y, m, d] = cleanV.split("-").map(Number);
        if (y && m && d) {
          const autoExp = `${y + 1}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          if (!form.expiryDate || String(form.expiryDate).trim().split("T")[0] <= cleanV) {
            next.expiryDate = autoExp;
          }
        }
      } catch {}
    }
    next.constructionType = undefined;
    next.occupancy = undefined;
    next.ncd = undefined;
    next.yearsInsured = undefined;
    next.annualPremium = annualPremium;
    setForm(next);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-4 px-6 py-4 overflow-y-auto flex-1">
      <SectionCard
        icon={<House size={14} />}
        title="Dwelling Policy Details"
        subtitle="Dates, sums insured, and premium details"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field
            required
            name="effectiveDate"
            label="Effective Date"
            type="date"
            value={form.effectiveDate}
            onChange={(v) => upd("effectiveDate", v)}
            error={effectiveError}
          />
          <Field
            required
            name="expiryDate"
            label="Expiry Date"
            type="date"
            value={form.expiryDate}
            onChange={(v) => upd("expiryDate", v)}
            error={expiryError}
          />
          <Field
            required={bldgReq}
            name="buildingSumInsured"
            label={isPureContents ? "Building Sum Insured (Not in Renter / Contents Policy)" : "Building Sum Insured"}
            type="number"
            value={isPureContents ? "0" : form.buildingSumInsured}
            onChange={(v) => upd("buildingSumInsured", v)}
            placeholder="0"
            prefix={currencySymbol}
            disabled={isPureContents}
          />
          <Field
            required={cntReq}
            name="contentsSumInsured"
            label={isPureBldg ? "Contents Sum Insured (Optional Add-on / Not in Base Structure)" : "Contents Sum Insured"}
            type="number"
            value={form.contentsSumInsured}
            onChange={(v) => upd("contentsSumInsured", v)}
            placeholder="0"
            prefix={currencySymbol}
          />
          <Field
            label="Cover Note No"
            value={form.coverNoteNo}
            onChange={(v) => upd("coverNoteNo", v)}
            placeholder="e.g. CN/2026/12345"
          />
          <Field
            label="Policy Handler / Servicing Broker"
            value={form.policyHandler}
            onChange={(v) => upd("policyHandler", v)}
            placeholder="e.g. Servicing Broker"
          />
          <Dropdown
            label="New / Renewal"
            value={form.newRenew}
            onChange={(v) => upd("newRenew", v)}
            options={["New","Renewal","Endorsement"]}
          />
          <Field
            label="Prior Insurer"
            value={form.priorInsurer}
            onChange={(v) => upd("priorInsurer", v)}
            placeholder={getPriorInsurerPlaceholder(countryCode)}
          />
          <Field
            label="Prior Policy Expiry"
            type="date"
            value={form.priorExpiry}
            onChange={(v) => upd("priorExpiry", v)}
          />
          <Dropdown
            label="Any Lapses"
            value={form.priorLapses}
            onChange={(v) => upd("priorLapses", v)}
            options={["No", "Yes — under 30 days", "Yes — over 30 days"]}
            placeholder="Select"
          />
        </div>
      </SectionCard>
    </div>
  );
}

function DwellingInfoSection({ data, onChange, countryCode = "MY", policyType }) {
  const safeData = data || {};
  const [form, setForm] = useState({
    propertyType:      safeData.propertyType      ?? "",
    occupiedAs:        safeData.occupiedAs        ?? "",
    interestInsured:   safeData.interestInsured   ?? "",
    constructionClass: safeData.constructionClass ?? "",
    mortgageeBank:     safeData.mortgageeBank     ?? "",
    roofType:          safeData.roofType          ?? "",
    isStrata:          safeData.isStrata          ?? false,
    floors:            safeData.floors            ?? "",
    yearBuilt:         safeData.yearBuilt         ?? "",
    hasSecurity:       safeData.hasSecurity       ?? false,
  });

  useEffect(() => {
    setForm({
      propertyType:      safeData.propertyType      ?? "",
      occupiedAs:        safeData.occupiedAs        ?? "",
      interestInsured:   safeData.interestInsured   ?? "",
      constructionClass: safeData.constructionClass ?? "",
      mortgageeBank:     safeData.mortgageeBank     ?? "",
      roofType:          safeData.roofType          ?? "",
      isStrata:          safeData.isStrata          ?? false,
      floors:            safeData.floors            ?? "",
      yearBuilt:         safeData.yearBuilt         ?? "",
      hasSecurity:       safeData.hasSecurity       ?? false,
    });
  }, [data]);

  const upd = (k, v) => {
    const next = { ...form, [k]: v };
    const propLower = String(v || "").toLowerCase();
    if (k === "propertyType" && !["condo", "apartment", "flat", "strata"].some(s => propLower.includes(s))) {
      next.isStrata = false;
    }
    next.constructionType = undefined;
    next.occupancy = undefined;
    setForm(next);
    onChange(next);
  };

  const propertyOptions = useMemo(() => {
    const opts = getDwellingPropertyTypes(countryCode);
    if (form.propertyType && !opts.includes(form.propertyType)) {
      return [form.propertyType, ...opts];
    }
    return opts;
  }, [countryCode, form.propertyType]);

  const constructionOptions = useMemo(() => {
    const opts = getConstructionClasses(countryCode);
    if (form.constructionClass && !opts.includes(form.constructionClass)) {
      return [form.constructionClass, ...opts];
    }
    return opts;
  }, [countryCode, form.constructionClass]);

  const bankOptions = useMemo(() => {
    const standard = ["None / Fully Owned", ...getMortgageeBanks(countryCode), "Other Financier"];
    if (form.mortgageeBank && !standard.includes(form.mortgageeBank)) {
      return [form.mortgageeBank, ...standard];
    }
    return standard;
  }, [countryCode, form.mortgageeBank]);

  const isStrataEligible = ["condo", "apartment", "flat", "strata"].some(s =>
    String(form.propertyType || "").toLowerCase().includes(s)
  );

  return (
    <div className="flex flex-col gap-4 px-6 py-4 overflow-y-auto flex-1">
      <SectionCard
        icon={<House size={14} />}
        title="Dwelling Information"
        subtitle="Basic building details and physical risk classification"
      >
        <div className="grid grid-cols-2 gap-3">
          <Dropdown
            required
            label="Property Type"
            value={form.propertyType}
            onChange={(v) => upd("propertyType", v)}
            options={propertyOptions}
            placeholder="Select type"
          />
          <Dropdown
            required
            label="Construction Class"
            value={form.constructionClass}
            onChange={(v) => upd("constructionClass", v)}
            options={constructionOptions}
            placeholder="Select construction class"
          />
          <Field
            name="occupiedAs"
            label="Occupied As"
            value={form.occupiedAs}
            onChange={(v) => upd("occupiedAs", v)}
            placeholder={countryCode === "IN" ? "e.g. Self-Occupied, Tenanted" : "e.g. Owner Occupied, Tenanted, Commercial"}
          />
          <Dropdown
            label="Mortgagee Bank / Financier"
            value={form.mortgageeBank}
            onChange={(v) => upd("mortgageeBank", v)}
            options={bankOptions}
            placeholder="Select bank (if mortgaged)"
          />
          <Field
            name="interestInsured"
            label="Interest Insured"
            value={form.interestInsured}
            onChange={(v) => upd("interestInsured", v)}
            placeholder={countryCode === "MY" ? "e.g. Owner & Mortgagee Bank" : "e.g. Owner, Landlord, Tenant"}
          />
          <Dropdown
            label="Roof Type"
            value={form.roofType}
            onChange={(v) => upd("roofType", v)}
            options={["Concrete / RCC", "Clay Tile", "Metal / Zinc", "Asbestos", "Atap / Timber"]}
            placeholder="Select roof type"
          />
          {isStrataEligible ? (
            <div className="col-span-2 flex items-start gap-3 rounded-sm border border-border px-3 py-2">
              <Toggle
                checked={!!form.isStrata}
                onChange={(v) => upd("isStrata", v)}
              />
              <div>
                <p className="text-sm font-medium text-foreground">Strata Title Property</p>
                <p className="text-xs text-muted-foreground">Condo / Apartment with management corporation</p>
              </div>
            </div>
          ) : null}
          <Field
            label="Number of Floors"
            type="number"
            value={form.floors}
            onChange={(v) => upd("floors", v)}
            placeholder="e.g. 2"
          />
          <Field
            label="Year Built"
            type="number"
            value={form.yearBuilt}
            onChange={(v) => upd("yearBuilt", v)}
            placeholder="e.g. 2018"
          />
          <div className="col-span-2 flex items-center gap-2 mt-1">
            <Toggle
              checked={!!form.hasSecurity}
              onChange={(v) => upd("hasSecurity", v)}
            />
            <span className="text-xs text-muted-foreground">
              Gated / society security or 24h guard present
            </span>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

function DwellingAddressSection({ data, onChange, clientAddress, countryCode = "MY" }) {
  const safeData = data || {};
  const defaultCountry = safeData.country || COUNTRY_NAME_BY_CODE[countryCode] || "";
  const [form, setForm] = useState({
    riskAddress: safeData.riskAddress ?? "",
    riskCity:    safeData.riskCity    ?? "",
    riskState:   safeData.riskState   ?? "",
    postalCode:  safeData.postalCode  ?? "",
    riskPostal:  safeData.riskPostal  ?? safeData.postalCode ?? "",
    country:     safeData.country     ?? defaultCountry,
    sameAsClient: safeData.sameAsClient ?? false,
  });

  const clientAddressFields = useMemo(
    () => buildClientAddressSource(clientAddress ?? safeData.clientAddress ?? null, defaultCountry),
    [clientAddress, defaultCountry, data.clientAddress]
  );

  useEffect(() => {
    setForm({
      riskAddress: safeData.riskAddress ?? "",
      riskCity:    safeData.riskCity    ?? "",
      riskState:   safeData.riskState   ?? "",
      postalCode:  safeData.postalCode  ?? "",
      riskPostal:  safeData.riskPostal  ?? safeData.postalCode ?? "",
      country:     safeData.country     ?? defaultCountry,
      sameAsClient: safeData.sameAsClient ?? false,
    });
  }, [defaultCountry, data]);

  useEffect(() => {
    if (!form.sameAsClient || !clientAddressFields) return;
    const next = {
      ...form,
      ...clientAddressFields,
      sameAsClient: true,
    };
    setForm(next);
    onChange(next);
  }, [clientAddressFields, form.sameAsClient]);

  const upd = (k, v) => {
    let next = { ...form, [k]: v };
    if (k === "sameAsClient" && v && clientAddressFields) {
      next = {
        ...next,
        ...clientAddressFields,
        sameAsClient: true,
      };
    }
    if (k === "postalCode") {
      next.riskPostal = v;
    }
    setForm(next);
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-4 px-6 py-4 overflow-y-auto flex-1">
      <SectionCard
        icon={<MapPin size={14} />}
        title="Dwelling Address"
        subtitle="Location of the insured property"
      >
        <div className="grid grid-cols-2 gap-3">
          <Dropdown
            required
            label="Country"
            value={form.country}
            onChange={(v) => upd("country", v)}
            options={DWELLING_COUNTRIES}
            placeholder="Select country"
            disabled={!!form.sameAsClient}
          />
          <div className="flex items-start gap-3 rounded-sm border border-border px-3 py-2">
            <Toggle
              checked={!!form.sameAsClient}
              onChange={(v) => upd("sameAsClient", v)}
            />
            <div>
              <p className="text-sm font-medium text-foreground">Same as client address</p>
              <p className="text-xs text-muted-foreground">Auto-fill from client address</p>
            </div>
          </div>
          <div className="col-span-2">
            <Field
              required
              label="Risk Address"
              value={form.riskAddress}
              onChange={(v) => upd("riskAddress", v)}
              placeholder="House / flat no., street, area"
              disabled={!!form.sameAsClient}
            />
          </div>
          <Field
            required
            label="City / Town"
            value={form.riskCity}
            onChange={(v) => upd("riskCity", v)}
            placeholder={getCityPlaceholder(countryCode)}
            disabled={!!form.sameAsClient}
          />
          <Field
            required
            label="State / Region"
            value={form.riskState}
            onChange={(v) => upd("riskState", v)}
            placeholder={getStatePlaceholder(countryCode)}
            disabled={!!form.sameAsClient}
          />
          <Field
            required
            label={getPostalCodeLabel(countryCode)}
            value={form.postalCode}
            onChange={(v) => upd("postalCode", v)}
            placeholder={getPostalCodePlaceholder(countryCode)}
            disabled={!!form.sameAsClient}
          />
        </div>
      </SectionCard>
    </div>
  );
}

function DwellingCoverageSection({ data, onChange, countryCode = "MY", currencySymbol = "$", policyType }) {
  const safeData = data || {};
  const defaultDeductible = countryCode === "MY" ? 500 : 0;
  const isPureFire = String(policyType || "").toLowerCase().includes("fire only");
  const defaultPerils = isPureFire ? "Fire only" : "Fire and allied perils";
  const [form, setForm] = useState({
    perils:          safeData.perils          ?? defaultPerils,
    includeBurglary: safeData.includeBurglary ?? false,
    includeEarthquake: safeData.includeEarthquake ?? false,
    includeFlood:    safeData.includeFlood    ?? false,
    lossOfRent:      safeData.lossOfRent      ?? "",
    altAccommodation: safeData.altAccommodation ?? "",
    plateGlass:      safeData.plateGlass      ?? false,
    publicLiability: safeData.publicLiability ?? "",
    accidentalDamage: safeData.accidentalDamage ?? false,
    deductible:      safeData.deductible      ?? defaultDeductible,
    territorialLimit: safeData.territorialLimit ?? "",
  });

  useEffect(() => {
    setForm({
      perils:          safeData.perils          ?? defaultPerils,
      includeBurglary: safeData.includeBurglary ?? false,
      includeEarthquake: safeData.includeEarthquake ?? false,
      includeFlood:    safeData.includeFlood    ?? false,
      lossOfRent:      safeData.lossOfRent      ?? "",
      altAccommodation: safeData.altAccommodation ?? "",
      plateGlass:      safeData.plateGlass      ?? false,
      publicLiability: safeData.publicLiability ?? "",
      accidentalDamage: safeData.accidentalDamage ?? false,
      deductible:      safeData.deductible      ?? defaultDeductible,
      territorialLimit: safeData.territorialLimit ?? "",
    });
  }, [defaultDeductible, defaultPerils, data]);

  const upd = (k, v) => {
    const next = { ...form, [k]: v };
    if (k === "deductible") next.deductible = v === "" ? "" : Number(v);
    setForm(next);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-4 px-6 py-4 overflow-y-auto flex-1">
      <SectionCard
        icon={<Shield size={14} />}
        title="Dwelling Coverage"
        subtitle="Perils and add-ons for the property"
      >
        <div className="grid grid-cols-2 gap-3">
          <Dropdown
            label="Perils Covered"
            value={form.perils}
            onChange={(v) => upd("perils", v)}
            options={[
              "Fire and allied perils",
              "Fire only",
              "Comprehensive (as per wordings)",
            ]}
          />
          <Field
            label="Loss of Rent (per month)"
            type="number"
            value={form.lossOfRent}
            onChange={(v) => upd("lossOfRent", v)}
            placeholder="0"
            prefix={currencySymbol}
          />
          <Field
            label="Alt. Accommodation (per month)"
            type="number"
            value={form.altAccommodation}
            onChange={(v) => upd("altAccommodation", v)}
            placeholder="0"
            prefix={currencySymbol}
          />
          <div className="col-span-2 rounded-sm border border-border p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Additional Coverages</p>
            <div className="mt-3 flex flex-col gap-3">
              <div
                className="flex items-center justify-between gap-3 rounded-sm border border-border px-3 py-2 cursor-pointer hover:bg-muted/20"
                onClick={() => upd("plateGlass", !form.plateGlass)}
              >
                <div>
                  <p className="text-sm font-medium text-foreground">Plate Glass Cover</p>
                  <p className="text-xs text-muted-foreground">Covers accidental breakage of fixed glass</p>
                </div>
                <Toggle checked={!!form.plateGlass} onChange={(v) => upd("plateGlass", v)} />
              </div>
              <Field
                label="Public Liability"
                type="number"
                value={form.publicLiability}
                onChange={(v) => upd("publicLiability", v)}
                placeholder="Enter sum insured"
                prefix={currencySymbol}
              />
              <div
                className="flex items-center justify-between gap-3 rounded-sm border border-border px-3 py-2 cursor-pointer hover:bg-muted/20"
                onClick={() => upd("accidentalDamage", !form.accidentalDamage)}
              >
                <div>
                  <p className="text-sm font-medium text-foreground">Accidental Damage to Contents</p>
                </div>
                <Toggle checked={!!form.accidentalDamage} onChange={(v) => upd("accidentalDamage", v)} />
              </div>
            </div>
          </div>
          <div className="col-span-2 rounded-sm border border-border p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Policy Conditions</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field
                label="Deductible / Excess"
                type="number"
                value={form.deductible}
                onChange={(v) => upd("deductible", v)}
                placeholder="0"
                prefix={currencySymbol}
              />
            </div>
          </div>
          <div className="col-span-2 flex flex-col gap-2 mt-1">
            <div
              className="flex items-center justify-between p-2 rounded border border-border cursor-pointer hover:bg-muted/20"
              onClick={() => upd("includeBurglary", !form.includeBurglary)}
            >
              <div>
                <p className="text-sm font-medium text-foreground">Burglary / Theft cover</p>
                <p className="text-xs text-muted-foreground">Protect contents against burglary/housebreaking</p>
              </div>
              <Toggle checked={!!form.includeBurglary} onChange={(v) => upd("includeBurglary", v)} />
            </div>
            <div
              className="flex items-center justify-between p-2 rounded border border-border cursor-pointer hover:bg-muted/20"
              onClick={() => upd("includeEarthquake", !form.includeEarthquake)}
            >
              <div>
                <p className="text-sm font-medium text-foreground">Earthquake cover</p>
                <p className="text-xs text-muted-foreground">Extended perils for seismic activity</p>
              </div>
              <Toggle checked={!!form.includeEarthquake} onChange={(v) => upd("includeEarthquake", v)} />
            </div>
            <div
              className="flex items-center justify-between p-2 rounded border border-border cursor-pointer hover:bg-muted/20"
              onClick={() => upd("includeFlood", !form.includeFlood)}
            >
              <div>
                <p className="text-sm font-medium text-foreground">Flood / storm cover</p>
                <p className="text-xs text-muted-foreground">Covers flood, storm and landslide risks</p>
              </div>
              <Toggle checked={!!form.includeFlood} onChange={(v) => upd("includeFlood", v)} />
            </div>
          </div>
          <div className="col-span-2 pt-2">
            <Field
              name="territorialLimit"
              label="Territorial Limit"
              value={form.territorialLimit}
              onChange={(v) => upd("territorialLimit", v)}
              placeholder={getGeoLimitPlaceholder(countryCode)}
            />
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

function blankDriver() {
  return {
    id: uid(),
    firstName: "",
    lastName: "",
    dob: "",
    gender: "",
    icNumber: "",
    licenseNumber: "",
    licenseNum: "",
    driverIcNo: "",
    yearsLicensed: "",
    relationship: "Named Insured",
  };
}

function blankVehicle(isMotorcycle = false) {
  return {
    id: uid(),
    vehicleRegNo: "",
    year: "",
    make: "",
    model: "",
    engineNo: "",
    chassisNo: "",
    cubicCapacity: "",
    marketValue: "",
    ownership: "Owned",
    primaryUse: "Personal",
    use: isMotorcycle ? "Motorcycle" : "Private Car",
    coverType: "Comprehensive",
    vehicleSubuse: isMotorcycle ? "Private" : "",
    ncd: "",
    previousPolicyNo: "",
  };
}

function DriversSection({ data, onChange, countryCode = "US", symbol = "$", regionPreset = {}, settings = {}, showNotification = null, policyType = "auto" }) {
  const isMotorcycleQuote = policyType === "Motorcycle" || String(policyType || "").toLowerCase().includes("bike") || String(policyType || "").toLowerCase().includes("motorcycle");
  const safeData = data || {};
  const driverList = Array.isArray(safeData) ? safeData : Array.isArray(safeData.drivers) ? safeData.drivers : [];
  const rawVehicleList = Array.isArray(safeData.vehicles) ? safeData.vehicles : [];
  const vehicleList = useMemo(() => {
    return rawVehicleList.map((v) => {
      if (isMotorcycleQuote && (!v.use || v.use === "Private Car")) {
        return { ...v, use: "Motorcycle", vehicleSubuse: v.vehicleSubuse || "Private" };
      }
      return v;
    });
  }, [rawVehicleList, isMotorcycleQuote]);

  const [drivers,  setDrivers]  = useState(
    () => (driverList.length > 0 ? driverList : [blankDriver()])
  );
  const [vehicles, setVehicles] = useState(
    () => (vehicleList.length > 0 ? vehicleList : [blankVehicle(isMotorcycleQuote)])
  );
  const [fetchingVehId, setFetchingVehId] = useState(null);

  // Sync drivers and vehicles when data prop changes
  useEffect(() => {
    setDrivers(driverList.length > 0 ? driverList : [blankDriver()]);
    setVehicles(
      vehicleList.length > 0
        ? vehicleList
        : [blankVehicle(isMotorcycleQuote)]
    );
  }, [data, policyType, isMotorcycleQuote]);

  const emit = (d, v, cf) => onChange({ drivers: d, vehicles: v, ...(cf ? { customFields: cf } : (safeData.customFields ? { customFields: safeData.customFields } : {})) });
  const updD = (index, k, v) => {
    const n = drivers.map((x, i) => {
      if (i !== index) return x;
      const next = { ...x, [k]: v };
      if (k === "firstName" || k === "lastName" || k === "yearsLicensed" || k === "relationship") return next;
      if (k === "licenseNum" || k === "licenseNumber") {
        next.licenseNum = v;
        next.licenseNumber = v;
      }
      if (k === "driverIcNo" || k === "icNumber") {
        next.driverIcNo = v;
        next.icNumber = v;
      }
      return next;
    });
    setDrivers(n);
    emit(n, vehicles);
  };
  const updV = (id, k, v) => { const n = vehicles.map((x) => x.id === id ? { ...x, [k]: v } : x); setVehicles(n); emit(drivers, n); };

  const driverValidationMap = useMemo(() => {
    return drivers.map((d) => {
      const errs = {};
      const drvDob = d.dob ? String(d.dob).trim().split("T")[0] : "";
      const drvId = String(d.icNumber || d.driverIcNo || "").trim();
      const drvGender = d.gender;
      const idType = countryCode === "MY" ? "MyKad" : countryCode === "SG" ? "NRIC" : countryCode === "UAE" ? "Emirates ID" : countryCode === "UK" ? "Driving Licence" : "ID";

      if (drvDob) {
        const parts = drvDob.split("-").map(Number);
        if (parts.length === 3 && parts[0] > 1900) {
          const bDate = new Date(parts[0], parts[1] - 1, parts[2]);
          const today = new Date();
          today.setHours(23, 59, 59, 999);
          if (bDate > today) {
            errs.dob = "Date of birth cannot be in the future";
          } else {
            let age = today.getFullYear() - bDate.getFullYear();
            const mDiff = today.getMonth() - bDate.getMonth();
            if (mDiff < 0 || (mDiff === 0 && today.getDate() < bDate.getDate())) {
              age--;
            }
            const minDriveAge = countryCode === "UK" ? 17 : 18;
            if (age < minDriveAge) {
              errs.dob = `Driver must be at least ${minDriveAge} years old to operate a vehicle (current age: ${age})`;
            } else if (age > 100) {
              errs.dob = "Please enter a valid date of birth (maximum 100 years)";
            }
          }
        }
      }

      if (drvId) {
        const idRes = validateIdNumber(idType, drvId, countryCode, false, drvDob || null, drvGender || null);
        if (!idRes.valid) {
          errs.icNumber = idRes.message;
          if (idRes.message.includes("Date of Birth") || idRes.message.includes("birth date") || idRes.message.includes("Birth year") || idRes.message.includes("born in")) {
            errs.dob = idRes.message;
          }
        } else if (drvDob) {
          const crossCheck = verifyIdentityCrossMatch({
            idType,
            idNumber: drvId,
            dob: drvDob,
            gender: drvGender,
            regionCode: countryCode,
          });
          if (!crossCheck.valid && crossCheck.errors.dob) {
            errs.dob = crossCheck.errors.dob;
            if (!errs.icNumber) errs.icNumber = crossCheck.errors.idNumber || crossCheck.errors.dob;
          }
        }
      }

      return errs;
    });
  }, [drivers, countryCode]);

  return (
    <div className="flex min-h-0 flex-col gap-5 px-6 py-4 overflow-y-auto flex-1">
      <div className="flex flex-col gap-2.5" data-field="drivers">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User size={14} style={{ color: "hsl(var(--primary))" }} />
            <span className="text-sm font-semibold text-foreground">Drivers ({drivers.length})</span>
          </div>
          <button type="button"
            onClick={() => { const n = [...drivers, blankDriver()]; setDrivers(n); emit(n, vehicles); }}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-sm text-xs font-medium cursor-pointer border-none hover:opacity-90"
            style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
            <Plus size={12} /> Add Driver
          </button>
        </div>
        {drivers.map((d, index) => {
          const dErrs = driverValidationMap[index] || {};
          const extracted = extractIdentityMetadata(
            countryCode === "MY" ? "MyKad" : countryCode === "SG" ? "NRIC" : "ID",
            d.icNumber || d.driverIcNo,
            countryCode
          );
          const hasSyncDob = Boolean(extracted?.dob && d.dob && extracted.dob !== d.dob);
          const hasSyncGender = Boolean(extracted?.gender && d.gender && extracted.gender !== d.gender);

          return (
            <CollapsibleCard key={d.id} icon={<User size={12} />} color="hsl(var(--primary))"
              title={[d.firstName, d.lastName].filter(Boolean).join(" ") || "New Driver"}
              badge={d.relationship}
              onRemove={() => { const n = drivers.filter((x) => x.id !== d.id); setDrivers(n); emit(n, vehicles); }}>
              <Field required name="firstName" label="First Name"    value={d.firstName}    onChange={(v) => updD(index, "firstName",    v)} placeholder="First" />
              <Field required name="lastName" label="Last Name"     value={d.lastName}     onChange={(v) => updD(index, "lastName",     v)} placeholder="Last" />
              <Field
                required
                name="dob"
                label="Date of Birth"
                type="date"
                value={d.dob}
                onChange={(v) => updD(index, "dob", v)}
                max={new Date().toISOString().slice(0, 10)}
                error={dErrs.dob}
              />
              <Dropdown       name="gender" label="Gender"        value={d.gender}       onChange={(v) => updD(index, "gender",       v)} options={["Male","Female","Other"]} placeholder="Select" error={dErrs.gender} />
              <Field
                required
                name="icNumber"
                label={getDriverIdLabel(countryCode)}
                value={d.icNumber || d.driverIcNo}
                onChange={(v) => updD(index, "icNumber", v)}
                placeholder={getDriverIdPlaceholder(countryCode)}
                error={dErrs.icNumber}
              />
              <Field          name="licenseNumber" label="License #"     value={d.licenseNumber || d.licenseNum}   onChange={(v) => updD(index, "licenseNumber",   v)} placeholder="DL number" />
              <Field          name="yearsLicensed" label="Years Licensed" type="number" value={d.yearsLicensed} onChange={(v) => updD(index, "yearsLicensed", v)} placeholder="0" />
              <Dropdown       name="relationship" label="Relationship"  value={d.relationship} onChange={(v) => updD(index, "relationship", v)} options={RELATIONSHIPS} />

              {(hasSyncDob || hasSyncGender) && (
                <div className="col-span-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-500">
                  <div className="flex items-center gap-2">
                    <WarningCircle size={15} weight="bold" className="shrink-0" />
                    <span>
                      {hasSyncDob ? `Driver DOB mismatch: ${dErrs.dob || `ID encodes birth date ${extracted.dob}`}` : `Gender mismatch: ID encodes ${extracted.gender}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 ml-auto">
                    {hasSyncDob && (
                      <button
                        type="button"
                        onClick={() => updD(index, "dob", extracted.dob)}
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                      >
                        Sync DOB ({extracted.dob})
                      </button>
                    )}
                    {hasSyncGender && (
                      <button
                        type="button"
                        onClick={() => updD(index, "gender", extracted.gender)}
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                      >
                        Sync Gender ({extracted.gender})
                      </button>
                    )}
                  </div>
                </div>
              )}
            </CollapsibleCard>
          );
        })}
      </div>
      <div className="flex flex-col gap-2.5" data-field="vehicles">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Car size={14} style={{ color: "hsl(var(--primary))" }} />
            <span className="text-sm font-semibold text-foreground">Vehicles ({vehicles.length})</span>
          </div>
          <button type="button"
            onClick={() => { const n = [...vehicles, blankVehicle(isMotorcycleQuote)]; setVehicles(n); emit(drivers, n); }}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-sm text-xs font-medium cursor-pointer border-none hover:opacity-90"
            style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
            <Plus size={12} /> Add Vehicle
          </button>
        </div>
        {vehicles.map((v) => {
          const isMoto = isMotorcycleQuote || v.use === "Motorcycle";
          const isMyRegion = countryCode === "MY";
          const vehicleTitle = [
            [v.year, v.make, v.model].filter(Boolean).join(" "),
            v.vehicleRegNo,
            v.coverType
          ].filter(Boolean).join(" • ") || (isMoto ? "New Motorcycle" : "New Vehicle");
          const subuseOptions = (() => {
            const use = (v.use || "").toLowerCase();
            switch (use) {
              case "private car":
              case "personal":
                return [{ value: "Personal Use", label: "Personal Use" }, { value: "Business Use", label: "Business Use" }];
              case "commercial vehicle (goods)":
              case "commercial goods":
                return [
                  { value: "Goods A Permit", label: "Goods A Permit" },
                  { value: "Goods C Permit", label: "Goods C Permit" },
                  { value: "Trailer", label: "Trailer" },
                ];
              case "commercial vehicle (passenger)":
                return [{ value: "Passenger", label: "Passenger" }, { value: "Special Type", label: "Special Type" }];
              case "motorcycle":
                return [{ value: "Private", label: "Private" }, { value: "Business", label: "Business" }, { value: "Trade", label: "Trade" }];
              default:
                return [{ value: "Special Type", label: "Special Type" }];
            }
          })();
          return (
            <CollapsibleCard key={v.id} icon={isMoto ? <Motorcycle size={12} /> : <Car size={12} />} color={isMoto ? "#f59e0b" : "#22c55e"}
              title={vehicleTitle}
              badge={v.use || (isMoto ? "Motorcycle" : "Private Car")}
              onRemove={() => { const n = vehicles.filter((x) => x.id !== v.id); setVehicles(n); emit(drivers, n); }}>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Field
                    required
                    name="vehicleRegNo"
                    label={countryCode === "US" ? `VIN (Vehicle Identification No) ${v.vehicleRegNo ? `(${v.vehicleRegNo.length}/17)` : ""}` : "Plate No / VIN"}
                    value={v.vehicleRegNo}
                    maxLength={countryCode === "US" ? 17 : undefined}
                    onChange={(val) => {
                      if (countryCode === "US") {
                        const clean = String(val || "").replace(/[^a-hj-npr-z0-9]/gi, "").toUpperCase().slice(0, 17);
                        const updated = { ...v, vehicleRegNo: clean, vin: clean || v.vin, chassisNo: clean || v.chassisNo };
                        const n = vehicles.map((item) => (item.id === v.id ? updated : item));
                        setVehicles(n);
                        emit(drivers, n);
                      } else {
                        updV(v.id, "vehicleRegNo", val);
                      }
                    }}
                    placeholder={getPlatePlaceholder(countryCode)}
                  />
                </div>
                <button
                  type="button"
                  disabled={fetchingVehId === v.id || !v.vehicleRegNo}
                  onClick={async () => {
                    if (!v.vehicleRegNo) return;
                    setFetchingVehId(v.id);
                    try {
                      const customConfig = {
                        ismApiKey: settings?.ismApiKey,
                        ismGatewayUrl: settings?.ismGatewayUrl,
                        dvlaApiKey: settings?.dvlaApiKey,
                        coverType: v.coverType,
                        use: isMoto ? "Motorcycle" : (v.use || "Private Car"),
                        policyType: policyType,
                        isMotorcycle: isMoto,
                      };
                      const res = await fetchVehicleFromGovRegistry(v.vehicleRegNo, countryCode, customConfig);
                      if (res && res.success) {
                        if (!res.isLive) {
                          const { confirm } = await import("@tauri-apps/plugin-dialog");
                          const proceed = await confirm(
                            `Live vehicle lookup for this region requires a connected API key.\n\nRegistry: ${res.source}\n\nWould you like to auto-fill with Demo Mock Data instead for testing purposes?`,
                            { title: 'Registry Query Notice', kind: 'warning' }
                          );
                          if (!proceed) {
                            setFetchingVehId(null);
                            return;
                          }
                        }

                        const updated = {
                          ...v,
                          vehicleRegNo: res.vehicleRegNo || v.vehicleRegNo,
                          make: res.make || v.make,
                          model: res.model || v.model,
                          year: res.year || v.year,
                          engineNo: res.engineNo || v.engineNo,
                          chassisNo: res.chassisNo || v.chassisNo,
                          cubicCapacity: res.cubicCapacity || v.cubicCapacity,
                          marketValue: res.marketValue ? String(res.marketValue) : v.marketValue,
                          abs: res.abs || v.abs,
                          esc: res.esc || v.esc,
                          tractionControl: res.tractionControl || v.tractionControl,
                          driveType: res.driveType || v.driveType,
                          airbags: res.airbags || v.airbags,
                          gvwrClass: res.gvwrClass || v.gvwrClass,
                          use: res.vehicleType === "Motorcycle" || isMoto ? "Motorcycle" : (v.use || "Private Car"),
                        };
                        const n = vehicles.map((item) => (item.id === v.id ? updated : item));
                        setVehicles(n);
                        emit(drivers, n);

                        if (res.isLive) {
                          showNotification?.(`Verified live vehicle data from ${res.source}`, "success");
                        } else {
                          showNotification?.(res.notice || "Loaded vehicle data in Sandbox mode.", "info");
                        }
                      } else {
                        const msg = res?.notice || res?.message || "Live registry query requires an API key in Settings > National Registries.";
                        showNotification?.(msg, "warning");
                      }
                    } catch (err) {
                      console.warn("Registry lookup:", err);
                      showNotification?.(err?.message || "Failed to query vehicle registry.", "warning");
                    } finally {
                      setFetchingVehId(null);
                    }
                  }}
                  className="h-8 px-2.5 mb-1 rounded-md bg-primary/15 border border-primary/30 text-primary text-[11px] font-bold hover:bg-primary/25 disabled:opacity-50 transition-all cursor-pointer shrink-0 flex items-center gap-1"
                  title="Query live vehicle registry (NHTSA / DVLA / VAHAN / JPJ)"
                >
                  {fetchingVehId === v.id ? (
                    <ArrowClockwise size={12} className="animate-spin" />
                  ) : (
                    <Shield size={12} weight="bold" />
                  )}
                  <span>{fetchingVehId === v.id ? "Fetching..." : "Govt Fetch"}</span>
                </button>
              </div>
              <Field required name="year" label="Year"  type="number" value={v.year}      onChange={(val) => updV(v.id, "year",      val)} placeholder="2024" />
              <Field required name="make" label="Make"               value={v.make}      onChange={(val) => updV(v.id, "make",      val)} placeholder="Toyota" />
              <Field required name="model" label="Model"              value={v.model}     onChange={(val) => updV(v.id, "model",     val)} placeholder="Camry" />
              <Field required={isMyRegion || countryCode === "IN"} name="engineNo" label="Engine No" value={v.engineNo} onChange={(val) => updV(v.id, "engineNo", val)} placeholder="Engine number" />
              <Field name="chassisNo" label="Chassis No"        value={v.chassisNo}     onChange={(val) => updV(v.id, "chassisNo",     val)} placeholder="Chassis number" />
              <Field name="cubicCapacity" label="Cubic Capacity (CC)" type="number" value={v.cubicCapacity} onChange={(val) => updV(v.id, "cubicCapacity", val)} placeholder="e.g. 1600" />
              <Field required name="marketValue" label={`Market Value ${symbol}`} type="number" value={v.marketValue} onChange={(val) => updV(v.id, "marketValue", val)} placeholder="Enter vehicle market value" />
              <Dropdown required name="coverType" label="Cover Type" value={v.coverType} onChange={(val) => updV(v.id, "coverType", val)} options={["Comprehensive","Third Party Fire & Theft","Third Party Only","Motorcycle"]} />
              <Dropdown label="Ownership"       value={v.ownership} onChange={(val) => updV(v.id, "ownership", val)} options={["Owned","Hire Purchase","Leased","Company"]} />
              <Dropdown label="Primary Use"     value={v.primaryUse} onChange={(val) => updV(v.id, "primaryUse", val)} options={["Personal","Business","Commercial"]} />
              <Dropdown label="Vehicle Use"     value={v.use}       onChange={(val) => updV(v.id, "use",       val)} options={VEHICLE_USES} />
              <Dropdown label="Vehicle Sub-Use" value={v.vehicleSubuse} onChange={(val) => updV(v.id, "vehicleSubuse", val)} options={subuseOptions} />
              {countryCode === "SG" && (
                <>
                  <Dropdown label="COE Category" value={v.coeCategory} onChange={(val) => updV(v.id, "coeCategory", val)} options={["Category A (<=1600cc)", "Category B (>1600cc)", "Category C (Goods)", "Category D (Motorcycle)", "Category E (Open)"]} />
                  <Field label="COE Expiry Date" type="date" value={v.coeExpiry} onChange={(val) => updV(v.id, "coeExpiry", val)} />
                  <Dropdown label="OPC Scheme (Off-Peak)" value={v.opcScheme} onChange={(val) => updV(v.id, "opcScheme", val)} options={["No", "Normal OPC", "Revised OPC"]} />
                </>
              )}
              {countryCode === "UAE" && (
                <>
                  <Field label="Mulkiya Expiry Date" type="date" value={v.mulkiyaExpiry} onChange={(val) => updV(v.id, "mulkiyaExpiry", val)} />
                  <Field label="TC No (Traffic Code)" value={v.trafficCodeNo} onChange={(val) => updV(v.id, "trafficCodeNo", val)} placeholder="e.g. 12345678" />
                  <Dropdown label="GCC Extension Cover" value={v.gccExtension} onChange={(val) => updV(v.id, "gccExtension", val)} options={["UAE Only", "UAE & Oman", "Full GCC Countries"]} />
                </>
              )}
              {countryCode === "IN" && (
                <>
                  <Field label="RTO City / Code" value={v.rtoCode} onChange={(val) => updV(v.id, "rtoCode", val)} placeholder="e.g. MH 02 (Mumbai)" />
                  <Field label="PUC Expiry Date" type="date" value={v.pucExpiry} onChange={(val) => updV(v.id, "pucExpiry", val)} />
                  <Field label="IDV (Insured Declared Value)" type="number" value={v.idv} onChange={(val) => updV(v.id, "idv", val)} placeholder="Enter IDV amount" prefix="₹" />
                </>
              )}
              {countryCode === "PH" && (
                <>
                  <Field label="MV File No" value={v.mvFileNo} onChange={(val) => updV(v.id, "mvFileNo", val)} placeholder="e.g. 1301-00000123456" />
                  <Field label="OR/CR Expiry Date" type="date" value={v.orCrExpiry} onChange={(val) => updV(v.id, "orCrExpiry", val)} />
                </>
              )}
              {(countryCode === "US" || countryCode === "UK") && (
                <>
                  <div className="col-span-2 sm:col-span-1">
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Field
                          label={`VIN (17-Character) ${v.vin ? `(${v.vin.length}/17)` : ""}`}
                          value={v.vin || ""}
                          maxLength={17}
                          onChange={(rawVal) => {
                            const clean = String(rawVal || "").replace(/[^a-hj-npr-z0-9]/gi, "").toUpperCase().slice(0, 17);
                            const updated = {
                              ...v,
                              vin: clean,
                              vehicleRegNo: clean || v.vehicleRegNo,
                              chassisNo: clean || v.chassisNo,
                            };
                            const n = vehicles.map((item) => (item.id === v.id ? updated : item));
                            setVehicles(n);
                            emit(drivers, n);
                          }}
                          placeholder="e.g. 1FTFW1ED5MFC00000"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={fetchingVehId === v.id || !(v.vin || v.vehicleRegNo)}
                        onClick={async () => {
                          const targetVin = (v.vin || v.vehicleRegNo || "").trim();
                          if (!targetVin) return;
                          setFetchingVehId(v.id);
                          try {
                            const isMoto = isMotorcycleQuote || v.use === "Motorcycle";
                            const customConfig = {
                              ismApiKey: settings?.ismApiKey,
                              ismGatewayUrl: settings?.ismGatewayUrl,
                              dvlaApiKey: settings?.dvlaApiKey,
                              coverType: v.coverType,
                              use: isMoto ? "Motorcycle" : (v.use || "Private Car"),
                              policyType: policyType,
                              isMotorcycle: isMoto,
                            };
                            const res = await fetchVehicleFromGovRegistry(targetVin, countryCode, customConfig);
                            if (res && res.success) {
                              const updated = {
                                ...v,
                                vin: targetVin,
                                vehicleRegNo: res.vehicleRegNo || targetVin,
                                chassisNo: res.chassisNo || targetVin,
                                make: res.make || v.make,
                                model: res.model || v.model,
                                year: res.year || v.year,
                                engineNo: res.engineNo || v.engineNo,
                                cubicCapacity: res.cubicCapacity || v.cubicCapacity,
                                marketValue: res.marketValue ? String(res.marketValue) : v.marketValue,
                                abs: res.abs || v.abs,
                                esc: res.esc || v.esc,
                                tractionControl: res.tractionControl || v.tractionControl,
                                driveType: res.driveType || v.driveType,
                                airbags: res.airbags || v.airbags,
                                gvwrClass: res.gvwrClass || v.gvwrClass,
                                use: res.vehicleType === "Motorcycle" || isMoto ? "Motorcycle" : (v.use || "Private Car"),
                              };
                              const n = vehicles.map((item) => (item.id === v.id ? updated : item));
                              setVehicles(n);
                              emit(drivers, n);

                              if (res.isLive) {
                                showNotification?.(`Decoded live VIN from ${res.source}: ${res.year} ${res.make} ${res.model}`, "success");
                              } else {
                                showNotification?.(res.notice || "Loaded vehicle data from registry.", "info");
                              }
                            } else {
                              showNotification?.(res?.notice || res?.message || "NHTSA VIN lookup returned no matches. Please check the 17-character VIN.", "warning");
                            }
                          } catch (err) {
                            console.warn("VIN decode error:", err);
                            showNotification?.(err?.message || "Failed to query VIN registry.", "warning");
                          } finally {
                            setFetchingVehId(null);
                          }
                        }}
                        className="h-8 px-2.5 mb-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold hover:bg-emerald-500/25 disabled:opacity-50 transition-all cursor-pointer shrink-0 flex items-center gap-1"
                        title="Query official US NHTSA VPIC database to decode 17-character VIN"
                      >
                        {fetchingVehId === v.id ? (
                          <ArrowClockwise size={13} className="animate-spin" />
                        ) : (
                          <ShieldCheck size={13} weight="bold" />
                        )}
                        <span>{fetchingVehId === v.id ? "Decoding..." : "NHTSA Decode"}</span>
                      </button>
                    </div>
                    {v.vin && v.vin.length < 17 && (
                      <div className="text-[10px] text-amber-500 mt-0.5">
                        {17 - v.vin.length} more characters required for standard 17-character VIN
                      </div>
                    )}
                    {v.vin && v.vin.length === 17 && (
                      <div className="text-[10px] text-emerald-400 mt-0.5 font-medium flex items-center gap-1">
                        ✓ Valid 17-character VIN format
                      </div>
                    )}
                  </div>
                  <Field label="Garaging ZIP / Postcode" value={v.garagingZip} onChange={(val) => updV(v.id, "garagingZip", val)} placeholder="Postal / ZIP" />
                </>
              )}
              {(v.abs || v.esc || v.driveType || v.gvwrClass) && (
                <div className="col-span-2 flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-400 font-medium my-1">
                  <span className="font-bold flex items-center gap-1">
                    <ShieldCheck size={14} weight="bold" /> NHTSA Safety Specs:
                  </span>
                  {v.abs && <span className="px-2 py-0.5 rounded bg-emerald-500/20">ABS: {v.abs}</span>}
                  {v.esc && <span className="px-2 py-0.5 rounded bg-emerald-500/20">ESC: {v.esc}</span>}
                  {v.driveType && <span className="px-2 py-0.5 rounded bg-emerald-500/20">Drive: {v.driveType}</span>}
                  {v.airbags && <span className="px-2 py-0.5 rounded bg-emerald-500/20">Airbags: {v.airbags}</span>}
                  {v.gvwrClass && <span className="px-2 py-0.5 rounded bg-emerald-500/20">GVWR: {v.gvwrClass}</span>}
                </div>
              )}
              <div className="h-40 col-span-2" />
            </CollapsibleCard>
          );
        })}
        <CustomFieldsRenderer
          section="drivers"
          appliesTo="motor"
          values={safeData.customFields || safeData}
          onChange={(k, v) => emit(drivers, vehicles, { ...(safeData.customFields || {}), [k]: v })}
        />
      </div>
    </div>
  );
}

function blankIncident() { return { id: uid(), date: "", type: "", driverName: "", description: "", atFault: false }; }

function IncidentsSection({ data, onChange }) {
  const safeData = data || {};
  const rawIncidents = Array.isArray(safeData.incidents) ? safeData.incidents : [];
  const initialNoIncidents = safeData.noIncidents !== undefined 
    ? Boolean(safeData.noIncidents) 
    : rawIncidents.length === 0;

  const [incidents,   setIncidents]   = useState(rawIncidents);
  const [noIncidents, setNoIncidents] = useState(initialNoIncidents);

  const todayNow = new Date();
  const todayStr = `${todayNow.getFullYear()}-${String(todayNow.getMonth() + 1).padStart(2, "0")}-${String(todayNow.getDate()).padStart(2, "0")}`;
  const fiveYearsAgoStr = `${todayNow.getFullYear() - 5}-${String(todayNow.getMonth() + 1).padStart(2, "0")}-${String(todayNow.getDate()).padStart(2, "0")}`;

  // Sync incidents when data prop changes
  useEffect(() => {
    const list = Array.isArray(safeData.incidents) ? safeData.incidents : [];
    setIncidents(list);
    setNoIncidents(
      safeData.noIncidents !== undefined 
        ? Boolean(safeData.noIncidents) 
        : list.length === 0
    );
  }, [data]);

  const emit = (items, none, cf) => onChange({ incidents: items, noIncidents: none, ...(cf ? { customFields: cf } : (safeData.customFields ? { customFields: safeData.customFields } : {})) });
  const updI = (id, k, v) => { const n = incidents.map((x) => x.id === id ? { ...x, [k]: v } : x); setIncidents(n); emit(n, noIncidents); };
  return (
    <div className="flex flex-col gap-4 px-6 py-4 overflow-y-auto flex-1">
      <div className={CARD_CLS}>
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-sm" style={{ background: "color-mix(in srgb, #eab308 15%, transparent)" }}>
              <Warning size={14} style={{ color: "#eab308" }} />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Violations & Claims</p>
              <p className="text-xs text-muted-foreground">Past 5 years underwriting history</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-medium">Clean record (No incidents)</span>
            <Toggle checked={noIncidents} onChange={(v) => {
              setNoIncidents(v);
              if (v) {
                emit([], true);
              } else {
                const n = incidents.length > 0 ? incidents : [blankIncident()];
                setIncidents(n);
                emit(n, false);
              }
            }} />
          </div>
        </div>
        {noIncidents ? (
          <div className="p-6 flex flex-col items-center justify-center text-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500">
              <CheckCircle size={22} weight="fill" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Clean Driving Record</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                No claims, at-fault collisions, or traffic violations recorded in the past 5 years.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNoIncidents(false);
                const n = incidents.length > 0 ? incidents : [blankIncident()];
                setIncidents(n);
                emit(n, false);
              }}
              className="mt-2 inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs font-medium border border-border bg-card hover:bg-muted text-foreground transition-colors cursor-pointer"
            >
              <Plus size={12} /> Add Incident or Claim
            </button>
          </div>
        ) : (
          <div className="p-4 flex flex-col gap-3">
            {incidents.length === 0 && (
              <div className="text-center py-4">
                <p className="text-sm text-muted-foreground italic mb-2">No incidents recorded yet.</p>
                <button
                  type="button"
                  onClick={() => {
                    const n = [blankIncident()];
                    setIncidents(n);
                    emit(n, false);
                  }}
                  className="inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs font-medium border border-border bg-card hover:bg-muted text-foreground transition-colors cursor-pointer"
                >
                  <Plus size={12} /> Add Incident
                </button>
              </div>
            )}
            {incidents.map((inc) => {
              const incDateError = inc.date && inc.date > todayStr
                ? "Incident date cannot be in the future"
                : inc.date && inc.date < fiveYearsAgoStr
                ? "Date is older than 5 years (underwriting only covers past 5 years)"
                : "";

              return (
                <CollapsibleCard key={inc.id} icon={<Warning size={12} />} color="#eab308"
                  title={inc.type || "New Incident"} badge={inc.atFault ? "At-Fault" : ""}
                  onRemove={() => {
                    const n = incidents.filter((x) => x.id !== inc.id);
                    setIncidents(n);
                    if (n.length === 0) {
                      setNoIncidents(true);
                      emit([], true);
                    } else {
                      emit(n, noIncidents);
                    }
                  }}>
                  <Field
                    label="Incident Date"
                    type="date"
                    value={inc.date}
                    onChange={(v) => updI(inc.id, "date", v)}
                    min={fiveYearsAgoStr}
                    max={todayStr}
                    error={incDateError}
                  />
                  <Dropdown label="Violation Type" value={inc.type} onChange={(v) => updI(inc.id, "type", v)} options={VIOLATION_TYPES} placeholder="Select type" />
                  <Field label="Driver Name" value={inc.driverName} onChange={(v) => updI(inc.id, "driverName", v)} placeholder="Which driver" />
                  <div className="flex items-center gap-2 pt-4">
                    <Toggle checked={inc.atFault} onChange={(v) => updI(inc.id, "atFault", v)} />
                    <span className="text-xs text-muted-foreground font-medium">At fault?</span>
                  </div>
                  <div className="col-span-2">
                    <FieldWrap label="Description">
                      <textarea rows={2} value={inc.description} onChange={(e) => updI(inc.id, "description", e.target.value)} placeholder="Brief description of violation or claim…"
                        className="w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none resize-none focus:border-primary/60 transition-colors" />
                    </FieldWrap>
                  </div>
                </CollapsibleCard>
              );
            })}
            {incidents.length > 0 && (
              <button type="button"
                onClick={() => { const n = [...incidents, blankIncident()]; setIncidents(n); emit(n, false); }}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-sm text-xs font-medium cursor-pointer border border-border bg-background text-muted-foreground hover:bg-muted transition-colors self-start">
                <Plus size={12} /> Add Another Incident
              </button>
            )}
          </div>
        )}
        <div className="p-4 pt-0">
          <CustomFieldsRenderer
            section="incidents"
            appliesTo="motor"
            values={safeData.customFields || safeData}
            onChange={(k, v) => emit(incidents, noIncidents, { ...(safeData.customFields || {}), [k]: v })}
          />
        </div>
      </div>
    </div>
  );
}

function CoverageSection({ data, onChange, symbol = "$", countryCode = "US", policyType }) {
  const safeData = data || {};
  const isMyRegion = countryCode === "MY";
  const isMotor = policyType === "Motor Vehicle" || policyType === "Motorcycle" || String(policyType || "").toLowerCase().includes("motor") || String(policyType || "").toLowerCase().includes("auto");
  const initialExcess = safeData.ownDamageExcess ?? safeData.collision ?? safeData.collisionDeductible ?? (typeof safeData.deductible === "number" ? safeData.deductible : "") ?? "500";
  const [form, setForm] = useState({
    bodilyInjury:    safeData.bodilyInjury    ?? "",
    propertyDamage:  safeData.propertyDamage  ?? "",
    medicalPayments: safeData.medicalPayments ?? "None",
    umbiLimits:      safeData.umbiLimits      ?? "",
    comprehensive:   safeData.comprehensive   ?? "500",
    collision:       initialExcess,
    ownDamageExcess: initialExcess,
    collisionDeductible: initialExcess,
    deductible:      initialExcess,
    personalAccident: safeData.personalAccident ?? "None",
    personalAccidentAmount: safeData.personalAccidentAmount ?? "",
    windscreen:      safeData.windscreen      ?? "",
    specialPerils:   safeData.specialPerils   ?? false,
    llop:            safeData.llop            ?? false,
    towing:          safeData.towing          ?? false,
    rentalCar:       safeData.rentalCar       ?? false,
    ...(isMotor ? { quoteWorkshop: safeData.quoteWorkshop ?? safeData.workshopType ?? "Panel Workshop", workshopType: safeData.workshopType ?? safeData.quoteWorkshop ?? "Panel Workshop", motorAdditionalExcess: safeData.motorAdditionalExcess ?? "", geoLimit: safeData.geoLimit ?? "", motorAdditionalNote: safeData.motorAdditionalNote ?? "" } : {}),
  });

  // Sync form when data prop changes
  useEffect(() => {
    const exc = safeData.ownDamageExcess ?? safeData.collision ?? safeData.collisionDeductible ?? (typeof safeData.deductible === "number" ? safeData.deductible : "") ?? "500";
    setForm({
      bodilyInjury:    safeData.bodilyInjury    ?? "",
      propertyDamage:  safeData.propertyDamage  ?? "",
      medicalPayments: safeData.medicalPayments ?? "None",
      umbiLimits:      safeData.umbiLimits      ?? "",
      comprehensive:   safeData.comprehensive   ?? "500",
      collision:       exc,
      ownDamageExcess: exc,
      collisionDeductible: exc,
      deductible:      exc,
      personalAccident: safeData.personalAccident ?? "None",
      personalAccidentAmount: safeData.personalAccidentAmount ?? "",
      windscreen:      safeData.windscreen      ?? "",
      specialPerils:   safeData.specialPerils   ?? false,
      llop:            safeData.llop            ?? false,
      towing:          safeData.towing          ?? false,
      rentalCar:       safeData.rentalCar       ?? false,
      ...(isMotor ? { quoteWorkshop: safeData.quoteWorkshop ?? safeData.workshopType ?? "Panel Workshop", workshopType: safeData.workshopType ?? safeData.quoteWorkshop ?? "Panel Workshop", motorAdditionalExcess: safeData.motorAdditionalExcess ?? "", geoLimit: safeData.geoLimit ?? "", motorAdditionalNote: safeData.motorAdditionalNote ?? "" } : {}),
    });
  }, [data, countryCode, policyType]);

  const upd = (k, v) => { const n = { ...form, [k]: v }; setForm(n); onChange(n); };
  const updPersonalAccident = (v) => {
    const n = {
      ...form,
      personalAccident: v,
      personalAccidentAmount: isMyRegion || v !== "Custom" ? "" : form.personalAccidentAmount,
    };
    setForm(n);
    onChange(n);
  };
  return (
    <div className="flex flex-col gap-4 px-6 py-4 overflow-y-auto flex-1">
      <SectionCard icon={<Shield size={14} />} title="Liability Coverage">
        <div className="grid grid-cols-2 gap-3">
          <Dropdown required label="Bodily Injury"     value={form.bodilyInjury}    onChange={(v) => upd("bodilyInjury",    v)} options={BI_LIMITS.map((v) => ({ value: v, label: `${symbol}${v}k` }))} placeholder="Select" />
          <Dropdown required label="Property Damage"   value={form.propertyDamage}  onChange={(v) => upd("propertyDamage",  v)} options={PD_LIMITS.map((v) => ({ value: v, label: `${symbol}${v}` }))}  placeholder="Select" />
          <Dropdown          label="Medical Payments"  value={form.medicalPayments} onChange={(v) => upd("medicalPayments", v)} options={["None",`${symbol}1,000`,`${symbol}2,000`,`${symbol}5,000`,`${symbol}10,000`]} />
          {!isMyRegion && <Dropdown          label="Uninsured Motorist" value={form.umbiLimits}     onChange={(v) => upd("umbiLimits",      v)} options={BI_LIMITS.map((v) => ({ value: v, label: `${symbol}${v}k` }))} placeholder="Select" />}
        </div>
      </SectionCard>
      <SectionCard icon={<Car size={14} />} title={isMotor ? "Physical Damage & Excess Schedule" : "Physical Damage"}>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={countryCode === "US" ? "Collision Deductible / Excess" : "Own Damage Excess / Deductible"}
            name="ownDamageExcess"
            value={form.ownDamageExcess}
            onChange={(v) => {
              const n = {
                ...form,
                ownDamageExcess: v,
                collision: v,
                collisionDeductible: v,
                deductible: v,
              };
              setForm(n);
              onChange(n);
            }}
            placeholder="e.g. 0 or 400 or 500"
            prefix={symbol || "RM"}
          />
          {isMotor ? (
            <Field
              name="motorAdditionalExcess"
              label="Compulsory / Additional Excess"
              value={form.motorAdditionalExcess}
              onChange={(v) => upd("motorAdditionalExcess", v)}
              placeholder="e.g. 400 for unnamed/young driver"
              prefix={symbol || "RM"}
            />
          ) : (
            <Dropdown
              label="Collision Deductible"
              value={form.collision}
              onChange={(v) => {
                const n = { ...form, collision: v, ownDamageExcess: v, deductible: v, collisionDeductible: v };
                setForm(n);
                onChange(n);
              }}
              options={DEDUCTIBLES.map((v) => ({ value: v, label: `${symbol}${v}` }))}
            />
          )}
          {isMotor && (
            <Dropdown
              required
              label="Workshop Classification"
              value={form.quoteWorkshop || form.workshopType}
              onChange={(v) => {
                const n = { ...form, quoteWorkshop: v, workshopType: v };
                setForm(n);
                onChange(n);
              }}
              options={["Panel Workshop", "Own Workshop", "Authorized Dealer Workshop"]}
            />
          )}
          <Dropdown
            label="Comprehensive / Other Deductible"
            value={form.comprehensive}
            onChange={(v) => upd("comprehensive", v)}
            options={DEDUCTIBLES.map((v) => ({ value: v, label: `${symbol}${v}` }))}
          />
        </div>
      </SectionCard>
      <SectionCard icon={<Shield size={14} />} title="Additional Coverages">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Dropdown
              label="Personal Accident"
              value={form.personalAccident}
              onChange={updPersonalAccident}
              options={isMyRegion ? ["None", `${symbol}10,000`, `${symbol}20,000`, `${symbol}50,000`] : ["None", "Custom"]}
            />
            <Field
              label={countryCode === "US" ? "Glass / Windshield Cover" : "Windscreen Cover"}
              type="number"
              value={form.windscreen}
              onChange={(v) => upd("windscreen", v)}
              placeholder={countryCode === "US" ? "Enter glass coverage value" : "Enter windscreen value"}
              prefix={symbol || "$"}
            />
          </div>
          {!isMyRegion && form.personalAccident === "Custom" && (
            <Field
              label="Personal Accident Amount"
              type="number"
              value={form.personalAccidentAmount}
              onChange={(v) => upd("personalAccidentAmount", v)}
              placeholder="Enter custom amount"
              prefix={symbol || "$"}
            />
          )}
          <div className="flex items-center justify-between p-3 rounded-sm border border-border cursor-pointer hover:bg-muted/20 transition-colors"
            onClick={() => upd("specialPerils", !form.specialPerils)}>
            <div>
              <p className="text-sm font-medium text-foreground">Special Perils / Flood Cover</p>
              <p className="text-xs text-muted-foreground">Covers flood, storm, landslide damage</p>
            </div>
            <Toggle checked={!!form.specialPerils} onChange={(v) => upd("specialPerils", v)} />
          </div>
          {isMyRegion && (
            <div className="flex items-center justify-between p-3 rounded-sm border border-border cursor-pointer hover:bg-muted/20 transition-colors"
              onClick={() => upd("llop", !form.llop)}>
              <div>
                <p className="text-sm font-medium text-foreground">Legal Liability to Passengers (LLOP)</p>
                <p className="text-xs text-muted-foreground">Covers legal liability to passengers</p>
              </div>
              <Toggle checked={!!form.llop} onChange={(v) => upd("llop", v)} />
            </div>
          )}
          {[
            { key: "towing",    label: "Towing & Roadside Assistance", sub: "24/7 emergency towing"              },
            { key: "rentalCar", label: "Rental Car Reimbursement",      sub: `Up to ${symbol}30/day while repairing` },
          ].map(({ key, label, sub }) => (
            <div key={key} className="flex items-center justify-between p-3 rounded-sm border border-border cursor-pointer hover:bg-muted/20 transition-colors"
              onClick={() => upd(key, !form[key])}>
              <div>
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground">{sub}</p>
              </div>
              <Toggle checked={!!form[key]} onChange={(v) => upd(key, v)} />
            </div>
          ))}
          {isMotor && (
            <Field required name="geoLimit" label="Geo Limit" value={form.geoLimit} onChange={(v) => upd("geoLimit", v)} placeholder={getGeoLimitPlaceholder(countryCode)} />
          )}
        </div>
      </SectionCard>
      {isMotor && (
        <div className="pt-2">
          <FieldWrap label="Additional Notes">
            <textarea rows={3} name="motorAdditionalNote" value={form.motorAdditionalNote} onChange={(e) => upd("motorAdditionalNote", e.target.value)} placeholder="Optional notes…"
              className="w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none resize-none focus:border-primary/60 transition-colors" />
          </FieldWrap>
        </div>
      )}
    </div>
  );
}

function getQuoteValidationErrors(quoteData, policyType, countryCode = "US") {
  return validateMotorQuote(quoteData, policyType, countryCode);
}

function ReviewSection({ quoteData, onJumpTo, policyType, symbol = "$", countryCode = "US", insured }) {
  const isDwelling = isDwellingType(policyType);
  const isMyRegion = countryCode === "MY";
  const dwellingPolicy = quoteData.policy || quoteData || {};
  const dwellingCoverage = quoteData.coverage || {};
  const errors = getQuoteValidationErrors(quoteData, policyType, countryCode);

  const carriers = (quoteData.setup?.carriers || []).filter((c) => c.enabled);
  const drivers  = quoteData.drivers?.drivers  || [];
  const vehicles = quoteData.drivers?.vehicles || [];

  const formatMoney = (value) => {
    if (value === null || value === undefined || value === "") return "";
    const num = Number(value);
    if (!Number.isFinite(num)) return `${symbol}${value}`;
    return `${symbol}${num.toLocaleString()}`;
  };

  return (
    <div className="overflow-y-auto flex-1 px-6 py-4 pb-32 space-y-4">
      <SectionCard
        icon={<Shield size={14} />}
        title={isDwelling ? "Property Quotation Review & Underwriting Summary" : "Motor Quotation Review & Underwriting Summary"}
        subtitle="Verify quotation schedule details and dispatch for live comparison in Quote Results"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Column: 7 columns for Schedule Summary */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3.5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <p className="text-sm font-semibold text-foreground">
                {isDwelling ? "Dwelling Schedule Summary" : "Motor Schedule Summary"}
              </p>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border/80">
                {quoteData.quoteRef || quoteData.setup?.refNum || "—"}
              </span>
            </div>

            {/* Key-Value Badge Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Policy Type</span>
                <span className="font-semibold text-foreground text-xs">{quoteData.setup?.policyType || policyType || "Comprehensive"}</span>
              </div>
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Billing / Payment Mode</span>
                <span className="font-semibold text-foreground text-xs">{quoteData.policy?.paymentFrequency || "Annual"}</span>
              </div>
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Effective Date</span>
                <span className="font-semibold text-foreground text-xs">{quoteData.policy?.effectiveDate || "—"}</span>
              </div>
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Expiry Date</span>
                <span className="font-semibold text-foreground text-xs">{quoteData.policy?.expiryDate || "—"}</span>
              </div>
              {isDwelling ? (
                <>
                  <div className="bg-primary/5 p-2.5 rounded border border-primary/20">
                    <span className="text-primary text-[11px] block font-medium">Building Sum Insured</span>
                    <span className="font-bold text-primary text-sm">{formatMoney(dwellingPolicy.buildingSumInsured) || "—"}</span>
                  </div>
                  <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                    <span className="text-muted-foreground text-[11px] block">Contents Sum Insured</span>
                    <span className="font-semibold text-foreground text-xs">{formatMoney(dwellingPolicy.contentsSumInsured) || "—"}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-primary/5 p-2.5 rounded border border-primary/20">
                    <span className="text-primary text-[11px] block font-medium">Vehicle Sum Insured (Market Value)</span>
                    <span className="font-bold text-primary text-sm">{formatMoney(vehicles[0]?.marketValue) || "—"}</span>
                  </div>
                  <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                    <span className="text-muted-foreground text-[11px] block">Cover Type</span>
                    <span className="font-semibold text-foreground text-xs">{vehicles[0]?.coverType || "Comprehensive"}</span>
                  </div>
                  <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                    <span className="text-muted-foreground text-[11px] block">Own Damage Excess</span>
                    <span className="font-semibold text-foreground text-xs">{quoteData.coverage?.ownDamageExcess || quoteData.coverage?.collision || quoteData.coverage?.deductible ? formatMoney(quoteData.coverage.ownDamageExcess || quoteData.coverage.collision || quoteData.coverage.deductible) : "Nil / Zero Excess"}</span>
                  </div>
                  <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                    <span className="text-muted-foreground text-[11px] block">Workshop Classification</span>
                    <span className="font-semibold text-foreground text-xs">{quoteData.coverage?.quoteWorkshop || quoteData.coverage?.workshopType || "Panel Workshop"}</span>
                  </div>
                </>
              )}
            </div>

            {/* Primary Insured Card */}
            <div className="p-2.5 rounded border border-border/60 bg-muted/20 text-xs flex items-center justify-between">
              <div>
                <span className="text-muted-foreground text-[11px] block">Primary Insured (Proposer)</span>
                <span className="font-semibold text-foreground">{insured?.name || quoteData?.policy?.clientName || "—"}</span>
                {(insured?.idNo || quoteData?.policy?.clientIdNo) && (
                  <span className="text-[11px] text-muted-foreground block mt-0.5">
                    {insured?.idType || "ID"}: {insured?.idNo || quoteData?.policy?.clientIdNo}
                  </span>
                )}
              </div>
              <div className="text-right">
                <span className="text-muted-foreground text-[11px] block">Contact Details</span>
                <span className="text-foreground text-[11px] font-medium block">{insured?.phone || "—"}</span>
                <span className="text-muted-foreground text-[10px] block">{insured?.email || "—"}</span>
              </div>
            </div>

            {/* Drivers Breakdown */}
            {!isDwelling && drivers.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium block">
                    Permitted Drivers ({drivers.length}):
                  </span>
                  <button type="button" onClick={() => onJumpTo(2, "drivers")} className="text-[11px] text-primary hover:underline cursor-pointer border-none bg-transparent">Edit Drivers →</button>
                </div>
                <div className="space-y-1">
                  {drivers.map((d, idx) => (
                    <div key={d.id || idx} className="flex items-center justify-between bg-muted/40 px-2.5 py-1.5 rounded border border-border/60 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          {[d.firstName, d.lastName].filter(Boolean).join(" ") || `Driver ${idx + 1}`}
                          <span className="text-muted-foreground ml-1">({d.relationship || "Named Insured"})</span>
                        </span>
                        {d.dob && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-foreground border border-border/60">
                            DOB: {d.dob}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        {(d.icNumber || d.driverIcNo) && (
                          <span className="px-1.5 py-0.5 rounded bg-muted/60 text-muted-foreground border border-border/50">
                            IC: {d.icNumber || d.driverIcNo}
                          </span>
                        )}
                        {(d.licenseNumber || d.licenseNum) ? (
                          <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-medium">
                            DL: {d.licenseNumber || d.licenseNum}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 text-[10px]">
                            No DL
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Vehicles Breakdown */}
            {!isDwelling && vehicles.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium block">
                    Insured Vehicles ({vehicles.length}):
                  </span>
                  <button type="button" onClick={() => onJumpTo(2, "vehicles")} className="text-[11px] text-primary hover:underline cursor-pointer border-none bg-transparent">Edit Vehicles →</button>
                </div>
                <div className="space-y-1.5">
                  {vehicles.map((v, idx) => (
                    <div key={v.id || idx} className="bg-muted/40 p-2.5 rounded border border-border/60 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">
                          {[v.year, v.make, v.model].filter(Boolean).join(" ") || `Vehicle ${idx + 1}`}
                        </span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-primary/10 text-primary font-bold border border-primary/20">
                          {v.vehicleRegNo || "NO PLATE"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                        {v.coverType && <span className="px-1.5 py-0.5 rounded bg-muted border border-border/60">{v.coverType}</span>}
                        {v.marketValue && <span className="px-1.5 py-0.5 rounded bg-muted border border-border/60 font-medium text-foreground">SI: {formatMoney(v.marketValue)}</span>}
                        {v.engineNo && <span className="px-1.5 py-0.5 rounded bg-muted border border-border/60">Engine: {v.engineNo}</span>}
                        {v.use && <span className="px-1.5 py-0.5 rounded bg-muted border border-border/60">{v.use}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Dwelling Info if Dwelling Policy */}
            {isDwelling && (
              <div className="pt-2 border-t border-border space-y-2 text-xs">
                <div className="p-2.5 rounded bg-muted/30 border border-border/50 grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Property Type</span>
                    <span className="font-medium text-foreground">{dwellingPolicy.propertyType || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Construction Class</span>
                    <span className="font-medium text-foreground">{dwellingPolicy.constructionClass || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Roof Type</span>
                    <span className="font-medium text-foreground">{dwellingPolicy.roofType || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Mortgagee Bank</span>
                    <span className="font-medium text-foreground">{dwellingPolicy.mortgageeBank || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Floors / Year Built</span>
                    <span className="font-medium text-foreground">
                      {[dwellingPolicy.floors ? `${dwellingPolicy.floors} floors` : null, dwellingPolicy.yearBuilt ? `Built ${dwellingPolicy.yearBuilt}` : null].filter(Boolean).join(", ") || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Strata Title</span>
                    <span className="font-medium text-foreground">{dwellingPolicy.isStrata ? "Yes (Strata Property)" : "No (Landed Property)"}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-muted-foreground text-[11px] block">Risk Address</span>
                    <span className="font-medium text-foreground">{[dwellingPolicy.riskAddress, dwellingPolicy.riskCity, dwellingPolicy.riskState, dwellingPolicy.riskPostal || dwellingPolicy.postalCode].filter(Boolean).join(", ") || "—"}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Active Carriers list */}
            <div className="pt-2.5 border-t border-border mt-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Shield size={13} className="text-primary" />
                  Selected Underwriting Carriers
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  {carriers.length} Carriers Active
                </span>
              </div>
              {carriers.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {carriers.map((c) => (
                    <span
                      key={c.id || c.name}
                      className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md bg-muted/60 text-foreground border border-border font-medium hover:border-primary/40 transition-colors"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                      {c.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">No carriers selected in Setup</p>
              )}
            </div>
          </div>

          {/* Right Column: 5 columns for Underwriting Readiness */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <p className="text-sm font-semibold text-foreground">Underwriting Readiness</p>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${errors.length === 0 ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30" : "bg-destructive/15 text-destructive border border-destructive/30"}`}>
                {errors.length === 0 ? "Ready to Dispatch" : `${errors.length} Issue${errors.length > 1 ? "s" : ""} to Fix`}
              </span>
            </div>

            {errors.length === 0 ? (
              <div className="flex items-start gap-2.5 rounded-md bg-emerald-500/10 p-3 text-xs text-emerald-500 font-medium border border-emerald-500/20">
                <CheckCircle size={18} weight="fill" className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-emerald-500 text-xs">All mandatory fields complete</p>
                  <p className="text-muted-foreground text-[11px] mt-0.5">Vehicle, driver, and policy schedules are validated according to {countryCode} regional underwriting requirements.</p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="p-2.5 rounded bg-destructive/10 border border-destructive/20 text-xs text-destructive font-medium flex items-center gap-1.5">
                  <WarningCircle size={15} weight="bold" className="shrink-0" />
                  <span>Mandatory required fields must be completed:</span>
                </div>
                {errors.map((err, i) => (
                  <div key={i} className="flex items-center justify-between rounded bg-muted/40 p-2.5 text-xs border border-border hover:border-destructive/40 transition-colors">
                    <span className="text-foreground text-[11px] font-medium">• {err.message}</span>
                    <button
                      type="button"
                      onClick={() => onJumpTo(err.step, err.field)}
                      className="font-bold underline cursor-pointer border-none bg-transparent text-primary hover:text-primary/80 shrink-0 ml-2 text-xs flex items-center gap-1"
                    >
                      Fix this →
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Dispatch Summary */}
            <div className="p-3 rounded-md border border-border bg-muted/20 space-y-2 text-xs mt-3">
              <span className="text-xs font-semibold text-foreground block">Quotation Dispatch Summary</span>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Active Carriers:</span>
                <span className="font-medium text-foreground">{carriers.length} Insurer(s)</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Rating Region:</span>
                <span className="font-medium text-foreground">{countryCode}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Primary Sum Insured:</span>
                <span className="font-bold text-foreground">
                  {formatMoney(isDwelling ? dwellingPolicy.buildingSumInsured : vehicles[0]?.marketValue) || "—"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

export default function AutoQuote(props) {
  const { onBack, setActivePage: setActivePageProp, initialPolicyType, initialPolicyData, clientBreadcrumbSource } = props;
  const { settings, regionPreset: presetFromSettings } = useSettings();
  const { fmt, symbol }    = useCurrency();
  const clientsRaw         = useAppStore((s) => s.clients);
  const activeClientId     = useAppStore((s) => s.activeClientId);
  const policiesRaw        = useAppStore((s) => s.policies);
  const policyDraft        = useAppStore((s) => s.policyDraft);
  const quoteDrafts        = useAppStore((s) => s.quoteDrafts);
  const setActivePageStore = useAppStore((s) => s.setActivePage);
  const setPolicyDraft     = useAppStore((s) => s.setPolicyDraft);
  const showNotification   = useAppStore((s) => s.showNotification);
  const saveQuoteDraft     = useAppStore((s) => s.saveQuoteDraft);
  const addPolicy          = useAppStore((s) => s.addPolicy);
  const setActivePage      = setActivePageProp ?? setActivePageStore;
  const clients            = useMemo(
    () => (clientsRaw ?? []).filter((c) => c && c.id),
    [clientsRaw]
  );
  const policies           = useMemo(
    () => (policiesRaw ?? []).filter((p) => p && p.id),
    [policiesRaw]
  );
  const client = (policyDraft?.clientId ? clients.find((c) => String(c.id) === String(policyDraft.clientId)) : null)
    ?? (policyDraft?.clientName ? clients.find((c) =>
        c.name === policyDraft.clientName ||
        c.displayName === policyDraft.clientName ||
        c.businessName === policyDraft.clientName ||
        c.fullName === policyDraft.clientName
      ) : null)
    ?? (activeClientId ? clients.find((c) => String(c.id) === String(activeClientId)) : null)
    ?? null;
  const regionPreset = useMemo(() => {
    const preset = presetFromSettings || {};
    const code = preset.code || settings?.countryCode || "US";
    return {
      ...preset,
      code,
      countryCode: code,
      country: preset.name || settings?.country || COUNTRY_NAME_BY_CODE[code] || "",
      currencySymbol: preset.currencySymbol || symbol,
      currency: preset.currency || settings?.currency || "USD",
      taxLabel: preset.taxLabel || settings?.taxLabel || "Tax",
      taxRate: preset.taxRate ?? settings?.taxRate ?? 0,
      stampDuty: preset.stampDuty ?? 0,
      ncdOptions: preset.ncdOptions || [],
      taxExemptions: preset.taxExemptions || [],
      dwellingCoverages: preset.dwellingCoverages || [],
      dwellingPropertyTypes: preset.dwellingPropertyTypes || [],
      motorFields: preset.motorFields || [],
      entityTypes: preset.entityTypes || [],
      idTypes: preset.idTypes || {},
    };
  }, [presetFromSettings, settings?.countryCode, settings?.country, settings?.currency, settings?.taxLabel, settings?.taxRate, symbol]);
  const clientAddress = useMemo(() => {
    if (policyDraft?.clientAddress) return policyDraft.clientAddress;
    if (!client) return null;
    return buildClientAddressSource(client, regionPreset.country);
  }, [client, policyDraft?.clientAddress, regionPreset.country]);
  const policyType = canonicalPolicyType(
    initialPolicyType ||
    policyDraft?.policyType ||
    policyDraft?.editingPolicy?.policyType ||
    policyDraft?.quoteData?.policy?.policyType ||
    "auto"
  );
  const normalizedPolicyType = String(policyType || "").trim().toLowerCase();
  const isDwelling = isDwellingType(policyType);
  const isAuto =
    !isDwelling &&
    !normalizedPolicyType.includes("contractor") &&
    !normalizedPolicyType.includes("all risk") &&
    !normalizedPolicyType.includes("erection") &&
    !normalizedPolicyType.includes("engineering") &&
    !normalizedPolicyType.includes("workmen") &&
    !normalizedPolicyType.includes("bond") &&
    (
      normalizedPolicyType.includes("motor") ||
      normalizedPolicyType.includes("auto") ||
      normalizedPolicyType.includes("vehicle") ||
      normalizedPolicyType.includes("private car") ||
      normalizedPolicyType.includes("motor car") ||
      (/\bcar\b/i.test(normalizedPolicyType)) ||
      normalizedPolicyType.includes("bike") ||
      normalizedPolicyType.includes("road warrior") ||
      normalizedPolicyType === "comprehensive" ||
      normalizedPolicyType === "third party" ||
      normalizedPolicyType === "" ||
      Boolean(policyDraft?.vehicleRegistration || policyDraft?.vehicleRegNo || policyDraft?.quoteData?.drivers?.vehicles?.length)
    );

  const policyTypeNeedsFallback = !isDwelling && !isAuto;
  const activeClientSnapshot = useMemo(() => {
    const effectiveId = policyDraft?.clientId || activeClientId;
    if (!effectiveId) return null;
    return clients.find((c) => String(c?.id) === String(effectiveId)) ?? null;
  }, [activeClientId, policyDraft?.clientId, clients]);
  const wizardClient = client || activeClientSnapshot;
  
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [visitedSteps, setVisitedSteps] = useState(() => new Set([0]));

  useEffect(() => {
    setVisitedSteps((prev) => {
      const next = new Set(prev);
      next.add(currentStep);
      return next;
    });
  }, [currentStep]);
  const [draftSaved, setDraftSaved] = useState(false);
  const [prefillBannerClient, setPrefillBannerClient] = useState("");
  const [prefillDismissed, setPrefillDismissed] = useState(false);
  const autosaveDraftIdRef = useRef(policyDraft?.restoredDraftId || policyDraft?.id || null);
  const prefillSignatureRef = useRef("");
  const draftSessionRef = useRef("");
  const didLegacyDraftImport = useRef(false);
  const driversSnapshotRef = useRef(null);
  const lastSavedSnapRef = useRef(null);
  const isDirtyRef = useRef(false);

  useEffect(() => {
    const sessionKey = [
      policyDraft?.clientId || "",
      policyType || "",
      policyDraft?.editingPolicy?.id || "",
      policyDraft?.restoredDraftId || "",
      policyDraft?.forceNewDraftId ? "fresh" : "resume",
    ].join(":");

    if (draftSessionRef.current === sessionKey) return;
    draftSessionRef.current = sessionKey;

    if (policyDraft?.forceNewDraftId && !policyDraft?.editingPolicy?.id && !policyDraft?.restoredDraftId) {
      autosaveDraftIdRef.current = null;
    } else if (policyDraft?.restoredDraftId) {
      autosaveDraftIdRef.current = policyDraft.restoredDraftId;
    }
  }, [policyDraft?.clientId, policyDraft?.editingPolicy?.id, policyDraft?.forceNewDraftId, policyDraft?.restoredDraftId, policyType]);

  const initialQuoteData = useMemo(() => {
    const base = sanitizeQuoteDataForPolicyType(
      policyDraft?.quoteData ?? { setup: {}, policy: {}, drivers: {}, incidents: {}, coverage: {}, business: {}, assets: {}, liability: {} },
      policyType
    );
    const sourceClient = wizardClient;
    if (!sourceClient) return base;

    const prefill = prefillFromClient(sourceClient, policyType, regionPreset.country);
    const next = {
      ...base,
      policy: { ...(base.policy || {}) },
      drivers: normalizeDriversSection(base.drivers),
    };

    if (isDwellingType(policyType)) {
      next.policy = {
        ...(base.policy || {}),
        insured_name: prefill.clientName,
        insured_ic: prefill.clientIdNo,
        insured_phone: prefill.clientPhone,
        insured_email: prefill.clientEmail,
        riskAddress: prefill.riskAddress,
        riskCity: prefill.riskCity,
        riskState: prefill.riskState,
        riskPostal: prefill.riskPostal,
        postalCode: prefill.riskPostal,
        country: prefill.riskCountry,
      };
      return next;
    }

    const existingDrivers = Array.isArray(next.drivers?.drivers) ? next.drivers.drivers : [];
    const existingFirst = existingDrivers[0] || {};
    const isMoto = policyType === "Motorcycle" || String(policyType || "").toLowerCase().includes("bike") || String(policyType || "").toLowerCase().includes("motorcycle");

    const baseVehicles =
      (Array.isArray(base.drivers?.vehicles) && base.drivers.vehicles.filter((v) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model))) ||
      (Array.isArray(base.vehicles) && base.vehicles.filter((v) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model))) ||
      (Array.isArray(next.drivers?.vehicles) && next.drivers.vehicles.filter((v) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model))) ||
      (Array.isArray(next.vehicles) && next.vehicles.filter((v) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model))) ||
      (Array.isArray(policyDraft?.vehicles) && policyDraft.vehicles.filter((v) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model))) ||
      (policyDraft?.editingPolicy?.vehicles && Array.isArray(policyDraft.editingPolicy.vehicles) ? policyDraft.editingPolicy.vehicles : []) ||
      [];
    const prefillVehicles = (Array.isArray(prefill?.vehicles) && prefill.vehicles) || [];

    const fallbackVehicleFromProps = (() => {
      const reg = policyDraft?.vehicleRegistration || policyDraft?.vehicleRegNo || policyDraft?.editingPolicy?.vehicleRegNo || policyDraft?.editingPolicy?.vehicleRegistration || policyDraft?.editingPolicy?.data?.vehicleRegNo;
      if (!reg) return null;
      const ep = policyDraft?.editingPolicy || {};
      return {
        id: "veh-" + (ep.id || uid()),
        vehicleRegNo: reg,
        make: ep.make || ep.data?.make || "",
        model: ep.model || ep.data?.model || "",
        year: ep.year || ep.data?.year || new Date().getFullYear(),
        engineNumber: ep.engineNumber || ep.data?.engineNumber || "",
        chassisNumber: ep.chassisNumber || ep.data?.chassisNumber || "",
        marketValue: ep.sumInsured || ep.marketValue || 50000,
        coverType: ep.coverType || "Comprehensive",
        use: isMoto ? "Motorcycle" : "Private",
        vehicleSubuse: "Private",
      };
    })();

    const effectiveVehicles = baseVehicles.length > 0
      ? baseVehicles
      : fallbackVehicleFromProps
      ? [fallbackVehicleFromProps]
      : prefillVehicles.length > 0
      ? prefillVehicles
      : [blankVehicle(isMoto)];

    const existingVehicles = isMoto
      ? effectiveVehicles.map((v) => ({ ...v, use: "Motorcycle", vehicleSubuse: v.vehicleSubuse || "Private" }))
      : effectiveVehicles;

    const prefillFirst = (prefill?.drivers || [])[0] || {};
    const resolvedFirst = {
      ...blankDriver(),
      ...prefillFirst,
      ...existingFirst,
      id: existingFirst.id || prefillFirst.id || uid(),
      firstName: (existingFirst.firstName && existingFirst.firstName.trim()) || (prefillFirst.firstName && prefillFirst.firstName.trim()) || "",
      lastName: (existingFirst.lastName && existingFirst.lastName.trim()) || (prefillFirst.lastName && prefillFirst.lastName.trim()) || "",
      dob: existingFirst.dob || prefillFirst.dob || "",
      gender: existingFirst.gender || prefillFirst.gender || "Male",
      icNumber: existingFirst.icNumber || existingFirst.driverIcNo || prefillFirst.icNumber || prefill.clientIdNo || "",
      driverIcNo: existingFirst.driverIcNo || existingFirst.icNumber || prefillFirst.driverIcNo || prefill.clientIdNo || "",
      yearsLicensed: existingFirst.yearsLicensed || prefillFirst.yearsLicensed || "",
      relationship: existingFirst.relationship || prefillFirst.relationship || "Named Insured",
      licenseNumber: (existingFirst.licenseNumber && existingFirst.licenseNumber.trim()) || (existingFirst.licenseNum && existingFirst.licenseNum.trim()) || prefillFirst.licenseNumber || prefillFirst.licenseNum || prefill.licenseNumber || prefill.licenseNum || "",
      licenseNum: (existingFirst.licenseNum && existingFirst.licenseNum.trim()) || (existingFirst.licenseNumber && existingFirst.licenseNumber.trim()) || prefillFirst.licenseNum || prefillFirst.licenseNumber || prefill.licenseNum || prefill.licenseNumber || "",
    };

    next.drivers = {
      ...next.drivers,
      vehicles: existingVehicles,
      drivers: existingDrivers.length > 0
        ? [resolvedFirst, ...existingDrivers.slice(1)]
        : [resolvedFirst],
    };
    next.coverage = {
      ...(prefill?.coverage || {}),
      ...(base.coverage || {}),
      windscreen: (base.coverage?.windscreen !== undefined && base.coverage?.windscreen !== "") ? base.coverage.windscreen : (prefill?.coverage?.windscreen || ""),
      specialPerils: (base.coverage?.specialPerils !== undefined && base.coverage?.specialPerils !== false) ? base.coverage.specialPerils : Boolean(prefill?.coverage?.specialPerils),
      llop: (base.coverage?.llop !== undefined && base.coverage?.llop !== false) ? base.coverage.llop : Boolean(prefill?.coverage?.llop),
    };
    next.policy = {
      ...(base.policy || {}),
      insured_name: prefill.clientName || base.policy?.insured_name || "",
      insured_ic: prefill.clientIdNo || base.policy?.insured_ic || "",
      insured_phone: prefill.clientPhone || base.policy?.insured_phone || "",
      insured_email: prefill.clientEmail || base.policy?.insured_email || "",
      address: prefill.address || base.policy?.address || "",
      riskAddress: prefill.riskAddress || prefill.address || base.policy?.riskAddress || "",
      city: prefill.city || base.policy?.city || "",
      state: prefill.state || base.policy?.state || "",
      postalCode: prefill.postalCode || base.policy?.postalCode || "",
      country: prefill.country || base.policy?.country || "",
      effectiveDate: base.policy?.effectiveDate || prefill.effectiveDate || "",
      expiryDate: base.policy?.expiryDate || prefill.expiryDate || "",
      ncd: base.policy?.ncd || prefill.ncd || "",
    };
    const rawBaseIncidents = base.incidents;
    const baseIncidentsList = Array.isArray(rawBaseIncidents?.incidents)
      ? rawBaseIncidents.incidents
      : (Array.isArray(rawBaseIncidents) ? rawBaseIncidents : []);
    next.incidents = {
      ...(rawBaseIncidents && typeof rawBaseIncidents === "object" ? rawBaseIncidents : {}),
      noIncidents: rawBaseIncidents?.noIncidents !== undefined
        ? Boolean(rawBaseIncidents.noIncidents)
        : baseIncidentsList.length === 0,
      incidents: baseIncidentsList,
    };
    return next;
  }, [policyDraft?.quoteData, policyType, regionPreset.country, wizardClient]);

  useEffect(() => {
    if (didLegacyDraftImport.current) return;
    if (quoteDrafts.length > 0) return;
    try {
      const key = "pelsure_quote_drafts";
      const legacy = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(legacy) && legacy.length > 0) {
        legacy.forEach((draft) => saveQuoteDraft?.(draft));
        localStorage.removeItem(key);
      }
      didLegacyDraftImport.current = true;
    } catch (e) {
      console.warn("Quote draft migration failed:", e);
    }
  }, [saveQuoteDraft]);

// ── Auto-restore last saved draft from SQLite for this client on mount ───
useEffect(() => {
  let mounted = true;

  (async () => {
    if (!policyDraft?.clientId || policyDraft?.forceNewDraftId) return;

    const normalizedPolicyType = String(policyType || "").toLowerCase();
    const hasLiveData = policyDraft.quoteData &&
      Object.values(policyDraft.quoteData).some(
        (v) => v && typeof v === "object" && Object.keys(v).length > 0
      );
    if (hasLiveData) return;

    try {
      const rows = await dbGetQuoteDrafts();
      if (!mounted) return;

      const byClient = (rows || []).filter((d) => {
        if (!d) return false;
        if (String(d.clientId) !== String(policyDraft.clientId)) return false;
        const status = String(d.status || "draft").toLowerCase();
        return status !== "submitted";
      });
      if (byClient.length === 0) return;

      const byType = byClient.filter((d) => {
        const dt = String(d.policyType || "").toLowerCase();
        if (normalizedPolicyType === "motorcycle") {
          return dt === "motorcycle" || dt.includes("bike");
        }
        if (normalizedPolicyType === "motor vehicle" || normalizedPolicyType === "auto") {
          return dt === "motor vehicle" || dt === "auto" || dt === "personal auto" || dt === "car";
        }
        return dt === normalizedPolicyType;
      });
      if (byType.length === 0) return;
      const saved = byType.sort((a, b) => new Date(b.savedAt || b.updatedAt || b.createdAt || 0) - new Date(a.savedAt || a.updatedAt || a.createdAt || 0))[0];
      if (!saved?.quoteData && !saved?.data) return;

      const rawSavedData = saved.quoteData || (typeof saved.data === "string" ? (() => { try { return JSON.parse(saved.data)?.quoteData || JSON.parse(saved.data); } catch { return {}; } })() : (saved.data?.quoteData || saved.data)) || {};
      const restoredQuoteData = rawSavedData.quoteData || rawSavedData;
      const restoredVehicles = (Array.isArray(restoredQuoteData.drivers?.vehicles) && restoredQuoteData.drivers.vehicles.length > 0)
        ? restoredQuoteData.drivers.vehicles
        : (Array.isArray(restoredQuoteData.vehicles) && restoredQuoteData.vehicles.length > 0)
        ? restoredQuoteData.vehicles
        : (Array.isArray(saved.vehicles) && saved.vehicles.length > 0)
        ? saved.vehicles
        : [];
      const restoredDrivers = normalizeDriversSection(
        restoredQuoteData?.drivers || saved.drivers,
        restoredVehicles
      );
      const rawRestoredIncidents = restoredQuoteData.incidents || saved.incidents;
      const restoredIncidentsList = Array.isArray(rawRestoredIncidents?.incidents)
        ? rawRestoredIncidents.incidents
        : (Array.isArray(rawRestoredIncidents) ? rawRestoredIncidents : []);
      const restoredIncidents = {
        ...(rawRestoredIncidents && typeof rawRestoredIncidents === "object" ? rawRestoredIncidents : {}),
        noIncidents: rawRestoredIncidents?.noIncidents !== undefined
          ? Boolean(rawRestoredIncidents.noIncidents)
          : restoredIncidentsList.length === 0,
        incidents: restoredIncidentsList,
      };
      const normalizedQuoteData = {
        ...restoredQuoteData,
        drivers: restoredDrivers,
        vehicles: restoredDrivers.vehicles,
        incidents: restoredIncidents,
      };
      const sanitizedQuoteData = sanitizeQuoteDataForPolicyType(normalizedQuoteData, policyType);

      const targetClient = client || (policyDraft?.clientId ? clients.find((c) => String(c.id) === String(policyDraft.clientId)) : null);
      if (targetClient) {
        const livePrefill = prefillFromClient(targetClient, regionPreset.country);
        const liveFirst = (livePrefill?.drivers || [])[0] || {};
        const curDrivers = Array.isArray(sanitizedQuoteData.drivers?.drivers) ? sanitizedQuoteData.drivers.drivers : [];
        const curFirst = curDrivers[0] || {};
        const mergedFirst = {
          ...curFirst,
          firstName: curFirst.firstName || liveFirst.firstName || "",
          lastName: curFirst.lastName || liveFirst.lastName || "",
          dob: curFirst.dob || liveFirst.dob || "",
          gender: curFirst.gender || liveFirst.gender || "Male",
          icNumber: curFirst.icNumber || curFirst.driverIcNo || liveFirst.icNumber || livePrefill.clientIdNo || "",
          driverIcNo: curFirst.driverIcNo || curFirst.icNumber || liveFirst.driverIcNo || livePrefill.clientIdNo || "",
          licenseNumber: (curFirst.licenseNumber && curFirst.licenseNumber.trim()) || (curFirst.licenseNum && curFirst.licenseNum.trim()) || liveFirst.licenseNumber || liveFirst.licenseNum || "",
          licenseNum: (curFirst.licenseNum && curFirst.licenseNum.trim()) || (curFirst.licenseNumber && curFirst.licenseNumber.trim()) || liveFirst.licenseNum || liveFirst.licenseNumber || "",
        };
        sanitizedQuoteData.drivers = {
          ...sanitizedQuoteData.drivers,
          drivers: curDrivers.length > 0 ? [mergedFirst, ...curDrivers.slice(1)] : [mergedFirst],
        };
        sanitizedQuoteData.policy = {
          ...(sanitizedQuoteData.policy || {}),
          insured_name: livePrefill.clientName || sanitizedQuoteData.policy?.insured_name || "",
          insured_ic: livePrefill.clientIdNo || sanitizedQuoteData.policy?.insured_ic || "",
          insured_phone: livePrefill.clientPhone || sanitizedQuoteData.policy?.insured_phone || "",
          insured_email: livePrefill.clientEmail || sanitizedQuoteData.policy?.insured_email || "",
        };
      }

      driversSnapshotRef.current = sanitizedQuoteData?.drivers || null;

      const retainEditFlow =
        policyDraft?.needsTxTypePrompt === true &&
        Boolean(policyDraft?.editingPolicy?.id);
      autosaveDraftIdRef.current = saved.id || autosaveDraftIdRef.current;
      setPolicyDraft?.({
        ...policyDraft,
        quoteData: sanitizedQuoteData,
        _restoredAt: saved.savedAt,
        restoredDraftId: saved.id,
        currentStep: saved.currentStep ?? 0,
        needsTxTypePrompt: retainEditFlow,
        editingPolicy: retainEditFlow ? policyDraft?.editingPolicy : null,
      });
      setQuoteData(sanitizedQuoteData);
      setCurrentStep(Number.isFinite(Number(saved.currentStep)) ? Number(saved.currentStep) : 0);
    } catch (error) {
      console.warn("Draft restore from SQLite failed:", error);
    }
  })();

  return () => {
    mounted = false;
  };
}, [policyDraft?.clientId, policyType]);

// ── Load existing policy data when editing ────────────────────────────────
useEffect(() => {
  if (!policyDraft?.editingPolicy?.id) return;
  
  // Filter out undefined/null policies before searching
  const validPolicies = (policies || []).filter((p) => p && typeof p === "object" && p.id);
  const existingPolicy = validPolicies.find((p) => p.id === policyDraft.editingPolicy.id) || policyDraft.editingPolicy;
  
  const loadedQuoteData = {
    ...(existingPolicy.quoteData || {}),
    setup:      existingPolicy.quoteData?.setup      || existingPolicy.setup || {},
    policy:     existingPolicy.quoteData?.policy     || existingPolicy.policyData || {},
    drivers:    normalizeDriversSection(existingPolicy.quoteData?.drivers || existingPolicy.drivers || []),
    incidents:  existingPolicy.quoteData?.incidents  || existingPolicy.incidents || [],
    coverage:   existingPolicy.quoteData?.coverage   || existingPolicy.coverage || {},
    business:   existingPolicy.quoteData?.business   || existingPolicy.business || {},
    assets:     existingPolicy.quoteData?.assets     || existingPolicy.assets || {},
    liability:  existingPolicy.quoteData?.liability  || existingPolicy.liability || {},
  };

  const draftQuoteData = policyDraft?.quoteData;
  const hasDraftData =
    draftQuoteData &&
    Object.values(draftQuoteData).some(
      (v) => v && typeof v === "object" && Object.keys(v).length > 0
    );

  const resolvedQuoteData = hasDraftData ? {
    ...loadedQuoteData,
    ...draftQuoteData,
    setup: pickNonEmpty(draftQuoteData?.setup, loadedQuoteData.setup),
    policy: pickNonEmpty(draftQuoteData?.policy, loadedQuoteData.policy),
    drivers: pickNonEmpty(normalizeDriversSection(draftQuoteData?.drivers), loadedQuoteData.drivers),
    incidents: pickNonEmpty(draftQuoteData?.incidents, loadedQuoteData.incidents),
    coverage: pickNonEmpty(draftQuoteData?.coverage, loadedQuoteData.coverage),
    business: pickNonEmpty(draftQuoteData?.business, loadedQuoteData.business),
    assets: pickNonEmpty(draftQuoteData?.assets, loadedQuoteData.assets),
    liability: pickNonEmpty(draftQuoteData?.liability, loadedQuoteData.liability),
  } : loadedQuoteData;
  
  setQuoteData(resolvedQuoteData);
  driversSnapshotRef.current = resolvedQuoteData?.drivers || null;
  
  // Update completion status based on loaded data
  setCompletion({
    setup:     HAS_DATA(resolvedQuoteData.setup)     ? "complete" : "empty",
    policy:    HAS_DATA(resolvedQuoteData.policy)    ? "complete" : "empty",
    drivers:   HAS_DATA(resolvedQuoteData.drivers)   ? "complete" : "empty",
    incidents: HAS_DATA(resolvedQuoteData.incidents) ? "complete" : "empty",
    coverage:  HAS_DATA(resolvedQuoteData.coverage)  ? "complete" : "empty",
    review:    "empty",
  });
}, [policyDraft?.editingPolicy?.id, policyDraft?.quoteData, policies]);

  // ── Pre-fill with initialPolicyData if provided ──────────────────────────
  useEffect(() => {
    if (initialPolicyData && policyDraft?.quoteData) {
      setPolicyDraft?.({
        ...policyDraft,
        ...initialPolicyData,
      });
      setCurrentStep(0);
    }
  }, [initialPolicyData]);

  const [quoteData, setQuoteData] = useState(() =>
    initialQuoteData
  );
  const [completion, setCompletion] = useState(() => {
    const qd = policyDraft?.quoteData;
    if (!qd) return { setup:"empty", policy:"empty", drivers:"empty", incidents:"empty", coverage:"empty", review:"empty" };
    return {
      setup:     HAS_DATA(qd.setup)     ? "complete" : "empty",
      policy:    HAS_DATA(qd.policy)    ? "complete" : "empty",
      drivers:   HAS_DATA(qd.drivers)   ? "complete" : "empty",
      incidents: HAS_DATA(qd.incidents) ? "complete" : "empty",
      coverage:  HAS_DATA(qd.coverage)  ? "complete" : "empty",
      review:    "empty",
    };
  });

  useEffect(() => {
    if (policyDraft?.editingPolicy?.id) return;

    const selectedClientId = policyDraft?.clientId || activeClientId;
    if (!selectedClientId) return;
    if (clients.length === 0) return;

    const selectedClient = clients.find((c) => String(c.id) === String(selectedClientId)) ?? null;
    if (!selectedClient) return;

    const clientVer = selectedClient.updatedAt || selectedClient.updated_at || "";
    const signature = `${selectedClient.id || ""}:${clientVer}:${policyType}`;
    if (prefillSignatureRef.current === signature) return;

    const prefill = prefillFromClient(selectedClient, policyType, regionPreset.country);

    setQuoteData((prev) => {
      const next = { ...prev };

      if (isDwellingType(policyType)) {
        next.policy = {
          ...(prev.policy || {}),
          insured_name: prefill.clientName,
          insured_ic: prefill.clientIdNo,
          insured_phone: prefill.clientPhone,
          insured_email: prefill.clientEmail,
          riskAddress: prefill.riskAddress,
          riskCity: prefill.riskCity,
          riskState: prefill.riskState,
          riskPostal: prefill.riskPostal,
          postalCode: prefill.riskPostal,
          country: prefill.riskCountry,
          sameAsClient: Boolean(prefill.riskAddress || prefill.riskCity || prefill.riskState || prefill.riskPostal),
        };
      } else {
        const isMoto = policyType === "Motorcycle" || String(policyType || "").toLowerCase().includes("bike") || String(policyType || "").toLowerCase().includes("motorcycle");
        const existingDrivers = Array.isArray(prev.drivers?.drivers) ? prev.drivers.drivers : [];
        const existingFirst = existingDrivers[0] || {};
        const prefillFirst = prefill.drivers?.[0] || {};
        const prefilledFirst = {
          ...blankDriver(),
          ...prefillFirst,
          ...existingFirst,
          id: existingFirst.id || prefillFirst.id || uid(),
          firstName: (existingFirst.firstName && existingFirst.firstName.trim()) || prefillFirst.firstName || "",
          lastName: (existingFirst.lastName && existingFirst.lastName.trim()) || (prefillFirst.lastName !== undefined && prefillFirst.lastName !== "" ? prefillFirst.lastName : ""),
          dob: existingFirst.dob || prefillFirst.dob || "",
          gender: existingFirst.gender || prefillFirst.gender || "Male",
          icNumber: existingFirst.icNumber || existingFirst.driverIcNo || prefill.clientIdNo || prefillFirst.icNumber || "",
          driverIcNo: existingFirst.driverIcNo || existingFirst.icNumber || prefill.clientIdNo || prefillFirst.driverIcNo || "",
          yearsLicensed: existingFirst.yearsLicensed || prefillFirst.yearsLicensed || "",
          relationship: existingFirst.relationship || prefillFirst.relationship || "Named Insured",
          licenseNumber: (existingFirst.licenseNumber && existingFirst.licenseNumber.trim()) || (existingFirst.licenseNum && existingFirst.licenseNum.trim()) || prefillFirst.licenseNumber || prefillFirst.licenseNum || prefill.licenseNumber || "",
          licenseNum: (existingFirst.licenseNum && existingFirst.licenseNum.trim()) || (existingFirst.licenseNumber && existingFirst.licenseNumber.trim()) || prefillFirst.licenseNum || prefillFirst.licenseNumber || prefill.licenseNum || "",
        };

        const currentVehicles = Array.isArray(prev.drivers?.vehicles) ? prev.drivers.vehicles : [];
        const hasExistingVehicles = currentVehicles.some((v) => Boolean(v.vehicleRegNo || v.make || v.model));
        const resolvedVehicles = hasExistingVehicles
          ? currentVehicles
          : (prefill.vehicles?.length > 0 ? prefill.vehicles : (currentVehicles.length > 0 ? currentVehicles : [blankVehicle(isMoto)]));

        next.drivers = {
          ...(prev.drivers || {}),
          vehicles: resolvedVehicles,
          drivers: existingDrivers.length > 0 ? [prefilledFirst, ...existingDrivers.slice(1)] : [prefilledFirst],
        };
        next.coverage = {
          ...(prev.coverage || {}),
          windscreen: (prev.coverage?.windscreen !== undefined && prev.coverage?.windscreen !== "") ? prev.coverage.windscreen : (prefill.coverage?.windscreen || ""),
          specialPerils: (prev.coverage?.specialPerils !== undefined && prev.coverage?.specialPerils !== false) ? prev.coverage.specialPerils : Boolean(prefill.coverage?.specialPerils),
          llop: (prev.coverage?.llop !== undefined && prev.coverage?.llop !== false) ? prev.coverage.llop : Boolean(prefill.coverage?.llop),
        };
        next.policy = {
          ...(prev.policy || {}),
          insured_name: prefill.clientName,
          insured_ic: prefill.clientIdNo,
          insured_phone: prefill.clientPhone,
          insured_email: prefill.clientEmail,
          effectiveDate: prev.policy?.effectiveDate || prefill.effectiveDate || "",
          expiryDate: prev.policy?.expiryDate || prefill.expiryDate || "",
          ncd: prev.policy?.ncd || prefill.ncd || "",
        };
      }

      return next;
    });

    setPolicyDraft?.({
      ...policyDraft,
      clientId: prefill.clientId,
      clientName: prefill.clientName,
      clientPhone: prefill.clientPhone,
      clientEmail: prefill.clientEmail,
      clientIdType: prefill.clientIdType,
      clientIdNo: prefill.clientIdNo,
      clientAddress: buildClientAddressSource(selectedClient, regionPreset.country),
    });

    prefillSignatureRef.current = signature;
    setPrefillBannerClient(prefill.clientName || getDisplayName(selectedClient));
    setPrefillDismissed(false);
  }, [activeClientId, clients, policyDraft?.clientId, policyDraft?.editingPolicy?.id, policyType, regionPreset.country, setPolicyDraft]);

  const handleBack = () => { if (typeof onBack === "function") onBack(); else setActivePage("Clients"); };

  useEffect(() => {
    if (!policyDraft?.clientId || !isDirtyRef.current) return;

    const hasProgress =
      currentStep > 0 ||
      Object.values(quoteData || {}).some((v) => v && typeof v === "object" && Object.keys(v).length > 0);

    if (!hasProgress) return;

    const draftKey = `${policyDraft.clientId}:${policyType}:auto`;
    if (!autosaveDraftIdRef.current) {
      if (policyDraft?.forceNewDraftId && !policyDraft?.editingPolicy?.id && !policyDraft?.restoredDraftId) {
        autosaveDraftIdRef.current = crypto.randomUUID();
      } else {
        autosaveDraftIdRef.current = policyDraft.restoredDraftId || policyDraft.editingPolicy?.id || crypto.randomUUID();
      }
    }

    const quoteDataForSave = sanitizeQuoteDataForPolicyType(
      driversSnapshotRef.current
        ? { ...quoteData, drivers: normalizeDriversSection(driversSnapshotRef.current) }
        : quoteData,
      policyType
    );

    const incomingSnap = stableStringify(quoteDataForSave);
    if (lastSavedSnapRef.current === incomingSnap) return;
    lastSavedSnapRef.current = incomingSnap;

    const timeoutId = setTimeout(() => {
      const normalizedDriversForSave = normalizeDriversSection(
        driversSnapshotRef.current || quoteDataForSave?.drivers || quoteData?.drivers
      );
      const draft = {
        id: autosaveDraftIdRef.current || draftKey,
        clientId: policyDraft.clientId,
        clientName: policyDraft.clientName || "",
        policyType,
        quoteData: {
          ...quoteDataForSave,
          drivers: normalizedDriversForSave,
          vehicles: normalizedDriversForSave.vehicles,
          incidents: quoteDataForSave.incidents,
        },
        drivers: normalizedDriversForSave.drivers,
        vehicles: normalizedDriversForSave.vehicles,
        incidents: quoteDataForSave.incidents,
        currentStep,
        savedAt: new Date().toISOString(),
      };

      saveQuoteDraft?.(draft)
        ?.then?.((saved) => {
            if (saved?.id && saved.id !== policyDraft?.restoredDraftId) {
              const retainEditFlow =
                policyDraft?.needsTxTypePrompt === true &&
                Boolean(policyDraft?.editingPolicy?.id);
              autosaveDraftIdRef.current = saved.id;
              
              setPolicyDraft?.({
                ...policyDraft,
                currentStep,
                restoredDraftId: saved.id,
                savedAt: saved.savedAt,
                needsTxTypePrompt: retainEditFlow,
                editingPolicy: retainEditFlow ? policyDraft?.editingPolicy : null,
              });
            }
        })
        ?.catch?.((error) => console.warn("Auto-save draft failed:", error));
    }, 1000);

    return () => clearTimeout(timeoutId);
  }, [quoteData, currentStep, policyDraft?.clientId, policyDraft?.clientName, policyDraft?.restoredDraftId, policyType, saveQuoteDraft, setPolicyDraft]);

  const updateSection = (key, data) => {
    isDirtyRef.current = true;
    setQuoteData((prev) => {
      const next = { ...prev, [key]: { ...prev[key], ...data } };
      return next;
    });

    if (key === "setup" && data?.policyType && data.policyType !== policyDraft?.policyType) {
      setPolicyDraft?.((prev) => ({
        ...prev,
        policyType: data.policyType,
      }));
    }

    if (key === "drivers") {
      driversSnapshotRef.current = normalizeDriversSection(data);
    }

    if (HAS_DATA(data)) {
      setCompletion((prev) => ({ ...prev, [key]: "partial" }));
    }
  };

  const handleSaveDraft = async () => {
    const clientId = useAppStore.getState().activeClientId || policyDraft?.clientId;
    if (!clientId) { showToast("No client selected", "error"); return; }
    const existingDraftId = autosaveDraftIdRef.current || policyDraft?.restoredDraftId || null;
    const currentPolicyType = String(quoteData?.setup?.policyType || policyType || policyDraft?.policyType || "auto");
    const normalizedDriversSection = normalizeDriversSection(driversSnapshotRef.current || quoteData?.drivers);
    const sanitized = sanitizeQuoteDataForPolicyType(quoteData, currentPolicyType);
    const formData = {
      ...sanitized,
      drivers: normalizedDriversSection,
      vehicles: normalizedDriversSection.vehicles,
      incidents: sanitized.incidents,
    };
    const setExistingDraftId = (id) => {
      autosaveDraftIdRef.current = id;
    };
    const nowIso = new Date().toISOString();
    const draft = {
      id: existingDraftId || crypto.randomUUID(),
      clientId,
      policyType: currentPolicyType,
      status: 'draft',
      drivers: normalizedDriversSection.drivers,
      vehicles: normalizedDriversSection.vehicles,
      incidents: sanitized.incidents,
      // `quoteData` is what UI consumers expect. Keep `data` for backward compatibility.
      quoteData: formData,
      data: formData,
      currentStep,
      savedAt: nowIso,
      updatedAt: nowIso,
      createdAt: existingDraftId ? undefined : nowIso,
    };

    try {
      if (typeof saveQuoteDraft === "function") {
        await saveQuoteDraft(draft);
      } else {
        useAppStore.getState().upsertQuoteDraft(draft);
      }
    } catch (e) {
      console.warn("Failed to persist draft to DB, falling back to store:", e);
      useAppStore.getState().upsertQuoteDraft(draft);
    }
    setExistingDraftId(draft.id);
    setPolicyDraft?.({
      ...(policyDraft || {}),
      clientId,
      clientName: policyDraft?.clientName || client?.displayName || client?.businessName || client?.fullName || "",
      policyType: currentPolicyType,
      sourcePage: "AutoQuote",
      quoteData: formData,
      currentStep,
      restoredDraftId: draft.id,
      restoredAt: nowIso,
      savedAt: nowIso,
      updatedAt: nowIso,
      editingPolicy: policyDraft?.editingPolicy || null,
      needsTxTypePrompt: Boolean(policyDraft?.needsTxTypePrompt),
    });
    setDraftSaved(true);
    showNotification?.("Draft saved", "success");
    setTimeout(() => setDraftSaved(false), 2500);
  };

  const activeCountryCode = regionPreset?.code || regionPreset?.countryCode || settings?.countryCode || "MY";
  const activePolicyType = quoteData?.setup?.policyType || policyDraft?.policyType || policyType;
  const isDwellingActive = isDwellingType(activePolicyType);
  const allValidationErrors = useMemo(() => {
    return getQuoteValidationErrors(quoteData, activePolicyType, activeCountryCode);
  }, [quoteData, activePolicyType, activeCountryCode]);

  const stepStatusMap = useMemo(() => {
    const isRestored = Boolean(policyDraft?.restoredDraftId || policyDraft?._restoredAt || policyDraft?.restoredAt);
    const map = {};
    STEPS.forEach((step, idx) => {
      const errorsForStep = (allValidationErrors || []).filter((err) => {
        if (step.key === "setup") return err.step === 0;
        if (step.key === "policy") return err.step === 1;
        if (step.key === "drivers") return err.step === 2;
        if (step.key === "incidents") return err.step === 3;
        if (step.key === "coverage") return err.step === 4;
        return false;
      });
      const hasErrors = errorsForStep.length > 0;
      const wasVisited = visitedSteps.has(idx) || isRestored || currentStep >= idx || completion[step.key] === "complete" || completion[step.key] === "partial" || completion[step.key] === "error";

      if (step.key === "review") {
        map[step.key] = {
          hasError: (allValidationErrors || []).length > 0,
          isDone: (allValidationErrors || []).length === 0,
        };
      } else {
        map[step.key] = {
          hasError: wasVisited && hasErrors,
          isDone: wasVisited && !hasErrors,
        };
      }
    });
    return map;
  }, [allValidationErrors, visitedSteps, policyDraft?.restoredDraftId, policyDraft?._restoredAt, policyDraft?.restoredAt, currentStep, completion]);

  const goNext = () => {
    const key = STEPS[currentStep].key;
    if (key === "policy") {
      const eff = quoteData?.policy?.effectiveDate ? String(quoteData.policy.effectiveDate).trim().split("T")[0] : "";
      const exp = quoteData?.policy?.expiryDate ? String(quoteData.policy.expiryDate).trim().split("T")[0] : "";
      const tNow = new Date();
      const tStr = `${tNow.getFullYear()}-${String(tNow.getMonth() + 1).padStart(2, "0")}-${String(tNow.getDate()).padStart(2, "0")}`;
      if (!eff) {
        showNotification?.("Effective Date is required", "error");
        return;
      }
      if (eff < tStr) {
        showNotification?.("Effective Date cannot be in the past. Quotes must begin today or in the future.", "error");
        return;
      }
      if (!exp) {
        showNotification?.("Expiry Date is required", "error");
        return;
      }
      if (exp <= eff) {
        showNotification?.("Expiry Date must be after the Effective Date.", "error");
        return;
      }
    }

    const currentStepErrors = (allValidationErrors || []).filter((err) => {
      if (key === "setup") return err.step === 0;
      if (key === "policy") return err.step === 1;
      if (key === "drivers") return err.step === 2;
      if (key === "incidents") return err.step === 3;
      if (key === "coverage") return err.step === 4;
      return false;
    });

    if (currentStepErrors.length > 0) {
      setCompletion((prev) => ({ ...prev, [key]: "error" }));
      showNotification?.(currentStepErrors[0].message, "error");
      return;
    } else {
      setCompletion((prev) => ({ ...prev, [key]: "complete" }));
    }

    if (currentStep < STEPS.length - 1) {
      setCurrentStep((p) => p + 1);
    } else {
      if (allValidationErrors.length > 0) {
        showNotification?.(`Please resolve all ${allValidationErrors.length} mandatory issue(s) before proceeding.`, "error");
        return;
      }
      try {
        const retainEditFlow =
          policyDraft?.needsTxTypePrompt === true &&
          Boolean(policyDraft?.editingPolicy?.id);
        const resolvedDraftId =
          autosaveDraftIdRef.current ||
          policyDraft?.restoredDraftId ||
          policyDraft?.editingPolicy?.id ||
          null;
        const submittedDraft = buildQuoteDraftPayload({
          id: resolvedDraftId,
          clientId: policyDraft?.clientId || client?.id || "",
          policyType: policyType || policyDraft?.policyType || "auto",
          status: "submitted",
          source: sanitizeQuoteDataForPolicyType(quoteData, policyType || policyDraft?.policyType || "auto"),
          currentStep,
          savedAt: new Date().toISOString(),
        });
        void saveQuoteDraft?.(submittedDraft)?.catch?.((error) => console.warn("Quote submit draft save failed:", error));
        const updatedDraft = {
          ...policyDraft,
          clientId: policyDraft?.clientId || client?.id || "",
          clientName: policyDraft?.clientName || client?.displayName || client?.businessName || "",
          policyType: policyType || policyDraft?.policyType || "auto",
          sourcePage: "AutoQuote",
          quoteData: sanitizeQuoteDataForPolicyType(quoteData, policyType || policyDraft?.policyType || "auto"),
          currentStep,
          needsTxTypePrompt: retainEditFlow,
          editingPolicy: retainEditFlow ? policyDraft?.editingPolicy : null,
          restoredDraftId: resolvedDraftId || submittedDraft?.id || null,
        };
        setPolicyDraft?.(updatedDraft);
      } catch (e) {}
      setActivePage("QuoteResults");
    }
  };

  const handleJumpTo = (stepIdx, fieldName) => {
    if (typeof stepIdx === "number" && stepIdx >= 0) {
      setCurrentStep(stepIdx);
    }
    if (fieldName) {
      setTimeout(() => {
        const cleanField = String(fieldName).toLowerCase().replace(/[^a-z0-9_-]/g, "_");
        const target =
          document.querySelector(`[data-field="${fieldName}"]`) ||
          document.querySelector(`[data-field="${cleanField}"]`) ||
          document.querySelector(`[name="${fieldName}"]`) ||
          document.querySelector(`[name="${cleanField}"]`) ||
          document.getElementById(fieldName) ||
          document.getElementById(cleanField);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          const input = (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "BUTTON" || target.tagName === "TEXTAREA")
            ? target
            : target.querySelector("input, select, textarea, button") || target;
          input.focus?.();
          input.classList.add("ring-2", "ring-primary", "ring-offset-2");
          setTimeout(() => input.classList.remove("ring-2", "ring-primary", "ring-offset-2"), 2500);
        }
      }, 150);
    }
  };

  const goPrev     = () => {
    if (currentStep > 0) {
      setCurrentStep((p) => p - 1);
    } else {
      handleBack();
    }
  };
  const sectionKey = STEPS[currentStep].key;

  return (
    <div className="flex h-full overflow-hidden bg-background">
      <ClientSidebar
        client={wizardClient}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((p) => !p)}
        onBack={handleBack}
        settings={settings}
        backLabel={
          policyDraft?.sourcePage === "ClientView" ||
          policyDraft?.origin === "ClientView" ||
          policyDraft?.returnPage === "ClientView" ||
          Boolean(policyDraft?.clientId && wizardClient)
            ? "Back to Client"
            : (clientBreadcrumbSource === "Quotes" ? "Back to Quotes" : "All Clients")
        }
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <StepBar
          current={currentStep}
          completion={completion}
          onSelect={setCurrentStep}
          policyType={activePolicyType}
          stepStatusMap={stepStatusMap}
        />
        {policyDraft?._restoredAt && (
          <div className="shrink-0 flex items-center gap-2 px-6 py-2 text-xs border-b border-border"
            style={{ background: "color-mix(in srgb, hsl(var(--primary)) 6%, transparent)" }}>
            <CheckCircle size={13} weight="fill" style={{ color: "hsl(var(--primary))" }} />
            <span className="text-muted-foreground">
              Draft restored from {new Date(policyDraft._restoredAt).toLocaleString()} — your progress is safe.
            </span>
            <button type="button" onClick={() => setPolicyDraft?.({ ...policyDraft, _restoredAt: null })}
              className="ml-auto cursor-pointer border-none bg-transparent text-xs hover:underline"
              style={{ color: "hsl(var(--primary))" }}>Dismiss</button>
          </div>
        )}
        {prefillBannerClient && !prefillDismissed && (
          <div
            className="shrink-0 flex items-center gap-2 px-6 py-2 text-xs border-b border-border"
            style={{ background: "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)" }}
          >
            <CheckCircle size={13} weight="fill" style={{ color: "hsl(var(--primary))" }} />
            <span className="text-muted-foreground">
              Fields pre-filled from {prefillBannerClient}&apos;s profile. You can edit if needed.
            </span>
            <button
              type="button"
              onClick={() => setPrefillDismissed(true)}
              className="ml-auto flex h-6 w-6 items-center justify-center rounded-sm border-none bg-transparent text-muted-foreground hover:bg-muted"
            >
              <X size={12} />
            </button>
          </div>
        )}
        <div className="overflow-y-auto flex-1 px-4 py-4 pb-4">
          {policyTypeNeedsFallback ? (
            <PolicyTypePlaceholderSection policyType={policyType} client={wizardClient} />
          ) : (
            <>
              {sectionKey === "setup" && (
                <SetupSection
                  title={isDwellingActive ? "Property & Fire Quote Setup" : "Motor Quote Setup"}
                  subtitle={isDwellingActive ? "Reference number and property policy coverage type" : "Reference number and motor policy coverage type"}
                  data={
                    quoteData.setup?.carriers?.length > 0
                      ? quoteData.setup
                      : { ...(quoteData.setup || {}), carriers: getDefaultCarriers(activeCountryCode) }
                  }
                  onChange={(d) => updateSection("setup", d)}
                  countryCode={activeCountryCode}
                  regionPreset={regionPreset}
                  policyTypes={
                    isDwellingActive
                      ? getDwellingPolicyTypes(activeCountryCode)
                      : (getFieldOptions(MOTOR_FIELDS.find(f => f.name === 'policyType'), activeCountryCode) || ["Comprehensive","Third Party Fire & Theft","Third Party Only","Motorcycle","Others"])
                  }
                  client={wizardClient}
                />
              )}
                                
              {sectionKey === "policy" && (
                isDwellingActive ? (
                  <DwellingPolicySection
                    data={quoteData.policy}
                    onChange={(d) => updateSection("policy", d)}
                    countryCode={activeCountryCode}
                    currencySymbol={regionPreset?.currencySymbol || symbol}
                    settings={settings}
                    policyType={activePolicyType}
                  />
                ) : (
                  <PolicySection
                    data={quoteData.policy}
                    onChange={(d) => updateSection("policy", d)}
                    policyType={policyType}
                    settings={settings}
                    countryCode={activeCountryCode}
                    preset={regionPreset}
                  />
                )
              )}
              {sectionKey === "drivers" && (
                isDwellingActive ? (
                  <DwellingInfoSection
                    data={quoteData.policy}
                    onChange={(d) => updateSection("policy", d)}
                    countryCode={activeCountryCode}
                    policyType={activePolicyType}
                  />
                ) : (
                  <DriversSection
                    data={quoteData.drivers}
                    onChange={(d) => updateSection("drivers", d)}
                    countryCode={activeCountryCode}
                    symbol={regionPreset?.currencySymbol || symbol}
                    regionPreset={regionPreset}
                    settings={settings}
                    showNotification={showNotification}
                    policyType={policyType}
                  />
                )
              )}
              {sectionKey === "incidents" && (
                isDwellingActive ? (
                  <DwellingAddressSection
                    data={quoteData.policy}
                    onChange={(d) => updateSection("policy", d)}
                    clientAddress={clientAddress}
                    countryCode={activeCountryCode}
                  />
                ) : (
                  <IncidentsSection
                    data={quoteData.incidents}
                    onChange={(d) => updateSection("incidents", d)}
                  />
                )
              )}
              {sectionKey === "coverage" && (
                isDwellingActive ? (
                  <DwellingCoverageSection
                    data={quoteData.coverage}
                    onChange={(d) => updateSection("coverage", d)}
                    countryCode={activeCountryCode}
                    currencySymbol={regionPreset?.currencySymbol || symbol}
                    policyType={activePolicyType}
                  />
                ) : (
                  <CoverageSection
                    data={quoteData.coverage}
                    onChange={(d) => updateSection("coverage", d)}
                    countryCode={activeCountryCode}
                    symbol={regionPreset?.currencySymbol || symbol}
                    policyType={policyType}
                  />
                )
              )}
              {sectionKey === "review" && (
                <ReviewSection
                  quoteData={quoteData}
                  onJumpTo={handleJumpTo}
                  policyType={activePolicyType}
                  countryCode={activeCountryCode}
                  symbol={regionPreset?.currencySymbol || symbol}
                  insured={{
                    name: policyDraft?.clientName,
                    idType: policyDraft?.clientIdType,
                    idNo: policyDraft?.clientIdNo,
                    phone: policyDraft?.clientPhone,
                    email: policyDraft?.clientEmail,
                  }}
                />
              )}
              </>
            )}
        </div>
        <StepFooter onBack={goPrev} onNext={goNext} onSave={handleSaveDraft} isFirst={currentStep === 0} isLast={currentStep === STEPS.length - 1} currentStep={currentStep} draftSaved={draftSaved} validationErrors={currentStep === STEPS.length - 1 ? allValidationErrors : []} />
      </div>
    </div>
  );
}