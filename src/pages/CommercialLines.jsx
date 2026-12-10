// src/pages/CommercialLines.jsx — PelSure Commercial Lines
import { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft, ArrowRight, Buildings, CaretDown,
  CaretLeft, CaretRight, Check, CheckCircle, ChatCircle,
  EnvelopeSimple, Export, FilePdf, FloppyDisk,
  MagnifyingGlass, Plus, Shield, Star, User, Warning, WarningCircle, X,
  Factory, Car, Laptop, Package, MapPin, ShieldCheck, LockSimple, Users, Anchor, Heartbeat, Hospital,
  FirstAid, Stethoscope, Briefcase, UsersFour, TrendUp, Hammer, Certificate, Coins,
} from "@phosphor-icons/react";
import { fetchCorporateRegistry, fetchUsCensusGeocode } from "../lib/registryConnectors/index.js";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import ClientSidebarRail from "../components/clients/ClientSidebarRail.jsx";
import { useCurrency } from "../hooks/useCurrency";
import { useQuoteDraftRestore } from "../hooks/useQuoteDraftRestore";
import { useQuoteReferenceSeed } from "../hooks/useQuoteReferenceSeed";
import DateField, { addOneYear } from "../components/ui/DateField";
import { REGION_PRESETS } from "../config/regionPresets";
import { formatCurrency, formatCurrencyCompact, getCurrencyForRegion } from "../utils/format.js";
import { formatDateHuman, formatDisplayDate } from "../utils/formatDate.js";
import {
  getCarriersForCountry,
  getBusinessIdLabel,
  getBusinessIdPlaceholder,
  getBusinessIdHint,
  getBusinessIdMaxLength,
  getTaxRegLabel,
  getTaxRegPlaceholder,
  getTaxRegHint,
  getTaxRegMaxLength,
  getPostalCodeLabel,
  getPostalCodePlaceholder,
  getPostalCodeHint,
  getPostalCodeMaxLength,
  getAddressPlaceholder,
  getStateProvinceLabel,
  getCommercialPolicyTypes,
  getCommercialPolicyCategories,
  getCommercialCategoryForPolicyType,
  COMMERCIAL_CATEGORIES_CONFIG,
  getCommercialFamily,
  getCommercialSteps,
  isCommercialFieldMandatory,
  safeArray,
} from "../config/quoteFieldHelper.js";
import {
  validateCommercialBusinessStep,
  validateCommercialAssetsStep,
  validateCommercialLiabilityStep,
} from "../lib/validation/regionalRules.js";
import {
  COMMERCIAL_FIELDS,
  isFieldVisible,
  isFieldRequired,
  getFieldPlaceholder,
  getFieldOptions,
} from "../config/quoteFieldConfig";
import { validateCommercialQuote } from "../utils/dynamicQuoteValidator";
import CustomFieldsRenderer from "../components/shared/CustomFieldsRenderer";
import MultiLocationSchedule from "../components/commercial/MultiLocationSchedule.jsx";
import WorkforceScheduleManager from "../components/commercial/WorkforceScheduleManager.jsx";
import MarineCargoSchedule from "../components/commercial/MarineCargoSchedule.jsx";
import EngineeringProjectSchedule from "../components/commercial/EngineeringProjectSchedule.jsx";
import BondsScheduleManager from "../components/commercial/BondsScheduleManager.jsx";
import CorporateHealthcareSchedule from "../components/commercial/CorporateHealthcareSchedule.jsx";
import MedicalMalpracticeSchedule from "../components/commercial/MedicalMalpracticeSchedule.jsx";
import ProfessionalIndemnitySchedule from "../components/commercial/ProfessionalIndemnitySchedule.jsx";
import DirectorsOfficersSchedule from "../components/commercial/DirectorsOfficersSchedule.jsx";
import MoneyInsuranceSchedule from "../components/commercial/MoneyInsuranceSchedule.jsx";
import TradeCreditSchedule from "../components/commercial/TradeCreditSchedule.jsx";
import CoinsuranceSyndicateManager from "../components/commercial/CoinsuranceSyndicateManager.jsx";
import { calculateCommercialRating, REGION_MEDMAL_BENCHMARKS, REGION_PI_BENCHMARKS, REGION_DO_BENCHMARKS, REGION_MONEY_BENCHMARKS, REGION_CREDIT_BENCHMARKS } from "../lib/rating/commercialRatingEngine.js";

function getDisplayName(c) {
  if (!c) return "Unknown";
  return c.displayName || c.businessName || c.fullName ||
    `${c.firstName || ""} ${c.lastName || ""}`.trim() || "Unknown";
}
function getInitials(n = "") { return n.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase() || "??"; }
function uid() { return Math.random().toString(36).slice(2, 9); }

const STEPS = [
  { key: "setup",     label: "Setup"     },
  { key: "business",  label: "Business"  },
  { key: "assets",    label: "Assets"    },
  { key: "liability", label: "Liability" },
  { key: "coverage",  label: "Coverage"  },
  { key: "review",    label: "Review"    },
];

const DEFAULT_CARRIERS = [
  { id: "allianz",          name: "Allianz",            enabled: true,  isCustom: false },
  { id: "axa_affin",        name: "AXA Affin",         enabled: false, isCustom: false },
  { id: "berjaya_sompo",    name: "Berjaya Sompo",     enabled: false, isCustom: false },
  { id: "etiqa",            name: "Etiqa",             enabled: false, isCustom: false },
  { id: "msig",             name: "MSIG",              enabled: false, isCustom: false },
  { id: "zurich",           name: "Zurich",            enabled: false, isCustom: false },
  { id: "amgeneral",        name: "AmGeneral",         enabled: false, isCustom: false },
  { id: "tokio_marine",     name: "Tokio Marine",      enabled: false, isCustom: false },
  { id: "rhb_insurance",    name: "RHB Insurance",     enabled: false, isCustom: false },
  { id: "takaful_malaysia", name: "Takaful Malaysia",  enabled: false, isCustom: false },
  { id: "mpi_generali",     name: "MPI Generali",      enabled: false, isCustom: false },
  { id: "tune_protect",     name: "Tune Protect",      enabled: false, isCustom: false },
];

const POLICY_TYPES_COM = [
  "Commercial Combined Package",
  "Fire & Perils",
  "Dwelling / Fire",
  "Industrial All Risk",
  "Burglary",
  "Public Liability",
  "Product Liability",
  "Professional Indemnity",
  "Directors & Officers (D&O)",
  "Medical Malpractice",
  "Employer's Liability",
  "Workmen Compensation",
  "Money Insurance",
  "Goods in Transit",
  "Marine Cargo",
  "Contractor's All Risk",
  "Bond",
];
const GL_LIMITS   = ["250000","500000","1000000","2000000","5000000","10000000"];
const UMB_LIMITS  = ["1M","2M","5M","10M","25M"];
const WC_CLASSES  = ["Office","Retail","Manufacturing","Construction","Healthcare","Hospitality","Transport","Technology"];
const INDUSTRIES  = ["Retail","Wholesale & Distribution","Trading","General Commercial","Manufacturing","IT / Technology","Logistics & Warehousing","Logistics & Transport","F&B / Restaurant","Construction","Professional Services","Education","Healthcare","Property & Real Estate","Agriculture","Others"];
const CONST_TYPES = ["Frame","Masonry","Steel Frame","Concrete","Mixed"];
const ROOF_TYPES  = ["Asphalt Shingle","Metal","Flat/EPDM","Tile","Mixed"];

const COUNTRY_NAME_BY_CODE = {
  IN: "India",
  MY: "Malaysia",
  SG: "Singapore",
  GB: "United Kingdom",
  US: "United States",
  UAE: "United Arab Emirates",
};

const INPUT_CLS = "flex h-9 w-full rounded-sm border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/60 focus:ring-1 focus:ring-primary/20 hover:border-primary/40 text-left";
const CARD_CLS  = "rounded border border-border bg-card shadow-sm overflow-hidden";
const BTN_GHOST = "flex items-center justify-center rounded-sm border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer";
const HAS_DATA  = (o) => o && Object.values(o).some((v) => v !== "" && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0));
const isCommercialType = (value) => {
  const s = String(value || "").toLowerCase();
  return (
    s.includes("commercial") ||
    s.includes("business") ||
    s.includes("property") ||
    s.includes("fire") ||
    s.includes("all risk") ||
    s.includes("package") ||
    s.includes("liability") ||
    s.includes("fleet") ||
    s.includes("iar") ||
    s.includes("industrial") ||
    s.includes("workmen") ||
    s.includes("workers") ||
    s.includes("wica") ||
    s.includes("fwcs") ||
    s.includes("indemnity") ||
    s.includes("director") ||
    s.includes("cyber") ||
    s.includes("cargo") ||
    s.includes("marine") ||
    s.includes("transit") ||
    s.includes("burglary") ||
    s.includes("contractor") ||
    s.includes("erection") ||
    s.includes("machinery") ||
    s.includes("bharat sookshma") ||
    s.includes("bharat laghu") ||
    s.includes("standard fire") ||
    s.includes("sfsp") ||
    s.includes("bizsmart") ||
    s.includes("bizprotector") ||
    s.includes("smartbusiness") ||
    s.includes("bond") ||
    s.includes("engineering")
  );
};
const pickNonEmpty = (draftSection, loadedSection) => (HAS_DATA(draftSection) ? draftSection : loadedSection);

function parseDisplayAmount(value) {
  if (value === null || value === undefined || value === "") return null;

  const raw = String(value).replace(/,/g, "").trim();
  const match = raw.match(/^(\d+(?:\.\d+)?)([MK])?$/i);
  if (!match) {
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  }

  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;

  const suffix = (match[2] || "").toUpperCase();
  if (suffix === "M") return amount * 1_000_000;
  if (suffix === "K") return amount * 1_000;
  return amount;
}

function prefillFromClient(client, policyType, regionName = "") {
  if (!client) return {};

  const clientDataParsed = typeof client.data === "string"
    ? (() => { try { return JSON.parse(client.data); } catch { return {}; } })()
    : (client.data || {});

  const isEntitySuffix = (val) => !val || /^(?:sdn\s*bhd|bhd|pte\s*ltd|ltd|llc|inc|corp|corporation|llp|enterprise|individual|sole\s*proprietorship)$/i.test(String(val).trim());

  const resolvedIndustry =
    (!isEntitySuffix(client.industry) ? client.industry : null) ||
    (!isEntitySuffix(clientDataParsed.industry) ? clientDataParsed.industry : null) ||
    (!isEntitySuffix(client.natureOfBusiness) ? client.natureOfBusiness : null) ||
    (!isEntitySuffix(clientDataParsed.natureOfBusiness) ? clientDataParsed.natureOfBusiness : null) ||
    (!isEntitySuffix(client.businessDescription) ? client.businessDescription : null) ||
    (!isEntitySuffix(clientDataParsed.businessDescription) ? clientDataParsed.businessDescription : null) ||
    (!isEntitySuffix(client.businessType) ? client.businessType : null) ||
    "";

  const businessRegistration = String(
    client.registrationNumber ||
    client.businessRegNo ||
    client.taxId ||
    client.ssmNo ||
    client.uen ||
    client.ein ||
    clientDataParsed.registrationNumber ||
    clientDataParsed.businessRegNo ||
    clientDataParsed.taxId ||
    clientDataParsed.ssmNo ||
    clientDataParsed.uen ||
    ""
  ).trim();

  const idNumber = String(
    client.idNumber ||
    businessRegistration ||
    client.nric ||
    client.icNumber ||
    client.driverIcNo ||
    client.panNumber ||
    client.aadharNumber ||
    client.regulatorId ||
    client.personalInfo?.idNumber ||
    client.personalInfo?.nric ||
    clientDataParsed.idNumber ||
    clientDataParsed.regulatorId ||
    ""
  ).trim();

  const riskAddress = client.riskAddress || client.address || [client.addressLine1 || clientDataParsed.addressLine1, client.addressLine2 || clientDataParsed.addressLine2].filter(Boolean).join(", ") || "";

  const annualRevenue = String(
    client.annualTurnover ??
    client.turnover ??
    client.annualRevenue ??
    clientDataParsed.annualTurnover ??
    clientDataParsed.turnover ??
    clientDataParsed.annualRevenue ??
    clientDataParsed.income ??
    ""
  );

  const employeeCount = String(
    client.numEmployees ??
    client.employees ??
    client.employeeCount ??
    clientDataParsed.numEmployees ??
    clientDataParsed.employees ??
    clientDataParsed.employeeCount ??
    clientDataParsed.headcount ??
    ""
  );

  const businessDescription =
    client.businessDescription ||
    client.operations ||
    client.natureOfBusiness ||
    clientDataParsed.businessDescription ||
    clientDataParsed.operations ||
    clientDataParsed.natureOfBusiness ||
    resolvedIndustry ||
    "";

  return {
    clientId: client.id,
    clientName: client.businessName || client.companyName || client.registeredName || client.name || getDisplayName(client),
    clientPhone: client.phone || clientDataParsed.phone || "",
    clientEmail: client.email || clientDataParsed.email || "",
    clientIdType: client.idType || clientDataParsed.idType || (businessRegistration ? "Business Registration" : ""),
    clientIdNo: businessRegistration || idNumber,
    businessRegistration: businessRegistration || idNumber,
    businessName: client.businessName || client.companyName || client.registeredName || client.name || clientDataParsed.businessName || "",
    industry: resolvedIndustry,
    annualRevenue: annualRevenue !== "0" ? annualRevenue : "",
    employeeCount: employeeCount !== "0" ? employeeCount : "",
    businessDescription,
    priorInsurer: client.currentInsurer ?? clientDataParsed.currentInsurer ?? clientDataParsed.insurer ?? "",
    preferredInsurer: client.preferredInsurer ?? client.preferredCarrier ?? clientDataParsed.preferredInsurer ?? "",
    riskAddress,
    riskCity: client.riskCity ?? client.city ?? clientDataParsed.city ?? "",
    riskState: client.riskState ?? client.state ?? clientDataParsed.state ?? clientDataParsed.stateProvince ?? "",
    riskPostal: client.riskPostal ?? client.postalCode ?? clientDataParsed.postalCode ?? "",
    riskCountry: regionName || client.country || clientDataParsed.country || "",
    effectiveDate: client.effectiveDate || clientDataParsed.effectiveDate || clientDataParsed.vehicleData?.effectiveDate || new Date().toISOString().slice(0, 10),
    expiryDate: client.expiryDate || clientDataParsed.expiryDate || clientDataParsed.vehicleData?.expiryDate || (() => {
      const d = new Date();
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().slice(0, 10);
    })(),
    policyType,
  };
}

function Toggle({ checked, onChange }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e?.stopPropagation?.();
        onChange(!checked);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e?.stopPropagation?.();
          onChange(!checked);
        }
      }}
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
        transition:      "all 0.2s",
        backgroundColor: checked ? "hsl(var(--primary))" : "transparent",
        border:          checked
                           ? "2px solid hsl(var(--primary))"
                           : "2px solid hsl(var(--muted-foreground))",
      }}
    >
      <div style={{
        position:        "absolute",
        width:           "12px",
        height:          "12px",
        borderRadius:    "50%",
        transition:      "transform 0.2s, background-color 0.2s",
        backgroundColor: checked ? "#ffffff" : "hsl(var(--muted-foreground))",
        transform:       checked ? "translateX(16px)" : "translateX(2px)",
      }} />
    </div>
  );
}

function FieldWrap({ label, name, required, error, hint, action = null, children, className = "" }) {
  const hasAsteriskInLabel = typeof label === "string" && label.trim().endsWith("*");
  const cleanLabel = hasAsteriskInLabel ? label.trim().replace(/\s*\*$/, "") : label;
  const isRequired = required || hasAsteriskInLabel;
  const fieldKey = name || (cleanLabel ? String(cleanLabel).toLowerCase().replace(/[^a-z0-9_-]/g, "_") : "");
  return (
    <div data-field={fieldKey} className={"flex flex-col gap-1 " + className}>
      {label && (
        <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
          <span>
            {cleanLabel}
            {isRequired && <span className="ml-0.5 text-destructive font-bold">*</span>}
          </span>
          {action && <span className="shrink-0">{action}</span>}
        </label>
      )}
      {children}
      {error && (
        <span className="text-[11px] text-destructive flex items-center gap-1 font-medium mt-0.5 animate-in fade-in duration-150">
          ✕ {error}
        </span>
      )}
      {!error && hint && (
        <span className="text-[11px] text-muted-foreground mt-0.5">{hint}</span>
      )}
    </div>
  );
}

function Field({ label, name, required, type = "text", value, onChange, onBlur, placeholder, className = "", prefix = "", error, hint, maxLength, inputMode, pattern, action = null, min, max }) {
  const errBorder = error ? " border-destructive/80 focus:border-destructive focus:ring-1 focus:ring-destructive/20" : "";

  if (type === "date") {
    return (
      <FieldWrap label={label} name={name} required={required} error={error} hint={hint} action={action} className={className}>
        <DateField value={value || ""} onChange={onChange} onBlur={onBlur} error={Boolean(error)} min={min} max={max} />
      </FieldWrap>
    );
  }

  return (
    <FieldWrap label={label} name={name} required={required} error={error} hint={hint} action={action} className={className}>
      {prefix ? (
        <div className={`flex items-center gap-0 rounded-sm border bg-input ${error ? "border-destructive/80" : "border-border"}`}>
          <span className="pl-3 text-sm text-muted-foreground font-medium">{prefix}</span>
          <input
            name={name}
            type={type}
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            placeholder={placeholder}
            maxLength={maxLength}
            inputMode={inputMode}
            pattern={pattern}
            className={INPUT_CLS + " border-0 rounded-l-none text-left" + errBorder}
            style={{ textAlign: 'left', direction: 'ltr' }}
          />
        </div>
      ) : (
        <input
          name={name}
          type={type}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          maxLength={maxLength}
          inputMode={inputMode}
          pattern={pattern}
          className={INPUT_CLS + errBorder}
        />
      )}
    </FieldWrap>
  );
}



function Dropdown({ label, name, required, value, onChange, onBlur, options = [], categories = null, placeholder = "Select", className = "", error, hint, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [maxListHeight, setMaxListHeight] = useState(208);
  const [pos,  setPos]  = useState({ top: 0, bottom: undefined, left: 0, width: 0 });
  const btnRef  = useRef(null);
  const listRef = useRef(null);

  const isCategorized = useMemo(() => {
    if (categories && Array.isArray(categories) && categories.length > 0) return true;
    if (Array.isArray(options) && options.length > 0 && Array.isArray(options[0]?.items)) return true;
    return false;
  }, [categories, options]);

  const rawCategories = useMemo(() => {
    if (categories && Array.isArray(categories)) return categories;
    if (Array.isArray(options) && options.length > 0 && Array.isArray(options[0]?.items)) return options;
    return null;
  }, [categories, options]);

  const updatePosition = () => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const spaceAbove = r.top;
    const preferredHeight = isCategorized ? 360 : 220;
    const openAbove = spaceBelow < preferredHeight && spaceAbove > spaceBelow;
    const computedMaxHeight = Math.max(140, Math.floor((openAbove ? spaceAbove : spaceBelow) - 16));
    setMaxListHeight(Math.min(computedMaxHeight, isCategorized ? 380 : 220));

    const minWidth = isCategorized ? 320 : 180;
    const width = Math.max(r.width, minWidth);
    let left = r.left;
    if (left + width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - width - 8);
    }
    left = Math.max(8, left);

    setPos({
      top: openAbove ? undefined : r.bottom + 4,
      bottom: openAbove ? window.innerHeight - r.top + 4 : undefined,
      left,
      width,
    });
  };

  useEffect(() => {
    if (!open) {
      setFilterQuery("");
      return;
    }
    updatePosition();
    const close = (e) => {
      const inBtn  = btnRef.current  && btnRef.current.contains(e.target);
      const inList = listRef.current && listRef.current.contains(e.target);
      if (!inBtn && !inList) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const handleScrollOrResize = () => updatePosition();
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, isCategorized]);

  const toggle = () => {
    if (disabled) return;
    if (!open) updatePosition();
    setOpen((p) => !p);
  };

  const select = (v) => {
    onChange(v);
    setOpen(false);
  };

  const getLabel = (v) => {
    if (rawCategories) {
      for (const group of rawCategories) {
        const match = group.items?.find((item) => (typeof item === "string" ? item : item.value) === v);
        if (match) return typeof match === "string" ? match : match.label;
      }
    }
    const m = (options || []).find((o) => (typeof o === "string" ? o : o.value) === v);
    return m ? (typeof m === "string" ? m : m.label) : null;
  };

  const filteredCategories = useMemo(() => {
    if (!rawCategories) return null;
    const q = filterQuery.trim().toLowerCase();
    if (!q) return rawCategories;

    return rawCategories
      .map((cat) => {
        const catMatches = String(cat.category || "").toLowerCase().includes(q);
        const filteredItems = (cat.items || []).filter((item) => {
          const v = typeof item === "string" ? item : item.value;
          const l = typeof item === "string" ? item : item.label;
          return catMatches || String(v || "").toLowerCase().includes(q) || String(l || "").toLowerCase().includes(q);
        });
        return {
          ...cat,
          items: filteredItems,
        };
      })
      .filter((cat) => cat.items.length > 0);
  }, [rawCategories, filterQuery]);

  const flatFilteredOptions = useMemo(() => {
    if (isCategorized) return null;
    if (!filterQuery.trim()) return options;
    const q = filterQuery.trim().toLowerCase();
    return (options || []).filter((o) => {
      const v = typeof o === "string" ? o : o.value;
      const l = typeof o === "string" ? o : o.label;
      return String(v || "").toLowerCase().includes(q) || String(l || "").toLowerCase().includes(q);
    });
  }, [isCategorized, options, filterQuery]);

  const errBorder = error ? " border-destructive/80 focus:border-destructive focus:ring-1 focus:ring-destructive/20" : "";

  return (
    <FieldWrap label={label} name={name} required={required} error={error} hint={hint} className={className}>
      <button ref={btnRef} type="button" onClick={toggle} disabled={disabled}
        className={INPUT_CLS + " flex items-center justify-between gap-2 " + (disabled ? "cursor-not-allowed opacity-80 bg-muted/30 " : "cursor-pointer ") + (open ? "border-primary/60 ring-1 ring-primary/20" : "") + errBorder}>
        <span className={"truncate " + (value ? "text-foreground font-medium" : "text-muted-foreground")}>
          {value ? (getLabel(value) ?? value) : placeholder}
        </span>
        {disabled ? (
          <LockSimple size={12} className="shrink-0 text-muted-foreground" />
        ) : (
          <CaretDown size={12} className="shrink-0 text-muted-foreground transition-transform duration-200"
            style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }} />
        )}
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
            backgroundColor: "hsl(var(--card))",
          }}
          className="rounded border border-border bg-card shadow-2xl flex flex-col overflow-hidden">
          {(isCategorized || (options && options.length > 8)) && (
            <div className="p-2 border-b border-border bg-card shrink-0">
              <div className="relative flex items-center">
                <MagnifyingGlass size={13} className="absolute left-2.5 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Search policy type..."
                  className="w-full bg-input/40 text-foreground placeholder:text-muted-foreground text-xs rounded pl-8 pr-7 py-1.5 border border-border/80 focus:border-primary/70 focus:outline-none transition-colors"
                  autoFocus
                />
                {filterQuery && (
                  <button
                    type="button"
                    onClick={() => setFilterQuery("")}
                    className="absolute right-2 text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent flex items-center justify-center p-0.5"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="overflow-y-auto p-1" style={{ maxHeight: maxListHeight }}>
            {isCategorized ? (
              filteredCategories && filteredCategories.length > 0 ? (
                filteredCategories.map((group, groupIdx) => (
                  <div key={group.id || group.category} className="mb-1.5 last:mb-0">
                    {groupIdx > 0 && <div className="my-1 border-t border-border/40" />}
                    <div className="px-2.5 pt-1.5 pb-0.5 text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-wider select-none">
                      {group.category}
                    </div>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const v = typeof item === "string" ? item : item.value;
                        const l = typeof item === "string" ? item : item.label;
                        const sel = v === value;
                        return (
                          <button
                            key={v}
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); select(v); }}
                            onClick={(e) => { e.stopPropagation(); select(v); }}
                            className={"w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-sm cursor-pointer border-none transition-colors text-left " + (sel ? "font-semibold text-primary bg-primary/10" : "text-foreground hover:bg-muted/70")}
                          >
                            <span className="truncate">{l}</span>
                            {sel && <Check size={13} className="shrink-0 text-primary ml-2" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                  No policy types matching &ldquo;{filterQuery}&rdquo;
                </div>
              )
            ) : (
              <div className="space-y-0.5">
                {(flatFilteredOptions || []).map((o) => {
                  const v = typeof o === "string" ? o : o.value;
                  const l = typeof o === "string" ? o : o.label;
                  const sel = v === value;
                  return (
                    <button
                      key={v}
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); select(v); }}
                      onClick={(e) => { e.stopPropagation(); select(v); }}
                      className={"w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-sm cursor-pointer border-none transition-colors text-left " + (sel ? "font-semibold text-primary bg-primary/10" : "text-foreground hover:bg-muted/70")}
                    >
                      <span className="truncate">{l}</span>
                      {sel && <Check size={13} className="shrink-0 text-primary ml-2" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </FieldWrap>
  );
}

function SectionCard({ icon, title, subtitle, action, children }) {
  return (
    <div className={CARD_CLS}>
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-sm shrink-0" style={{ background: "color-mix(in srgb, hsl(var(--primary)) 15%, transparent)" }}>
            <span style={{ color: "hsl(var(--primary))" }}>{icon}</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">{title}</p>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {action && <div>{action}</div>}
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
  const [name, setName] = useState("");
  const [site, setSite] = useState("");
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
            <input autoFocus className={INPUT_CLS} value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder="e.g. Chubb, Tokio Marine, NIC" />
            {error && <span className="text-[11px] text-destructive">{error}</span>}
          </FieldWrap>
          <FieldWrap label="Website / Portal URL">
            <input className={INPUT_CLS} value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://carrier-portal.com" />
            <p className="text-[11px] text-muted-foreground">Shown as a direct link on the results page</p>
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

function StepBar({ current, completion, onSelect, stepStatusMap = null, steps = STEPS }) {
  return (
    <div className="shrink-0 border-b border-border bg-card">
      <div className="flex items-stretch overflow-x-auto">
        {steps.map((step, i) => {
          const isActive = i === current;
          const status = stepStatusMap?.[step.key];
          const hasError = status ? Boolean(status.hasError) : completion[step.key] === "error";
          const isDone   = status
            ? Boolean(status.isDone) && !hasError
            : (completion[step.key] === "complete" || (completion[step.key] === "partial" && i < current)) && !hasError;
          const circleBg    = isActive ? "hsl(var(--primary))" : hasError ? "color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)" : isDone ? "color-mix(in srgb, #22c55e 18%, transparent)" : "hsl(var(--muted))";
          const circleColor = isActive ? "var(--primary-foreground)" : hasError ? "hsl(var(--destructive))" : isDone ? "#22c55e" : "var(--muted-foreground)";
          return (
            <button key={step.key} type="button" onClick={() => onSelect(i)}
              className="relative flex items-center gap-2 px-4 py-3 cursor-pointer border-none bg-transparent transition-colors hover:bg-muted/30 whitespace-nowrap shrink-0">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: circleBg, color: circleColor }}>
                {hasError && !isActive ? <Warning size={11} weight="fill" /> : isDone && !isActive ? <Check size={11} /> : i + 1}
              </div>
              <span className="text-xs font-medium" style={{ color: isActive ? "hsl(var(--primary))" : hasError ? "hsl(var(--destructive))" : isDone ? "#22c55e" : "var(--muted-foreground)" }}>{step.label}</span>
              {isActive && <span className="absolute bottom-0 left-0 right-0 h-0.5" style={{ background: "hsl(var(--primary))" }} />}
              {i < steps.length - 1 && <span className="ml-1 h-px w-4 shrink-0 rounded-full" style={{ background: hasError ? "hsl(var(--destructive))" : isDone ? "#22c55e" : "var(--border)" }} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepFooter({ onBack, onNext, onSave, isFirst, isLast, currentStep, draftSaved, disableNext, totalSteps = STEPS.length }) {
  return (
    <div className="shrink-0 border-t border-border bg-card px-6 py-3 flex items-center justify-between gap-3">
      <button type="button" onClick={onBack}
        className="flex items-center gap-2 h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer">
        <ArrowLeft size={13} /> Back
      </button>
      <span className="text-xs text-muted-foreground">{currentStep + 1} / {totalSteps}</span>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onSave}
          className="flex items-center gap-2 h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium transition-colors cursor-pointer"
          style={{ color: draftSaved ? "#22c55e" : "var(--foreground)", borderColor: draftSaved ? "#22c55e" : "var(--border)" }}>
          {draftSaved ? <><CheckCircle size={13} weight="fill" style={{ color: "#22c55e" }} /> Saved!</> : <><FloppyDisk size={13} /> Save Draft</>}
        </button>
        <button type="button" onClick={onNext} disabled={disableNext}
          className="flex items-center gap-2 h-8 px-5 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}
          title={disableNext ? "Fix validation errors before continuing" : ""}>
          {isLast ? <><CheckCircle size={13} /> Submit Quote</> : <>Continue <ArrowRight size={13} /></>}
        </button>
      </div>
    </div>
  );
}

export function SetupSection({ data, onChange, policyTypes, regionPreset, countryCode, client, title = "Quote Setup", subtitle, lockPolicyType = false }) {
  const { settings } = useSettings();
  const effectiveCountry = countryCode || regionPreset?.code || regionPreset?.countryCode || settings?.countryCode || "MY";
  const defaultCarriers = useMemo(() => getCarriersForCountry(effectiveCountry), [effectiveCountry]);

  const prefInsurer = useMemo(() => {
    return String(
      client?.preferredInsurer ||
      client?.preferredCarrier ||
      client?.insurer ||
      ""
    ).trim();
  }, [client]);

  const resolveCarriers = useMemo(() => {
    return (baseInput) => {
      const canonicalDefaults = Array.isArray(defaultCarriers) && defaultCarriers.length > 0
        ? defaultCarriers
        : getCarriersForCountry(effectiveCountry);

      const parsedInput = Array.isArray(baseInput)
        ? baseInput
        : (typeof baseInput === "string" ? (() => { try { return JSON.parse(baseInput); } catch { return []; } })() : null) || [];

      const inputMap = new Map();
      const customEntries = [];

      for (const item of parsedInput) {
        if (!item) continue;
        if (typeof item === "string") {
          inputMap.set(item.toLowerCase(), { id: item, enabled: true });
        } else if (typeof item === "object") {
          const key = String(item.id || item.carrierId || item.name || item.carrier || "").toLowerCase();
          if (key) inputMap.set(key, item);
          if (item.name) inputMap.set(String(item.name).toLowerCase(), item);
          if (item.isCustom) customEntries.push(item);
        }
      }

      const hasExplicitSelections = parsedInput.length > 0;

      const mergedDefaults = canonicalDefaults.map((def) => {
        const idKey = String(def.id || "").toLowerCase();
        const nameKey = String(def.name || "").toLowerCase();
        const match = inputMap.get(idKey) || inputMap.get(nameKey);

        if (match) {
          return {
            ...def,
            name: match.name || def.name,
            enabled: match.enabled !== undefined ? Boolean(match.enabled) : true,
            isPreferred: Boolean(match.isPreferred),
            isCustom: false,
          };
        }

        return {
          ...def,
          enabled: hasExplicitSelections ? false : Boolean(def.enabled),
          isPreferred: false,
          isCustom: false,
        };
      });

      const uniqueCustom = customEntries.filter(
        (c) => !canonicalDefaults.some((d) => d.id === c.id || (d.name && d.name.toLowerCase() === String(c.name || "").toLowerCase()))
      );

      let resultList = [...mergedDefaults, ...uniqueCustom];

      if (prefInsurer) {
        const lowerPref = prefInsurer.toLowerCase();
        const existingIdx = resultList.findIndex(
          (c) =>
            (c.name && c.name.toLowerCase() === lowerPref) ||
            (c.name && c.name.toLowerCase().includes(lowerPref)) ||
            (c.name && lowerPref.includes(c.name.toLowerCase()))
        );

        if (existingIdx !== -1) {
          resultList = resultList.map((c, i) =>
            i === existingIdx ? { ...c, enabled: true, isPreferred: true } : c
          );
        } else {
          const customPref = {
            id: "pref_" + Date.now(),
            name: prefInsurer,
            enabled: true,
            isCustom: true,
            isPreferred: true,
          };
          resultList = [customPref, ...resultList];
        }
      }

      return resultList;
    };
  }, [defaultCarriers, effectiveCountry, prefInsurer]);

  const regionalPolicyCategories = useMemo(
    () => getCommercialPolicyCategories(effectiveCountry),
    [effectiveCountry]
  );
  const regionalPolicyTypes = useMemo(() => {
    if (policyTypes && policyTypes.length > 0) {
      return policyTypes.filter((pt) => String(pt).toLowerCase() !== "others");
    }
    return getCommercialPolicyTypes(effectiveCountry);
  }, [policyTypes, effectiveCountry]);
  const [carriers,   setCarriers]   = useState(() => resolveCarriers(data?.carriers));
  const resolvedDefaultPolicyType = lockPolicyType
    ? "Commercial Combined Package"
    : ((data?.policyType && String(data.policyType).toLowerCase() !== "others" ? data.policyType : null) || (regionalPolicyTypes && regionalPolicyTypes.length > 0 ? (regionalPolicyTypes.includes("Commercial Combined Package") ? "Commercial Combined Package" : regionalPolicyTypes[0]) : "Commercial Combined Package"));
  const [policyType, setPolicyType] = useState(() => (lockPolicyType ? "Commercial Combined Package" : resolvedDefaultPolicyType));
  const quoteReferenceSeed = useQuoteReferenceSeed(
    settings?.documentNumbering?.quote || {},
    effectiveCountry
  );
  const [refNum,     setRefNum]     = useState(() => data.refNum ?? quoteReferenceSeed ?? "");
  const [quoteRefAutoSeeded, setQuoteRefAutoSeeded] = useState(() => !data.refNum && Boolean(quoteReferenceSeed));
  const [notes,      setNotes]      = useState(data.notes      ?? "");
  const [showModal,  setShowModal]  = useState(false);
  const [selectAll,  setSelectAll]  = useState(false);
  const enabledCount = carriers.filter((c) => c.enabled).length;
  const emit = (c, pt, r, n, autoSeeded, cf) => onChange({ carriers: c, policyType: pt, refNum: r, notes: n, quoteRefAutoSeeded: Boolean(autoSeeded), ...(cf ? { customFields: cf } : {}) });

  useEffect(() => {
    if (lockPolicyType && data?.policyType !== "Commercial Combined Package") {
      setPolicyType("Commercial Combined Package");
      emit(carriers, "Commercial Combined Package", refNum, notes, quoteRefAutoSeeded);
    } else if (String(data?.policyType || "").toLowerCase() === "others") {
      setPolicyType("Commercial Combined Package");
      emit(carriers, "Commercial Combined Package", refNum, notes, quoteRefAutoSeeded);
    } else if (!data?.policyType && resolvedDefaultPolicyType) {
      emit(carriers, resolvedDefaultPolicyType, refNum, notes, quoteRefAutoSeeded);
    }
  }, [lockPolicyType, resolvedDefaultPolicyType, data?.policyType]);

  useEffect(() => {
    if (data?.policyType && data.policyType !== policyType) {
      setPolicyType(data.policyType);
    }
  }, [data?.policyType]);
  useEffect(() => {
    const externalRefNum = String(data?.refNum ?? "").trim();
    if (externalRefNum) {
      if (externalRefNum !== refNum) setRefNum(externalRefNum);
      if (quoteRefAutoSeeded) setQuoteRefAutoSeeded(false);
      return;
    }

    const seededRefNum = String(quoteReferenceSeed ?? "").trim();
    if (!seededRefNum) return;

    const currentRefNum = String(refNum || "").trim();
    if (!currentRefNum) {
      setRefNum(seededRefNum);
      setQuoteRefAutoSeeded(true);
      emit(carriers, policyType, seededRefNum, notes, true);
      return;
    }

    if (quoteRefAutoSeeded && currentRefNum !== seededRefNum) {
      setRefNum(seededRefNum);
      emit(carriers, policyType, seededRefNum, notes, true);
    }
  }, [carriers, data?.refNum, emit, notes, policyType, quoteReferenceSeed, refNum]);

  useEffect(() => {
    const resolved = resolveCarriers(data?.carriers);
    setCarriers((prev) => {
      if (
        Array.isArray(prev) &&
        prev.length === resolved.length &&
        prev.every((p, i) => p.id === resolved[i].id && p.enabled === resolved[i].enabled && p.name === resolved[i].name)
      ) {
        return prev;
      }
      return resolved;
    });
  }, [data?.carriers, resolveCarriers]);
  const toggleCarrier   = (id)  => { const n = carriers.map((c) => c.id === id ? { ...c, enabled: !c.enabled } : c); setCarriers(n); emit(n, policyType, refNum, notes, quoteRefAutoSeeded); };
  const handleSelectAll = (val) => { setSelectAll(val); const n = carriers.map((c) => ({ ...c, enabled: val })); setCarriers(n); emit(n, policyType, refNum, notes, quoteRefAutoSeeded); };
  const handleAddCarrier = (entry) => { const n = [...carriers, entry]; setCarriers(n); emit(n, policyType, refNum, notes, quoteRefAutoSeeded); };
  return (
    <div className="flex flex-col gap-4 px-6 pt-4 pb-4">
      <SectionCard icon={<Star size={14} weight="fill" />} title={title} subtitle={subtitle || "Reference number and commercial policy type"}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quote Reference #" value={refNum} onChange={(v) => { setRefNum(v); setQuoteRefAutoSeeded(false); emit(carriers, policyType, v, notes, false); }} placeholder="e.g. COM-2026-001" />
          <Dropdown
            required
            label="Policy Type"
            value={lockPolicyType ? "Commercial Combined Package" : (policyType || (data?.policyType && String(data.policyType).toLowerCase() !== "others" ? data.policyType : null) || resolvedDefaultPolicyType)}
            onChange={(v) => {
              if (!lockPolicyType) {
                setPolicyType(v);
                emit(carriers, v, refNum, notes, quoteRefAutoSeeded);
              }
            }}
            options={regionalPolicyTypes}
            categories={regionalPolicyCategories}
            placeholder="Select type"
            disabled={lockPolicyType}
            hint={lockPolicyType ? "Standard commercial multi-risk package" : undefined}
          />
          <div className="col-span-2">
            <FieldWrap label="Internal Notes">
              <textarea rows={2} value={notes} onChange={(e) => { setNotes(e.target.value); emit(carriers, policyType, refNum, e.target.value, quoteRefAutoSeeded); }} placeholder="Optional notes…"
                className="w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none resize-none focus:border-primary/60 transition-colors" />
            </FieldWrap>
          </div>
          <CustomFieldsRenderer
            section="setup"
            appliesTo="all"
            values={data.customFields || data}
            onChange={(k, v) => emit(carriers, policyType, refNum, notes, quoteRefAutoSeeded, { ...(data.customFields || {}), [k]: v })}
          />
        </div>
      </SectionCard>

      {/* Soft warning: 0 carriers — user can still proceed */}
      {enabledCount === 0 && (
        <div className="rounded-sm border px-4 py-3 flex items-center gap-3"
          style={{ borderColor: "#eab308", background: "color-mix(in srgb, #eab308 10%, transparent)" }}>
          <Warning size={15} style={{ color: "#eab308" }} className="shrink-0" />
          <div>
            <p className="text-xs font-semibold" style={{ color: "#eab308" }}>No carriers selected</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              You can still continue — add carriers directly on the Quote Results page.
            </p>
          </div>
        </div>
      )}

      <div className={CARD_CLS}>
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-sm shrink-0" style={{ background: "color-mix(in srgb, hsl(var(--primary)) 15%, transparent)" }}>
              <Buildings size={14} style={{ color: "hsl(var(--primary))" }} />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Select Carriers</p>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-xs text-muted-foreground">{enabledCount} of {carriers.length} selected</p>
                {prefInsurer && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-primary/15 text-primary border border-primary/30">
                    Client Expectation: {prefInsurer}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">All</span><Toggle checked={selectAll} onChange={handleSelectAll} /></div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 p-4">
          {carriers.map((carrier) => (
            <div key={carrier.id} className="flex items-center justify-between gap-2 p-2.5 rounded-sm border cursor-pointer transition-colors"
              style={{ borderColor: carrier.enabled ? "hsl(var(--primary))" : "var(--border)", background: "transparent" }}
              onClick={() => toggleCarrier(carrier.id)}>
              <div className="flex items-center gap-2 min-w-0">
                <Toggle checked={carrier.enabled} onChange={() => toggleCarrier(carrier.id)} />
                <span className="text-sm font-medium text-foreground select-none truncate">{carrier.name}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {carrier.isPreferred && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-sm font-bold bg-primary/15 text-primary border border-primary/30">
                    Preferred
                  </span>
                )}
                {carrier.isCustom && !carrier.isPreferred && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-sm shrink-0 font-medium"
                    style={{ background: "color-mix(in srgb, #eab308 12%, transparent)", color: "#eab308" }}>offline</span>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="px-4 pb-3 pt-1 border-t border-border flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Carrier not listed? Add manually as an offline carrier.</p>
          <button type="button" onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-sm text-xs font-medium cursor-pointer border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0">
            <Plus size={11} /> Add Carrier
          </button>
        </div>
      </div>
      {showModal && <AddCarrierModal onAdd={handleAddCarrier} onClose={() => setShowModal(false)} />}
    </div>
  );
}

function BusinessSection({ data, onChange, regionPreset, errors = {}, setErrors, policyType = "Commercial Combined Package", commercialFamily = "property_package" }) {
  const currencySymbol = regionPreset?.currencySymbol || "RM";
  const safeData = data || {};
  const [form, setForm] = useState({
    businessName:  safeData.businessName  ?? "",
    businessRegistration: safeData.businessRegistration ?? safeData.businessRegNo ?? safeData.ssmNo ?? safeData.uen ?? safeData.ein ?? "",
    taxId:         safeData.taxId         ?? safeData.taxRegNo ?? safeData.sstRegNo ?? safeData.gstRegNo ?? safeData.vatRegNo ?? "",
    industry:      safeData.industry      ?? safeData.industryType ?? "",
    industryType:  safeData.industryType  ?? safeData.industry ?? "",
    annualRevenue: safeData.annualRevenue ?? "",
    employeeCount: safeData.employeeCount ?? "",
    businessDescription: safeData.businessDescription ?? safeData.operations ?? "",
    operations:    safeData.operations    ?? safeData.businessDescription ?? "",
    riskAddress:   safeData.riskAddress   ?? "",
    riskCity:      safeData.riskCity      ?? "",
    riskState:     safeData.riskState     ?? "",
    riskPostal:    safeData.riskPostal    ?? "",
    effectiveDate: safeData.effectiveDate ?? "",
    expiryDate:    safeData.expiryDate    ?? "",
    priorInsurer:  safeData.priorInsurer  ?? "",
    yearsInsured:  safeData.yearsInsured  ?? "",
    priorLapses:   safeData.priorLapses   ?? "No",
    coverNoteNo:   safeData.coverNoteNo   ?? "",
    newRenew:      safeData.newRenew      ?? "",
    endorsementNo: safeData.endorsementNo ?? "",
    policyHandler: safeData.policyHandler ?? "",
  });
  const [touched, setTouched] = useState({});

  useEffect(() => {
    setForm({
      businessName:  safeData.businessName  ?? "",
      businessRegistration: safeData.businessRegistration ?? safeData.businessRegNo ?? safeData.ssmNo ?? safeData.uen ?? safeData.ein ?? "",
      taxId:         safeData.taxId         ?? safeData.taxRegNo ?? safeData.sstRegNo ?? safeData.gstRegNo ?? safeData.vatRegNo ?? "",
      industry:      safeData.industry      ?? safeData.industryType ?? "",
      industryType:  safeData.industryType  ?? safeData.industry ?? "",
      annualRevenue: safeData.annualRevenue ?? "",
      employeeCount: safeData.employeeCount ?? "",
      businessDescription: safeData.businessDescription ?? safeData.operations ?? "",
      operations:    safeData.operations    ?? safeData.businessDescription ?? "",
      riskAddress:   safeData.riskAddress   ?? "",
      riskCity:      safeData.riskCity      ?? "",
      riskState:     safeData.riskState     ?? "",
      riskPostal:    safeData.riskPostal    ?? "",
      effectiveDate: safeData.effectiveDate ?? "",
      expiryDate:    safeData.expiryDate    ?? "",
      priorInsurer:  safeData.priorInsurer  ?? "",
      yearsInsured:  safeData.yearsInsured  ?? "",
      priorLapses:   safeData.priorLapses   ?? "No",
      coverNoteNo:   safeData.coverNoteNo   ?? "",
      newRenew:      safeData.newRenew      ?? "",
      endorsementNo: safeData.endorsementNo ?? "",
      policyHandler: safeData.policyHandler ?? "",
    });
  }, [safeData]);

  const formRef = useRef(form);
  formRef.current = form;

  const validateSingle = (name, val, currentForm) => {
    const fData = { ...formRef.current, ...currentForm, [name]: val };
    if (name === "industry" || name === "industryType") {
      fData.industry = val;
      fData.industryType = val;
    }
    const res = validateCommercialBusinessStep(fData, regionPreset?.code || "MY", policyType);
    const err = res.errors[name] || res.errors[name === "industry" ? "industryType" : "industry"] || "";
    setErrors?.((prev) => {
      const next = { ...prev };
      if (err) {
        next[name] = err;
        if (name === "industry") next.industryType = err;
      } else {
        delete next.industry;
        delete next.industryType;
      }
      return next;
    });
    return err;
  };

  const handleBlur = (name) => (eOrVal) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    const val = (eOrVal && eOrVal.target && eOrVal.target.value !== undefined)
      ? eOrVal.target.value
      : (typeof eOrVal === "string" || typeof eOrVal === "number")
        ? eOrVal
        : formRef.current[name];
    validateSingle(name, val, formRef.current);
  };

  const upd = (k, v) => {
    let sanitized = v;
    if (k === "annualRevenue") {
      sanitized = String(v).replace(/[^0-9.]/g, "");
    } else if (k === "employeeCount" || k === "yearsInsured") {
      sanitized = String(v).replace(/\D/g, "");
    } else if (k === "priorInsurer" || k === "policyHandler" || k === "riskCity" || k === "riskState") {
      sanitized = String(v).replace(/[0-9]/g, "");
    } else if (k === "businessRegistration" || k === "taxId") {
      sanitized = String(v).toUpperCase();
    }
    const n = { ...formRef.current, [k]: sanitized };
    if (k === "industry" || k === "industryType") {
      n.industry = sanitized;
      n.industryType = sanitized;
    }
    formRef.current = n;
    if (k === "effectiveDate" && sanitized) {
      const autoExp = addOneYear(sanitized);
      if (autoExp) {
        n.expiryDate = autoExp;
      }
    }
    if (k === "operations" || k === "businessDescription") {
      n.operations = sanitized;
      n.businessDescription = sanitized;
    }
    setForm(n);
    onChange(n);
    validateSingle(k, sanitized, n);
  };

  const [secLookupLoading, setSecLookupLoading] = useState(false);
  const [censusLookupLoading, setCensusLookupLoading] = useState(false);
  const [registryNotice, setRegistryNotice] = useState(null);

  const handleSecLookup = async () => {
    const query = (form.businessName || form.businessRegistration || form.taxId || "").trim();
    if (!query) {
      setRegistryNotice("Please enter a Business Name or Federal EIN before querying SEC EDGAR.");
      return;
    }
    setSecLookupLoading(true);
    setRegistryNotice(null);
    try {
      const res = await fetchCorporateRegistry(query, "US");
      if (res && res.success) {
        const next = {
          ...form,
          businessName: res.businessName || form.businessName,
          businessRegistration: res.ein || form.businessRegistration,
          riskAddress: res.streetAddress || form.riskAddress,
          riskCity: res.city || form.riskCity,
          riskState: res.state || form.riskState,
          riskPostal: res.postalCode || form.riskPostal,
          businessDescription: form.businessDescription || res.primarySicDescription || "",
          operations: form.operations || res.primarySicDescription || "",
        };
        setForm(next);
        onChange(next);
        setRegistryNotice(
          `Verified SEC EDGAR Filer: ${res.businessName} (EIN: ${res.ein || "Recorded"}, SIC: ${res.primarySicCode || "6411"} — ${res.primarySicDescription || "Commercial Enterprise"})`
        );
      } else {
        setRegistryNotice("No SEC EDGAR record match found. You may continue manual entry.");
      }
    } catch (err) {
      setRegistryNotice(`SEC EDGAR Lookup Notice: ${err.message}`);
    } finally {
      setSecLookupLoading(false);
    }
  };

  const handleCensusLookup = async () => {
    const rawParts = [form.riskAddress, form.riskCity, form.riskState, form.riskPostal].filter(Boolean);
    const query = rawParts.join(", ").trim();
    if (!query) {
      setRegistryNotice("Please enter a Risk Address or 5-digit ZIP code to standardize with US Census Bureau.");
      return;
    }
    setCensusLookupLoading(true);
    setRegistryNotice(null);
    try {
      const res = await fetchUsCensusGeocode(query);
      if (res && res.success) {
        const next = {
          ...form,
          riskAddress: res.streetAddress || form.riskAddress,
          riskCity: res.city || form.riskCity,
          riskState: res.state || res.stateCode || form.riskState,
          riskPostal: res.postalCode || form.riskPostal,
        };
        setForm(next);
        onChange(next);
        setRegistryNotice(
          `USPS Standardized: ${res.formattedAddress} • County: ${res.county} (State FIPS: ${res.stateFips}, Elevation: ${res.elevationFormatted})`
        );
      } else {
        setRegistryNotice("Address could not be resolved by Census.gov. Retained existing address.");
      }
    } catch (err) {
      setRegistryNotice(`US Census Notice: ${err.message}`);
    } finally {
      setCensusLookupLoading(false);
    }
  };

  const todayNow = new Date();
  const todayStr = `${todayNow.getFullYear()}-${String(todayNow.getMonth() + 1).padStart(2, "0")}-${String(todayNow.getDate()).padStart(2, "0")}`;
  const effectiveInPast = Boolean(form.effectiveDate && String(form.effectiveDate).trim().split("T")[0] < todayStr);
  const expiryBeforeEffective = Boolean(form.effectiveDate && form.expiryDate && String(form.expiryDate).trim().split("T")[0] <= String(form.effectiveDate).trim().split("T")[0]);
  const isIncorporated = /sdn\s*bhd|bhd|llc|ltd|inc|pte|corp|corporation|public\s*limited|private\s*limited|llp/i.test(form.industry);

  return (
    <div className="flex flex-col gap-4 px-6 pt-4 pb-24">
      {registryNotice && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-primary/30 bg-primary/10 text-xs text-foreground animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-primary shrink-0" weight="bold" />
            <span>{registryNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setRegistryNotice(null)}
            className="text-muted-foreground hover:text-foreground text-xs font-semibold px-2 py-0.5 rounded cursor-pointer border-none bg-transparent"
          >
            Dismiss
          </button>
        </div>
      )}

      <SectionCard
        icon={<Buildings size={14} />}
        title="Business Details"
        subtitle="Core business information for underwriting"
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <Field
            required={isCommercialFieldMandatory("businessName", policyType, regionPreset?.code)}
            name="businessName"
            label="Business Name"
            value={form.businessName}
            onChange={(v) => upd("businessName", v)}
            onBlur={handleBlur("businessName")}
            error={errors.businessName}
            placeholder="Registered business name"
            maxLength={120}
            action={
              regionPreset?.code === "US" ? (
                <button
                  type="button"
                  onClick={handleSecLookup}
                  disabled={secLookupLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
                  title="Lookup corporate registration, EIN, and SIC trade classification with SEC EDGAR"
                >
                  <ShieldCheck size={13} weight="bold" />
                  <span>{secLookupLoading ? "Querying SEC..." : "SEC / IRS Lookup"}</span>
                </button>
              ) : null
            }
          />
          <Field
            name="businessRegistration"
            label={getBusinessIdLabel(regionPreset?.code)}
            required={isIncorporated || isCommercialFieldMandatory("businessRegistration", policyType, regionPreset?.code)}
            value={form.businessRegistration}
            onChange={(v) => upd("businessRegistration", v)}
            onBlur={handleBlur("businessRegistration")}
            error={errors.businessRegistration}
            placeholder={getBusinessIdPlaceholder(regionPreset?.code)}
            hint={getBusinessIdHint(regionPreset?.code) || (isIncorporated ? "Required for incorporated corporate insurance" : undefined)}
            maxLength={getBusinessIdMaxLength(regionPreset?.code)}
          />
          <Field
            name="taxId"
            label={getTaxRegLabel(regionPreset?.code)}
            required={isCommercialFieldMandatory("taxId", policyType, regionPreset?.code)}
            value={form.taxId}
            onChange={(v) => upd("taxId", v)}
            onBlur={handleBlur("taxId")}
            error={errors.taxId}
            placeholder={getTaxRegPlaceholder(regionPreset?.code)}
            hint={getTaxRegHint(regionPreset?.code)}
            maxLength={getTaxRegMaxLength(regionPreset?.code)}
          />
          <Dropdown
            required={isCommercialFieldMandatory("industry", policyType, regionPreset?.code)}
            name="industry"
            label="Industry / Business Type"
            value={form.industry || form.industryType || ""}
            onChange={(v) => upd("industry", v)}
            error={errors.industry || errors.industryType}
            options={INDUSTRIES}
            placeholder="Select industry / business type"
          />
          <FieldWrap name="annualRevenue" label="Annual Revenue" required={isCommercialFieldMandatory("annualRevenue", policyType, regionPreset?.code)} error={errors.annualRevenue}>
            <div className={`flex items-center border rounded-md overflow-hidden bg-input ${errors.annualRevenue ? "border-destructive/80" : "border-border"}`}>
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
              <input
                name="annualRevenue"
                type="text"
                inputMode="decimal"
                maxLength={14}
                value={form.annualRevenue}
                onChange={(e) => upd("annualRevenue", e.target.value)}
                onBlur={handleBlur("annualRevenue")}
                placeholder="e.g. 500000"
                className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left"
                style={{ textAlign: 'left', direction: 'ltr' }}
              />
            </div>
          </FieldWrap>
          <Field
            required={isCommercialFieldMandatory("employeeCount", policyType, regionPreset?.code)}
            name="employeeCount"
            label="Employee Count"
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={form.employeeCount}
            onChange={(v) => upd("employeeCount", v)}
            onBlur={handleBlur("employeeCount")}
            error={errors.employeeCount}
            placeholder="e.g. 25"
          />
          <div className="lg:col-span-3">
            <FieldWrap label="Business Operations Description">
              <textarea
                rows={2}
                maxLength={500}
                value={form.operations}
                onChange={(e) => upd("operations", e.target.value)}
                placeholder="Describe main business operations…"
                className="w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none resize-none focus:border-primary/60 transition-colors"
              />
            </FieldWrap>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        icon={<MapPin size={14} />}
        title={
          commercialFamily === "marine"
            ? "Operating Office / Exporter Premises"
            : commercialFamily === "engineering"
            ? "Principal Site Location"
            : commercialFamily === "healthcare" || commercialFamily === "workforce"
            ? "Corporate Employer Registered Office"
            : "Risk Location & Peril Standardizing"
        }
        subtitle={
          commercialFamily === "marine"
            ? "Corporate address of trader / cargo owner"
            : commercialFamily === "engineering"
            ? "Physical address / plot of the contract works"
            : commercialFamily === "healthcare" || commercialFamily === "workforce"
            ? "Physical headquarters or registered corporate office of the employer"
            : "Physical address of the insured commercial property or operational site"
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-3">
            <Field
              required={isCommercialFieldMandatory("riskAddress", policyType, regionPreset?.code)}
              name="riskAddress"
              label="Risk Address"
              value={form.riskAddress}
              onChange={(v) => upd("riskAddress", v)}
              onBlur={handleBlur("riskAddress")}
              error={errors.riskAddress}
              placeholder={getAddressPlaceholder(regionPreset?.code)}
              maxLength={150}
              action={
                regionPreset?.code === "US" ? (
                  <button
                    type="button"
                    onClick={handleCensusLookup}
                    disabled={censusLookupLoading}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
                    title="Standardize USPS risk address, verify FIPS County, and retrieve USGS elevation"
                  >
                    <ShieldCheck size={13} weight="bold" />
                    <span>{censusLookupLoading ? "Standardizing..." : "US Census Standardize"}</span>
                  </button>
                ) : null
              }
            />
          </div>
          <Field
            name="riskCity"
            label="Risk City"
            required={isCommercialFieldMandatory("riskCity", policyType, regionPreset?.code)}
            value={form.riskCity}
            onChange={(v) => upd("riskCity", v)}
            onBlur={handleBlur("riskCity")}
            placeholder="City"
            maxLength={50}
          />
          <Field
            name="riskState"
            label={`Risk ${getStateProvinceLabel(regionPreset?.code)}`}
            required={isCommercialFieldMandatory("riskState", policyType, regionPreset?.code)}
            value={form.riskState}
            onChange={(v) => upd("riskState", v)}
            onBlur={handleBlur("riskState")}
            placeholder={`Enter ${getStateProvinceLabel(regionPreset?.code)}`}
            maxLength={50}
          />
          <Field
            required={isCommercialFieldMandatory("riskPostal", policyType, regionPreset?.code)}
            name="riskPostal"
            label={`Risk ${getPostalCodeLabel(regionPreset?.code)}`}
            value={form.riskPostal}
            onChange={(v) => upd("riskPostal", v)}
            onBlur={handleBlur("riskPostal")}
            error={errors.riskPostal}
            placeholder={getPostalCodePlaceholder(regionPreset?.code)}
            hint={getPostalCodeHint(regionPreset?.code)}
            maxLength={getPostalCodeMaxLength(regionPreset?.code)}
          />
        </div>
      </SectionCard>
      <SectionCard icon={<Shield size={14} />} title="Quote Details" subtitle="Policy terms, period of insurance, and servicing broker">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <Field
            required
            name="effectiveDate"
            label="Effective Date"
            type="date"
            value={form.effectiveDate}
            onChange={(v) => upd("effectiveDate", v)}
            onBlur={handleBlur("effectiveDate")}
            min={todayStr}
            error={errors.effectiveDate}
          />
          <Field
            required
            name="expiryDate"
            label="Expiry Date"
            type="date"
            value={form.expiryDate}
            onChange={(v) => upd("expiryDate", v)}
            onBlur={handleBlur("expiryDate")}
            min={form.effectiveDate || todayStr}
            error={errors.expiryDate}
          />
          {effectiveInPast && (
            <div className="lg:col-span-2 rounded-sm border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-center gap-1.5 font-medium">
              <Warning size={14} className="shrink-0" />
              Effective date cannot be in the past. Quotes must begin today or on a future date.
            </div>
          )}
          {expiryBeforeEffective && (
            <div className="lg:col-span-2 rounded-sm border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-center gap-1.5 font-medium">
              <Warning size={14} className="shrink-0" />
              Expiry date must be after the effective date
            </div>
          )}
          <Dropdown
            label="New / Renewal"
            value={form.newRenew}
            onChange={(v) => upd("newRenew", v)}
            options={["New","Renewal","Endorsement"]}
          />
          <Field
            label="Cover Note No"
            value={form.coverNoteNo}
            onChange={(v) => upd("coverNoteNo", v.toUpperCase())}
            placeholder="e.g. CN/2026/12345"
            maxLength={35}
          />
          {form.newRenew === "Endorsement" && (
            <Field
              label="Endorsement No"
              value={form.endorsementNo}
              onChange={(v) => upd("endorsementNo", v.toUpperCase())}
              placeholder="e.g. END/2026/001"
              maxLength={35}
            />
          )}
          <Field
            label="Policy Handler"
            value={form.policyHandler}
            onChange={(v) => upd("policyHandler", v)}
            placeholder="Enter policy handler"
            maxLength={60}
          />
        </div>
      </SectionCard>
      <SectionCard icon={<Shield size={14} />} title="Prior Insurance" subtitle="Previous insurer and claims history">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
          <Field
            label="Prior Insurer"
            value={form.priorInsurer}
            onChange={(v) => upd("priorInsurer", v)}
            onBlur={handleBlur("priorInsurer")}
            error={errors.priorInsurer}
            placeholder="e.g. Zurich, Chubb"
            maxLength={80}
            hint="For reference only (will not overwrite insurer)"
          />
          <Field
            label="Years Insured"
            type="text"
            inputMode="numeric"
            value={form.yearsInsured}
            onChange={(v) => upd("yearsInsured", v)}
            onBlur={handleBlur("yearsInsured")}
            error={errors.yearsInsured}
            placeholder="e.g. 5"
            maxLength={2}
          />
          <Dropdown
            label="Any Lapses?"
            value={form.priorLapses}
            onChange={(v) => upd("priorLapses", v)}
            options={["No","Yes — under 30 days","Yes — over 30 days"]}
          />
          <div className="lg:col-span-3">
            <CustomFieldsRenderer
              section="business"
              appliesTo="commercial"
              values={form.customFields || form}
              onChange={(k, v) => upd("customFields", { ...(form.customFields || {}), [k]: v })}
            />
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

function blankBuilding() { return { id: uid(), address: "", city: "", state: "", postal: "", buildingValue: "", contentsValue: "", occupancy: "", sqFt: "", construction: "Masonry", roof: "Asphalt Shingle", sprinkler: false, builtYear: "" }; }
function blankWcOccupation() { return { id: uid(), occupation: "", workers: "", wageroll: "", rate: "", premium: "" }; }
function normalizeWcOccupation(row = {}) {
  const wageroll = Number(row.wageroll || 0);
  const rate = Number(row.rate || 0);
  return {
    id: row.id || uid(),
    occupation: row.occupation || "",
    workers: row.workers || "",
    wageroll: row.wageroll || "",
    rate: row.rate || "",
    premium: wageroll && rate ? (wageroll * rate) / 100 : 0,
  };
}

function AssetsSection({ data, onChange, regionPreset }) {
  const currencySymbol = regionPreset?.currencySymbol || "RM";
  const [buildings, setBuildings] = useState(() => data.buildings ?? []);
  const [vehicles,  setVehicles]  = useState(() => data.vehicles  ?? { count: "", totalValue: "" });
  const [equipment, setEquipment] = useState(() => data.equipment ?? { value: "", description: "" });
  const [stock,     setStock]     = useState(() => data.stock     ?? { value: "", description: "" });

  useEffect(() => {
    if (data.buildings && data.buildings.length > 0) setBuildings(data.buildings);
    if (data.vehicles) setVehicles(data.vehicles);
    if (data.equipment) setEquipment(data.equipment);
    if (data.stock) setStock(data.stock);
  }, [data.buildings, data.vehicles, data.equipment, data.stock]);
  const [buildingDialogOpen, setBuildingDialogOpen] = useState(false);
  const [editingBuildingIdx, setEditingBuildingIdx] = useState(null);
  const [editingBuilding, setEditingBuilding] = useState(() => blankBuilding());
  const emit = (b, v, e, s) => onChange({ buildings: b, vehicles: v, equipment: e, stock: s });
  const updB = (id, k, v) => { const n = buildings.map((x) => x.id === id ? { ...x, [k]: v } : x); setBuildings(n); emit(n, vehicles, equipment, stock); };
  const openAddBuilding = () => { setEditingBuilding(blankBuilding()); setEditingBuildingIdx(null); setBuildingDialogOpen(true); };
  const openEditBuilding = (idx) => { setEditingBuildingIdx(idx); setEditingBuilding(buildings[idx] || blankBuilding()); setBuildingDialogOpen(true); };
  const saveBuilding = () => {
    if (!editingBuilding) return;
    const next = [...buildings];
    if (editingBuildingIdx === null) next.push(editingBuilding);
    else next[editingBuildingIdx] = editingBuilding;
    setBuildings(next); emit(next, vehicles, equipment, stock); setBuildingDialogOpen(false); setEditingBuildingIdx(null);
  };
  return (
    <div className="flex flex-col gap-4 px-6 pt-4 pb-24">
      <div className="flex flex-col gap-2.5" data-field="buildings">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Factory size={14} style={{ color: "hsl(var(--primary))" }} /><span className="text-sm font-semibold text-foreground">Buildings ({buildings.length})</span></div>
          <button type="button" onClick={openAddBuilding}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-sm text-xs font-medium cursor-pointer border-none hover:opacity-90"
            style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
            <Plus size={12} /> Add Building
          </button>
        </div>
        {buildings.map((b, idx) => (
          <CollapsibleCard key={b.id} icon={<Buildings size={12} />} color="hsl(var(--primary))"
            title={b.address || "New Building"} badge={b.construction}
            onRemove={() => { const n = buildings.filter((x) => x.id !== b.id); setBuildings(n); emit(n, vehicles, equipment, stock); }}>
            <div className="col-span-2 flex justify-end pb-2">
              <button type="button" onClick={() => openEditBuilding(idx)} className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-sm border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground">Edit</button>
            </div>
            <Field className="col-span-2" name="address" label="Address / Location" value={b.address} onChange={(v) => updB(b.id, "address", v)} placeholder="123 Main St, City" />
            <Dropdown name="constructionType" label="Construction Type" value={b.construction} onChange={(v) => updB(b.id, "construction", v)} options={CONST_TYPES} />
            <Dropdown name="roofType" label="Roof Type" value={b.roof} onChange={(v) => updB(b.id, "roof", v)} options={ROOF_TYPES} />
            <Field label="Year Built"  type="number" value={b.builtYear}  onChange={(v) => updB(b.id, "builtYear",  v)} placeholder="e.g. 2005" />
            <Field label="Sq Footage"  type="number" value={b.sqFt}       onChange={(v) => updB(b.id, "sqFt",       v)} placeholder="e.g. 5000" />
            <Field label="Occupancy Type"         value={b.occupancy}    onChange={(v) => updB(b.id, "occupancy",  v)} placeholder="e.g. Warehouse" />
            <div className="flex items-center gap-2 pt-4"><Toggle checked={b.sprinkler} onChange={(v) => updB(b.id, "sprinkler", v)} /><span className="text-xs text-muted-foreground">Sprinkler system?</span></div>
          </CollapsibleCard>
        ))}
        {buildingDialogOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.55)" }}>
            <div className="w-full max-w-lg rounded border border-border bg-card shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                <div>
                  <p className="text-sm font-semibold text-foreground">Add / Edit Building</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Address and values</p>
                </div>
                <button type="button" onClick={() => { setBuildingDialogOpen(false); setEditingBuildingIdx(null); }} className="flex h-7 w-7 items-center justify-center rounded-sm hover:bg-muted text-muted-foreground cursor-pointer border-none bg-transparent"><X size={14} /></button>
              </div>
              <div className="px-5 py-4 flex flex-col gap-3">
                <FieldWrap label="Address">
                  <input autoFocus className={INPUT_CLS} value={editingBuilding.address} onChange={(e) => setEditingBuilding({ ...editingBuilding, address: e.target.value })} placeholder="123 Main St, City" />
                </FieldWrap>
                <div className="grid grid-cols-3 gap-3">
                  <FieldWrap label="City"><input className={INPUT_CLS} value={editingBuilding.city} onChange={(e) => setEditingBuilding({ ...editingBuilding, city: e.target.value })} /></FieldWrap>
                  <FieldWrap label="State"><input className={INPUT_CLS} value={editingBuilding.state} onChange={(e) => setEditingBuilding({ ...editingBuilding, state: e.target.value })} /></FieldWrap>
                  <FieldWrap label="Postal Code"><input className={INPUT_CLS} value={editingBuilding.postal} onChange={(e) => setEditingBuilding({ ...editingBuilding, postal: e.target.value })} /></FieldWrap>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FieldWrap label="Building Value">
                    <div className="flex items-center border border-border rounded-md overflow-hidden">
                      <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                      <input type="number" value={editingBuilding.buildingValue} onChange={(e) => setEditingBuilding({ ...editingBuilding, buildingValue: e.target.value })} className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
                    </div>
                  </FieldWrap>
                  <FieldWrap label="Contents Value">
                    <div className="flex items-center border border-border rounded-md overflow-hidden">
                      <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                      <input type="number" value={editingBuilding.contentsValue} onChange={(e) => setEditingBuilding({ ...editingBuilding, contentsValue: e.target.value })} className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
                    </div>
                  </FieldWrap>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Dropdown label="Construction Type" value={editingBuilding.construction} onChange={(v) => setEditingBuilding({ ...editingBuilding, construction: v })} options={CONST_TYPES} />
                  <Field label="Occupancy / Use" value={editingBuilding.occupancy} onChange={(v) => setEditingBuilding({ ...editingBuilding, occupancy: v })} />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-border">
                <button type="button" onClick={() => { setBuildingDialogOpen(false); setEditingBuildingIdx(null); }} className="inline-flex items-center h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium text-foreground hover:bg-muted cursor-pointer transition-colors">Cancel</button>
                <button type="button" onClick={saveBuilding} className="inline-flex items-center gap-1.5 h-8 px-4 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90" style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}><Check size={13} /> Save</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <SectionCard icon={<Car size={14} />} title="Commercial Vehicle Fleet">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Number of Vehicles" type="number" value={vehicles.count} onChange={(v) => { const n = { ...vehicles, count: v }; setVehicles(n); emit(buildings, n, equipment, stock); }} placeholder="e.g. 10" />
          <FieldWrap label="Total Fleet Value">
            <div className="flex items-center border border-border rounded-md overflow-hidden">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
              <input type="number" value={vehicles.totalValue} onChange={(e) => { const n = { ...vehicles, totalValue: e.target.value }; setVehicles(n); emit(buildings, n, equipment, stock); }} placeholder="e.g. 500000" className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
            </div>
          </FieldWrap>
        </div>
      </SectionCard>
      <SectionCard icon={<Laptop size={14} />} title="Equipment & Stock">
        <div className="grid grid-cols-2 gap-3">
          <FieldWrap label="Equipment Value">
            <div className="flex items-center border border-border rounded-md overflow-hidden">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
              <input type="number" value={equipment.value} onChange={(e) => { const n = { ...equipment, value: e.target.value }; setEquipment(n); emit(buildings, vehicles, n, stock); }} placeholder="e.g. 50000" className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
            </div>
          </FieldWrap>
          <Field label="Equipment Details"                    value={equipment.description}  onChange={(v) => { const n = { ...equipment, description: v }; setEquipment(n); emit(buildings, vehicles, n, stock); }} placeholder="Computers, machinery…" />
          <FieldWrap label="Stock / Inventory Value">
            <div className="flex items-center border border-border rounded-md overflow-hidden">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
              <input type="number" value={stock.value} onChange={(e) => { const n = { ...stock, value: e.target.value }; setStock(n); emit(buildings, vehicles, equipment, n); }} placeholder="e.g. 100000" className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
            </div>
          </FieldWrap>
          <Field label="Stock Description"                    value={stock.description}      onChange={(v) => { const n = { ...stock, description: v };      setStock(n); emit(buildings, vehicles, equipment, n); }} placeholder="Goods, raw materials…" />
        </div>
      </SectionCard>
    </div>
  );
}

function LiabilitySection({ data, onChange, regionPreset, errors = {}, setErrors, policyType = "Commercial Combined Package", commercialFamily = "liability" }) {
  const isMyRegion = regionPreset?.countryCode === "MY" || regionPreset?.code === "MY";
  const currencySymbol = regionPreset?.currencySymbol || "RM";
  const isEar = String(policyType || "").toLowerCase().includes("erection") || String(policyType || "").toLowerCase().includes("ear");
  const isMedMal = useMemo(() => {
    const pt = String(policyType || "").toLowerCase();
    return pt.includes("malpractice") || pt.includes("medical malpractice");
  }, [policyType]);
  const isPI = useMemo(() => {
    const pt = String(policyType || "").toLowerCase();
    return pt.includes("professional indemnity") || pt.includes("errors & omissions") || pt.includes("e&o") || pt.includes("professional liability");
  }, [policyType]);
  const isDO = useMemo(() => {
    const pt = String(policyType || "").toLowerCase();
    return pt.includes("directors & officers") || pt.includes("d&o") || pt.includes("directors and officers") || pt.includes("management liability");
  }, [policyType]);
  const isMoney = useMemo(() => {
    const pt = String(policyType || "").toLowerCase();
    return pt.includes("money") || pt.includes("cash in transit") || pt.includes("cit") || pt.includes("burglary & money");
  }, [policyType]);
  const isCredit = useMemo(() => {
    const pt = String(policyType || "").toLowerCase();
    return pt.includes("trade credit") || pt.includes("credit insurance") || pt.includes("accounts receivable");
  }, [policyType]);
  const region = useAppStore.getState().settings?.region ?? regionPreset?.countryCode ?? regionPreset?.code ?? "MY";
  const currencyCode = currencySymbol || getCurrencyForRegion(region);
  const glOptions = [
    { value: "250000", label: formatCurrencyCompact(250000, currencySymbol) },
    { value: "500000", label: formatCurrencyCompact(500000, currencySymbol) },
    { value: "1000000", label: formatCurrencyCompact(1000000, currencySymbol) },
    { value: "2000000", label: formatCurrencyCompact(2000000, currencySymbol) },
    { value: "5000000", label: formatCurrencyCompact(5000000, currencySymbol) },
    { value: "10000000", label: formatCurrencyCompact(10000000, currencySymbol) },
  ];
  const umbrellaOptions = UMB_LIMITS.map((v) => {
    const parsed = parseDisplayAmount(v);
    return { value: v, label: parsed ? formatCurrencyCompact(parsed, currencySymbol) : `${currencySymbol} ${v}` };
  });
  const [form, setForm] = useState({
    glLimit:      data.glLimit      ?? (isMedMal ? "1000000" : (isPI || isDO) ? "2000000" : (isMoney || isCredit) ? "0" : ""),
    umbrellaLimit:data.umbrellaLimit?? "",
    aggregateLimit: data.aggregateLimit ?? data.liabilityLimitAgg ?? (isMedMal ? "2000000" : isPI ? "4000000" : isDO ? "2000000" : (isMoney || isCredit) ? "0" : (data.glLimit ?? "")),
    coverageTrigger: data.coverageTrigger ?? ((isMedMal || isPI || isDO) ? "claims_made" : isMoney ? "losses_discovered_7d" : isCredit ? "insolvency_protracted_default" : "occurrence"),
    retroactiveDate: data.retroactiveDate ?? "",
    deductible:   data.deductible   ?? (isMoney ? "250" : isCredit ? (region === "IN" ? "150000" : "25000") : (isMedMal || isPI || isDO) ? "2500" : "1000"),
    nqlThreshold: data.nqlThreshold ?? (region === "IN" ? "25000" : "5000"),
    annualAggregateDeductible: data.annualAggregateDeductible ?? (region === "IN" ? "150000" : "25000"),
    debtCollectionWarranty: data.debtCollectionWarranty !== false,
    retentionOfTitleWarranty: data.retentionOfTitleWarranty !== false,
    standstillNoticeWarranty: data.standstillNoticeWarranty !== false,
    discretionaryLimitWarranty: data.discretionaryLimitWarranty !== false,
    hasPoliticalRisk: data.hasPoliticalRisk !== false,
    hasPreShipment: Boolean(data.hasPreShipment),
    extendedReportingPeriod: data.extendedReportingPeriod ?? "12 Months Extended Reporting",
    jurisdiction: data.jurisdiction ?? "Domestic",
    goodSamaritan: data.goodSamaritan !== false,
    inquestDefense: data.inquestDefense !== false,
    recordsDefense: data.recordsDefense !== false,
    confidentialityDefense: data.confidentialityDefense !== false,
    defamationDefense: data.defamationDefense !== false,
    crossInfection: data.crossInfection !== false,
    telemedicineRider: data.telemedicineRider !== false,
    emergencyDefibrillator: data.emergencyDefibrillator !== false,
    lossOfDocuments: data.lossOfDocuments !== false,
    ipInfringement: data.ipInfringement !== false,
    dishonestyDefense: data.dishonestyDefense !== false,
    inquiryDefense: data.inquiryDefense !== false,
    mitigationCosts: data.mitigationCosts !== false,
    officialInvestigation: data.officialInvestigation !== false,
    eplExtension: data.eplExtension !== false,
    crisisManagement: data.crisisManagement !== false,
    corporateManslaughter: data.corporateManslaughter !== false,
    extraditionDefense: data.extraditionDefense !== false,
    pollutionDefense: data.pollutionDefense !== false,
    safeKeyWarranty: data.safeKeyWarranty !== false,
    escortWarranty: data.escortWarranty !== false,
    booksWarranty: data.booksWarranty !== false,
    assaultRider: data.assaultRider !== false,
    clothingDamage: data.clothingDamage !== false,
    duressExtortion: data.duressExtortion !== false,
    auditVerification: data.auditVerification ?? "Daily Cash Balance Reconciliation",
    wcClass:      data.wcClass      ?? "",
    wcPayroll:    data.wcPayroll    ?? "",
    wcOccupations: Array.isArray(data.wcOccupations) && data.wcOccupations.length > 0
      ? data.wcOccupations.map((row) => normalizeWcOccupation(row))
      : [blankWcOccupation()],
    hasWc:        data.hasWc        ?? false,
    hasUmbrella:  data.hasUmbrella  ?? false,
    employersLiability: data.employersLiability ?? false,
    gpCopayment:  data.gpCopayment  ?? "Nil (100% Cashless Panel Direct Billing)",
    spAnnualLimit: data.spAnnualLimit ?? `${currencySymbol} 2,500 per Member / Year`,
    preExistingWaiver: data.preExistingWaiver ?? "Fully Waived (Immediate Inception Coverage)",
    geographicScope: data.geographicScope ?? "Domestic / Peninsular & East Malaysia Only",
    inpatientDeductible: data.inpatientDeductible ?? "Nil (Full Cashless Guarantee of Payment - GL)",
    emergencyOutpatientAccident: data.emergencyOutpatientAccident ?? `Covered Up to ${currencySymbol} 3,500 per Accident`,
    cashlessTpa:  data.cashlessTpa  !== false,
    dentalRider:  data.dentalRider  !== false,
    opticalRider: data.opticalRider !== false,
    maternityRider: Boolean(data.maternityRider),
    roomBoardWaiver: data.roomBoardWaiver !== false,
    emergencyEvacuation: data.emergencyEvacuation !== false,
    claimsHistory:data.claimsHistory?? (commercialFamily === "healthcare" ? "None in 3 years" : "None in 5 years"),
    claimsDetails:data.claimsDetails?? "",
  });

  useEffect(() => {
    setForm({
      glLimit:      data.glLimit      ?? (isMedMal ? "1000000" : (isPI || isDO) ? "2000000" : (isMoney || isCredit) ? "0" : ""),
      umbrellaLimit:data.umbrellaLimit?? "",
      aggregateLimit: data.aggregateLimit ?? data.liabilityLimitAgg ?? (isMedMal ? "2000000" : isPI ? "4000000" : isDO ? "2000000" : (isMoney || isCredit) ? "0" : (data.glLimit ?? "")),
      coverageTrigger: data.coverageTrigger ?? ((isMedMal || isPI || isDO) ? "claims_made" : isMoney ? "losses_discovered_7d" : isCredit ? "insolvency_protracted_default" : "occurrence"),
      retroactiveDate: data.retroactiveDate ?? "",
      deductible:   data.deductible   ?? (isMoney ? "250" : isCredit ? (region === "IN" ? "150000" : "25000") : (isMedMal || isPI || isDO) ? "2500" : "1000"),
      nqlThreshold: data.nqlThreshold ?? (region === "IN" ? "25000" : "5000"),
      annualAggregateDeductible: data.annualAggregateDeductible ?? (region === "IN" ? "150000" : "25000"),
      debtCollectionWarranty: data.debtCollectionWarranty !== false,
      retentionOfTitleWarranty: data.retentionOfTitleWarranty !== false,
      standstillNoticeWarranty: data.standstillNoticeWarranty !== false,
      discretionaryLimitWarranty: data.discretionaryLimitWarranty !== false,
      hasPoliticalRisk: data.hasPoliticalRisk !== false,
      hasPreShipment: Boolean(data.hasPreShipment),
      extendedReportingPeriod: data.extendedReportingPeriod ?? "12 Months Extended Reporting",
      jurisdiction: data.jurisdiction ?? "Domestic",
      goodSamaritan: data.goodSamaritan !== false,
      inquestDefense: data.inquestDefense !== false,
      recordsDefense: data.recordsDefense !== false,
      confidentialityDefense: data.confidentialityDefense !== false,
      defamationDefense: data.defamationDefense !== false,
      crossInfection: data.crossInfection !== false,
      telemedicineRider: data.telemedicineRider !== false,
      emergencyDefibrillator: data.emergencyDefibrillator !== false,
      lossOfDocuments: data.lossOfDocuments !== false,
      ipInfringement: data.ipInfringement !== false,
      dishonestyDefense: data.dishonestyDefense !== false,
      inquiryDefense: data.inquiryDefense !== false,
      mitigationCosts: data.mitigationCosts !== false,
      officialInvestigation: data.officialInvestigation !== false,
      eplExtension: data.eplExtension !== false,
      crisisManagement: data.crisisManagement !== false,
      corporateManslaughter: data.corporateManslaughter !== false,
      extraditionDefense: data.extraditionDefense !== false,
      pollutionDefense: data.pollutionDefense !== false,
      safeKeyWarranty: data.safeKeyWarranty !== false,
      escortWarranty: data.escortWarranty !== false,
      booksWarranty: data.booksWarranty !== false,
      assaultRider: data.assaultRider !== false,
      clothingDamage: data.clothingDamage !== false,
      duressExtortion: data.duressExtortion !== false,
      auditVerification: data.auditVerification ?? "Daily Cash Balance Reconciliation",
      wcClass:      data.wcClass      ?? "",
      wcPayroll:    data.wcPayroll    ?? "",
      wcOccupations: Array.isArray(data.wcOccupations) && data.wcOccupations.length > 0
        ? data.wcOccupations.map((row) => normalizeWcOccupation(row))
        : [blankWcOccupation()],
      hasWc:        data.hasWc        ?? false,
      hasUmbrella:  data.hasUmbrella  ?? false,
      employersLiability: data.employersLiability ?? false,
      raceClause:   data.raceClause   !== false,
      cyberClause:  data.cyberClause  !== false,
      classificationClause: data.classificationClause !== false,
      pairsSetsClause: data.pairsSetsClause !== false,
      concealedDamage: data.concealedDamage !== false,
      brandProtection: data.brandProtection !== false,
      gpCopayment:  data.gpCopayment  ?? "Nil (100% Cashless Panel Direct Billing)",
      spAnnualLimit: data.spAnnualLimit ?? `${currencySymbol} 2,500 per Member / Year`,
      preExistingWaiver: data.preExistingWaiver ?? "Fully Waived (Immediate Inception Coverage)",
      geographicScope: data.geographicScope ?? "Domestic / Peninsular & East Malaysia Only",
      inpatientDeductible: data.inpatientDeductible ?? "Nil (Full Cashless Guarantee of Payment - GL)",
      emergencyOutpatientAccident: data.emergencyOutpatientAccident ?? `Covered Up to ${currencySymbol} 3,500 per Accident`,
      cashlessTpa:  data.cashlessTpa  !== false,
      dentalRider:  data.dentalRider  !== false,
      opticalRider: data.opticalRider !== false,
      maternityRider: Boolean(data.maternityRider),
      roomBoardWaiver: data.roomBoardWaiver !== false,
      emergencyEvacuation: data.emergencyEvacuation !== false,
      claimsHistory:data.claimsHistory?? (commercialFamily === "healthcare" ? "None in 3 years" : "None in 5 years"),
      claimsDetails:data.claimsDetails?? "",
    });
  }, [data, commercialFamily, currencySymbol, isMedMal, isPI, isDO, isMoney, isCredit]);
  const upd = (k, v) => {
    const n = { ...form, [k]: v };
    if (k === "glLimit" && (!form.aggregateLimit || form.aggregateLimit === form.glLimit)) {
      n.aggregateLimit = v;
    }
    setForm(n);
    onChange(n);
    if (errors[k]) {
      setErrors?.((prev) => ({ ...prev, [k]: "" }));
    }
  };
  const safeWc = safeArray(form.wcOccupations);
  const wcRows = safeWc.length > 0 ? safeWc : [blankWcOccupation()];
  const updateWcRows = (rows) => {
    const normalized = rows.length > 0 ? rows.map((row) => normalizeWcOccupation(row)) : [blankWcOccupation()];
    upd("wcOccupations", normalized);
  };
  const updateWcRow = (id, key, value) => {
    updateWcRows(wcRows.map((row) => (row.id === id ? { ...row, [key]: value } : row)));
  };
  const addWcRow = () => {
    if (wcRows.length >= 10) return;
    updateWcRows([...wcRows, blankWcOccupation()]);
  };
  const removeWcRow = (id) => {
    if (wcRows.length <= 1) return;
    updateWcRows(wcRows.filter((row) => row.id !== id));
  };
  const wcTotals = useMemo(() => wcRows.reduce((totals, row) => {
    totals.wageroll += Number(row.wageroll || 0);
    totals.premium += Number(row.premium || 0);
    return totals;
  }, { wageroll: 0, premium: 0 }), [wcRows]);
  const wcTitle = isMyRegion ? "Employer's Liability / SOCSO" : "Workers Compensation";
  const wcSubtitle = isMyRegion ? "Covers employer liability and SOCSO contributions" : null;
  return (
    <div className="flex flex-col gap-4 px-6 pt-4 pb-24">
      <SectionCard
        icon={isMedMal ? <Stethoscope size={14} /> : isPI ? <Briefcase size={14} /> : isDO ? <UsersFour size={14} /> : isMoney ? <LockSimple size={14} /> : isCredit ? <ShieldCheck size={14} /> : commercialFamily === "marine" ? <Anchor size={14} /> : <Shield size={14} />}
        title={
          isMedMal
            ? "Medical Malpractice Indemnity Limits & Claims-Made Terms"
            : isPI
            ? "Professional Indemnity Limits & Claims-Made Terms"
            : isDO
            ? "Directors & Officers Management Indemnity Limits & Claims-Made Terms"
            : isMoney
            ? "Money Insurance Terms, Discovery Basis & Deductible"
            : isCredit
            ? "Trade Credit Terms, Retention & Warranties"
            : commercialFamily === "marine"
            ? "Marine Cargo Accumulation & Transit Limits"
            : commercialFamily === "engineering"
            ? "Contract Works Third Party Liability & Site Clauses"
            : commercialFamily === "bonds"
            ? "Surety Indemnity Terms & Guarantees"
            : commercialFamily === "healthcare"
            ? "Healthcare Clinical Riders & Deductibles"
            : commercialFamily === "workforce"
            ? "Employer's Statutory Liability & Extensions"
            : "General Liability Limits & Coverage Trigger"
        }
        subtitle={
          isMedMal
            ? "Clinical negligence indemnity, Any One Claim (AOC) limit, aggregate exposure, and retroactive date"
            : isPI
            ? "Civil liability defense, Any One Claim (AOC) indemnity, aggregate limit, and retroactive inception"
            : isDO
            ? "Side A individual indemnity, Side B company reimbursement, Side C securities entity cover, aggregate limits, and retroactive date"
            : isMoney
            ? "Discovery window, territorial transit scope, daily audit warranties, and deductible"
            : isCredit
            ? "Default trigger terms, Non-Qualifying Loss (NQL) threshold, Annual Aggregate Deductible (AAD), and collection warranties"
            : commercialFamily === "marine"
            ? "Conveyance accumulation limits, consignment deductibles, and voyage trading scope"
            : commercialFamily === "engineering"
            ? "Third party bodily injury and property damage at project site"
            : commercialFamily === "bonds"
            ? "Surety bond recourse terms and principal counter-guarantees"
            : commercialFamily === "healthcare"
            ? "Clinical riders, outpatient options, and disability deductibles"
            : commercialFamily === "workforce"
            ? "Statutory limits, common law liability, and legal defense costs"
            : "Occurrence limits, aggregate limits, and claims triggers"
        }
      >
        {isMedMal ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              required
              name="glLimit"
              label="Any One Claim (AOC) Indemnity Limit *"
              value={form.glLimit}
              onChange={(v) => upd("glLimit", v)}
              options={glOptions}
              placeholder="Select AOC limit"
              error={errors.glLimit}
              hint="Maximum clinical negligence & legal defense indemnity per patient claim"
            />
            <Dropdown
              name="aggregateLimit"
              label="Aggregate Limit in Period of Insurance (AGG)"
              value={form.aggregateLimit}
              onChange={(v) => upd("aggregateLimit", v)}
              options={glOptions}
              placeholder="Select aggregate limit"
              hint="Total cumulative indemnity across all patient malpractice claims in the policy year"
            />
            <Dropdown
              name="coverageTrigger"
              label="Coverage Trigger Basis"
              value={form.coverageTrigger || "claims_made"}
              onChange={(v) => upd("coverageTrigger", v)}
              options={[
                { value: "claims_made", label: "Claims-Made Basis (Mandatory for MedMal)" },
              ]}
              placeholder="Claims-Made Basis"
              hint="Claims must be made and notified to insurers during the active policy period"
            />
            <Field
              required
              name="retroactiveDate"
              label="Retroactive Date *"
              type="date"
              value={form.retroactiveDate}
              onChange={(v) => upd("retroactiveDate", v)}
              hint="Only clinical acts committed on or after this retroactive date are indemnified"
            />
            <Dropdown
              name="deductible"
              label="Deductible / Excess (Each & Every Claim)"
              value={form.deductible || "2500"}
              onChange={(v) => upd("deductible", v)}
              options={[
                { value: "0", label: "Nil (Zero Excess)" },
                { value: "1000", label: formatCurrencyCompact(1000, currencySymbol) },
                { value: "2500", label: formatCurrencyCompact(2500, currencySymbol) },
                { value: "5000", label: formatCurrencyCompact(5000, currencySymbol) },
                { value: "10000", label: formatCurrencyCompact(10000, currencySymbol) },
              ]}
              placeholder="Select deductible"
              hint="Amount payable by insured practitioner/clinic per claim before insurance response"
            />
            <Dropdown
              name="extendedReportingPeriod"
              label="Extended Reporting Period (ERP / Run-Off)"
              value={form.extendedReportingPeriod || "12 Months Extended Reporting"}
              onChange={(v) => upd("extendedReportingPeriod", v)}
              options={[
                "12 Months Extended Reporting",
                "24 Months Extended Reporting",
                "36 Months Extended Reporting",
                "60 Months Extended Reporting",
                "Unlimited Run-Off (Permanent Retirement)",
              ]}
              placeholder="Select ERP term"
              hint="Run-off reporting cover following retirement, practice closure, or non-renewal"
            />
            <Dropdown
              name="jurisdiction"
              label="Territorial & Jurisdiction Scope"
              value={form.jurisdiction || "Domestic"}
              onChange={(v) => upd("jurisdiction", v)}
              options={[
                { value: "Domestic", label: "Domestic & Principal Territory Only" },
                { value: "Commonwealth", label: "Commonwealth / Regional Coverage" },
                { value: "Worldwide_Ex_US", label: "Worldwide (Excluding USA / Canada)" },
                { value: "Worldwide", label: "Worldwide (Unrestricted)" },
              ]}
              placeholder="Select jurisdiction"
              hint="Applicable law and courts governing medical malpractice claims"
            />
            <div className="flex items-center gap-2 pt-4">
              <Toggle checked={form.hasUmbrella} onChange={(v) => upd("hasUmbrella", v)} />
              <span className="text-xs text-muted-foreground">Add Medical Umbrella / Excess Indemnity Layer?</span>
            </div>
            {form.hasUmbrella && (
              <Dropdown name="umbrellaLimit" label="Umbrella Limit" value={form.umbrellaLimit} onChange={(v) => upd("umbrellaLimit", v)} options={umbrellaOptions} placeholder="Select" />
            )}
          </div>
        ) : isPI ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              required
              name="glLimit"
              label="Any One Claim (AOC) Limit of Indemnity *"
              value={form.glLimit}
              onChange={(v) => upd("glLimit", v)}
              options={glOptions}
              placeholder="Select AOC limit"
              error={errors.glLimit}
              hint="Maximum civil liability & defense compensation payable per single claim"
            />
            <Dropdown
              name="aggregateLimit"
              label="Aggregate Limit in Period of Insurance (AGG)"
              value={form.aggregateLimit}
              onChange={(v) => upd("aggregateLimit", v)}
              options={glOptions}
              placeholder="Select aggregate limit"
              hint="Total cumulative indemnity across all client claims during the annual policy period"
            />
            <Dropdown
              name="coverageTrigger"
              label="Coverage Trigger Basis"
              value={form.coverageTrigger || "claims_made"}
              onChange={(v) => upd("coverageTrigger", v)}
              options={[
                { value: "claims_made", label: "Claims-Made Basis (Standard for Professional Indemnity)" },
              ]}
              placeholder="Claims-Made Basis"
              hint="Claims must be made against the insured and notified to insurers during the active policy period"
            />
            <Field
              required
              name="retroactiveDate"
              label="Retroactive Date *"
              type="date"
              value={form.retroactiveDate}
              onChange={(v) => upd("retroactiveDate", v)}
              hint="Only wrongful acts, errors, or omissions committed on or after this date are covered"
            />
            <Dropdown
              name="deductible"
              label="Deductible / Excess (Each & Every Claim)"
              value={form.deductible || "2500"}
              onChange={(v) => upd("deductible", v)}
              options={[
                { value: "0", label: "Nil (Zero Excess)" },
                { value: "1000", label: formatCurrencyCompact(1000, currencySymbol) },
                { value: "2500", label: formatCurrencyCompact(2500, currencySymbol) },
                { value: "5000", label: formatCurrencyCompact(5000, currencySymbol) },
                { value: "10000", label: formatCurrencyCompact(10000, currencySymbol) },
                { value: "25000", label: formatCurrencyCompact(25000, currencySymbol) },
              ]}
              placeholder="Select deductible"
              hint="Amount payable by insured practice per claim before policy response"
            />
            <Dropdown
              name="extendedReportingPeriod"
              label="Extended Reporting Period (ERP / Run-Off)"
              value={form.extendedReportingPeriod || "12 Months Extended Reporting"}
              onChange={(v) => upd("extendedReportingPeriod", v)}
              options={[
                "12 Months Extended Reporting",
                "24 Months Extended Reporting",
                "36 Months Extended Reporting",
                "60 Months Extended Reporting",
                "Unlimited Run-Off (Practice Dissolution)",
              ]}
              placeholder="Select ERP term"
              hint="Post-policy notification window following firm retirement, merger, or dissolution"
            />
            <Dropdown
              name="jurisdiction"
              label="Territorial & Jurisdiction Scope"
              value={form.jurisdiction || "Domestic"}
              onChange={(v) => upd("jurisdiction", v)}
              options={[
                { value: "Domestic", label: "Domestic & Principal Territory Only" },
                { value: "Commonwealth", label: "Commonwealth / Regional Coverage" },
                { value: "Worldwide_Ex_US", label: "Worldwide (Excluding USA / Canada)" },
                { value: "Worldwide", label: "Worldwide (Unrestricted)" },
              ]}
              placeholder="Select jurisdiction"
              hint="Legal jurisdiction governing professional services and client litigation"
            />
            <div className="flex items-center gap-2 pt-4">
              <Toggle checked={form.hasUmbrella} onChange={(v) => upd("hasUmbrella", v)} />
              <span className="text-xs text-muted-foreground">Add Commercial Excess Layer / Professional Umbrella?</span>
            </div>
            {form.hasUmbrella && (
              <Dropdown name="umbrellaLimit" label="Umbrella Limit" value={form.umbrellaLimit} onChange={(v) => upd("umbrellaLimit", v)} options={umbrellaOptions} placeholder="Select" />
            )}
          </div>
        ) : isDO ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              required
              name="glLimit"
              label="Any One Claim (AOC) / Each Wrongful Act Limit *"
              value={form.glLimit}
              onChange={(v) => upd("glLimit", v)}
              options={glOptions}
              placeholder="Select AOC limit"
              error={errors.glLimit}
              hint="Maximum management liability & legal defense indemnity per wrongful act claim"
            />
            <Dropdown
              name="aggregateLimit"
              label="Aggregate Limit in Period of Insurance (AGG)"
              value={form.aggregateLimit}
              onChange={(v) => upd("aggregateLimit", v)}
              options={glOptions}
              placeholder="Select aggregate limit"
              hint="Total cumulative indemnity across all executive claims during the annual policy period"
            />
            <Dropdown
              name="coverageTrigger"
              label="Coverage Trigger Basis"
              value={form.coverageTrigger || "claims_made"}
              onChange={(v) => upd("coverageTrigger", v)}
              options={[
                { value: "claims_made", label: "Claims-Made Basis (Standard for Directors & Officers)" },
              ]}
              placeholder="Claims-Made Basis"
              hint="Claims must be made against directors/officers and notified to insurers during the active policy period"
            />
            <Field
              required
              name="retroactiveDate"
              label="Retroactive Date *"
              type="date"
              value={form.retroactiveDate}
              onChange={(v) => upd("retroactiveDate", v)}
              hint="Only wrongful acts, management decisions, or governance breaches on or after this date are covered"
            />
            <Dropdown
              name="deductible"
              label="Corporate Retention / Excess (Side B & Side C)"
              value={form.deductible || "2500"}
              onChange={(v) => upd("deductible", v)}
              options={[
                { value: "0", label: "Nil (Zero Excess)" },
                { value: "1000", label: formatCurrencyCompact(1000, currencySymbol) },
                { value: "2500", label: formatCurrencyCompact(2500, currencySymbol) },
                { value: "5000", label: formatCurrencyCompact(5000, currencySymbol) },
                { value: "10000", label: formatCurrencyCompact(10000, currencySymbol) },
                { value: "25000", label: formatCurrencyCompact(25000, currencySymbol) },
                { value: "50000", label: formatCurrencyCompact(50000, currencySymbol) },
              ]}
              placeholder="Select retention"
              hint="Retention payable by corporation per claim for Side B reimbursement and Side C entity claims (Side A is Nil excess)"
            />
            <Dropdown
              name="extendedReportingPeriod"
              label="Extended Reporting Period (ERP / Run-Off)"
              value={form.extendedReportingPeriod || "12 Months Extended Reporting"}
              onChange={(v) => upd("extendedReportingPeriod", v)}
              options={[
                "12 Months Extended Reporting",
                "24 Months Extended Reporting",
                "36 Months Extended Reporting",
                "60 Months Extended Reporting",
                "72 Months Run-Off (Merger / Takeover)",
              ]}
              placeholder="Select ERP term"
              hint="Post-policy notification window following board retirement, corporate merger, acquisition, or liquidation"
            />
            <Dropdown
              name="jurisdiction"
              label="Territorial & Jurisdiction Scope"
              value={form.jurisdiction || "Domestic"}
              onChange={(v) => upd("jurisdiction", v)}
              options={[
                { value: "Domestic", label: "Domestic & Principal Territory Only" },
                { value: "Commonwealth", label: "Commonwealth / Regional Coverage" },
                { value: "Worldwide_Ex_US", label: "Worldwide (Excluding USA / Canada)" },
                { value: "Worldwide", label: "Worldwide (Including USA / Canada)" },
              ]}
              placeholder="Select jurisdiction"
              hint="Legal jurisdiction governing executive decisions, shareholder disputes, and regulatory oversight"
            />
            <div className="flex items-center gap-2 pt-4">
              <Toggle checked={form.hasUmbrella} onChange={(v) => upd("hasUmbrella", v)} />
              <span className="text-xs text-muted-foreground">Add Commercial Excess Layer / Management Umbrella?</span>
            </div>
            {form.hasUmbrella && (
              <Dropdown name="umbrellaLimit" label="Umbrella Limit" value={form.umbrellaLimit} onChange={(v) => upd("umbrellaLimit", v)} options={umbrellaOptions} placeholder="Select" />
            )}
          </div>
        ) : isMoney ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              name="deductible"
              label="Policy Deductible / Excess (Each & Every Loss) *"
              value={form.deductible || "250"}
              onChange={(v) => upd("deductible", v)}
              options={[
                { value: "0", label: "Nil (Zero Excess)" },
                { value: "250", label: formatCurrencyCompact(250, currencySymbol) },
                { value: "500", label: formatCurrencyCompact(500, currencySymbol) },
                { value: "1000", label: formatCurrencyCompact(1000, currencySymbol) },
                { value: "2500", label: formatCurrencyCompact(2500, currencySymbol) },
                { value: "5000", label: formatCurrencyCompact(5000, currencySymbol) },
              ]}
              placeholder="Select deductible"
              hint="Deductible payable by insured per theft/robbery incident before policy responds"
            />
            <Dropdown
              name="coverageTrigger"
              label="Discovery Window / Notice Period"
              value={form.coverageTrigger || "losses_discovered_7d"}
              onChange={(v) => upd("coverageTrigger", v)}
              options={[
                { value: "losses_discovered_7d", label: "Losses Discovered within 7 Business Days" },
                { value: "losses_discovered_14d", label: "Losses Discovered within 14 Business Days" },
                { value: "losses_discovered_30d", label: "Losses Discovered within 30 Business Days" },
                { value: "standard_occurrence", label: "Occurrence Basis (Standard Policy Terms)" },
              ]}
              placeholder="Select discovery period"
              hint="Period within which cash loss must be discovered and formally reported to insurers"
            />
            <Dropdown
              name="jurisdiction"
              label="Territorial Scope & Transit Transit Area"
              value={form.jurisdiction || "Domestic"}
              onChange={(v) => upd("jurisdiction", v)}
              options={[
                { value: "Domestic", label: "Domestic / Principal National Territory Only" },
                { value: "State_Municipal", label: "Designated State / Metropolitan Territory Only" },
                { value: "Cross_Border", label: "Cross-Border Transit (e.g. MY-SG Causeway / Regional)" },
              ]}
              placeholder="Select territorial scope"
              hint="Geographic boundaries governing valid transit routes and premises"
            />
            <Dropdown
              name="auditVerification"
              label="Audit & Reconciliation Frequency"
              value={form.auditVerification || "Daily Cash Balance Reconciliation"}
              onChange={(v) => upd("auditVerification", v)}
              options={[
                "Daily Cash Balance Reconciliation",
                "Weekly Management Audit",
                "Monthly Formal External / Internal Audit",
              ]}
              placeholder="Select audit frequency"
              hint="Frequency of physical cash register count and ledger reconciliation"
            />
          </div>
        ) : isCredit ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              name="deductible"
              label="Annual Aggregate Deductible (AAD) *"
              value={form.deductible || (region === "IN" ? "150000" : "25000")}
              onChange={(v) => {
                upd("deductible", v);
                upd("annualAggregateDeductible", v);
              }}
              options={[
                { value: "0", label: "Nil (First-Dollar Response)" },
                { value: region === "IN" ? "50000" : "10000", label: formatCurrencyCompact(region === "IN" ? 50000 : 10000, currencySymbol) },
                { value: region === "IN" ? "150000" : "25000", label: formatCurrencyCompact(region === "IN" ? 150000 : 25000, currencySymbol) + " (Market Standard)" },
                { value: region === "IN" ? "300000" : "50000", label: formatCurrencyCompact(region === "IN" ? 300000 : 50000, currencySymbol) },
                { value: region === "IN" ? "600000" : "100000", label: formatCurrencyCompact(region === "IN" ? 600000 : 100000, currencySymbol) },
              ]}
              placeholder="Select AAD"
              hint="Cumulative first-loss deductible retained by policyholder each annual policy year"
            />
            <Dropdown
              name="nqlThreshold"
              label="Non-Qualifying Loss (NQL) Floor *"
              value={form.nqlThreshold || (region === "IN" ? "25000" : "5000")}
              onChange={(v) => upd("nqlThreshold", v)}
              options={[
                { value: "0", label: "Nil (All Valid Debt Claims)" },
                { value: region === "IN" ? "15000" : "2500", label: formatCurrencyCompact(region === "IN" ? 15000 : 2500, currencySymbol) },
                { value: region === "IN" ? "25000" : "5000", label: formatCurrencyCompact(region === "IN" ? 25000 : 5000, currencySymbol) + " (Standard Floor)" },
                { value: region === "IN" ? "50000" : "10000", label: formatCurrencyCompact(region === "IN" ? 50000 : 10000, currencySymbol) },
                { value: region === "IN" ? "100000" : "25000", label: formatCurrencyCompact(region === "IN" ? 100000 : 25000, currencySymbol) },
              ]}
              placeholder="Select NQL floor"
              hint="Individual losses under this amount are excluded from claim settlement to avoid small debt administrative friction"
            />
            <Dropdown
              name="coverageTrigger"
              label="Indemnity Trigger Basis *"
              value={form.coverageTrigger || "insolvency_protracted_default"}
              onChange={(v) => upd("coverageTrigger", v)}
              options={[
                { value: "insolvency_protracted_default", label: "Commercial Insolvency & Protracted Default (Standard Comprehensive)" },
                { value: "insolvency_only", label: "Commercial Insolvency & Liquidation Only (Bankruptcy Only)" },
                { value: "comprehensive_political", label: "Insolvency, Protracted Default & Political Risk (Global / Export)" },
              ]}
              placeholder="Select trigger basis"
              hint="Legal condition triggering insurance compensation on delinquent accounts receivable"
            />
            <Dropdown
              name="jurisdiction"
              label="Territorial Scope & Debt Collection Jurisdiction"
              value={form.jurisdiction || "Domestic"}
              onChange={(v) => upd("jurisdiction", v)}
              options={[
                { value: "Domestic", label: "Domestic Market Only (Principal Country)" },
                { value: "Regional_ASEAN", label: "Regional / ASEAN Cross-Border Trading" },
                { value: "Global_Ex_Sanctions", label: "Worldwide / Global (Excluding Sanctioned Countries)" },
              ]}
              placeholder="Select territorial scope"
              hint="Jurisdictional boundary for eligible buyers, legal proceedings, and debt recovery"
            />
          </div>
        ) : commercialFamily === "marine" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              name="glLimit"
              label="Accumulation Limit Any One Location (AOL)"
              value={form.glLimit}
              onChange={(v) => upd("glLimit", v)}
              options={["500000", "1000000", "2000000", "3000000", "5000000", "10000000"]}
              placeholder="Select accumulation limit"
              hint="Maximum exposure accumulation at any single port, quay, or warehouse"
            />
            <Dropdown
              name="aggregateLimit"
              label="Deductible / Excess per Consignment"
              value={form.aggregateLimit}
              onChange={(v) => upd("aggregateLimit", v)}
              options={["1000", "2500", "5000", "10000", "25000"]}
              placeholder="Select deductible"
              hint="Policy deductible applicable to each and every transit loss"
            />
            <Dropdown
              name="coverageTrigger"
              label="Transit Coverage Basis"
              value={form.coverageTrigger || "warehouse_to_warehouse"}
              onChange={(v) => upd("coverageTrigger", v)}
              options={[
                { value: "warehouse_to_warehouse", label: "Warehouse to Warehouse (ICC Transit Clause)" },
                { value: "port_to_port", label: "Port to Port (Discharge to Discharge)" },
              ]}
              placeholder="Select transit basis"
            />
            <Dropdown
              name="jurisdiction"
              label="Geographic Scope & Trading Warranties"
              value={form.jurisdiction || "Worldwide_Ex_Sanctions"}
              onChange={(v) => upd("jurisdiction", v)}
              options={[
                { value: "Worldwide_Ex_Sanctions", label: "Worldwide (Excluding Sanctioned Countries)" },
                { value: "Domestic", label: "Domestic Waters & Inland Road Only" },
                { value: "Asean_Regional", label: "ASEAN / Regional Asia-Pacific Only" },
                { value: "Worldwide", label: "Worldwide (Unrestricted)" },
              ]}
              placeholder="Select geographic scope"
            />
          </div>
        ) : commercialFamily === "healthcare" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              name="gpCopayment"
              label="Outpatient GP Co-Payment (per Visit)"
              value={form.gpCopayment}
              onChange={(v) => upd("gpCopayment", v)}
              options={[
                "Nil (100% Cashless Panel Direct Billing)",
                `${currencySymbol} 10.00 Co-Payment per Visit`,
                `${currencySymbol} 15.00 Co-Payment per Visit`,
                `${currencySymbol} 20.00 Co-Payment per Visit`,
                "10% Co-Insurance per Consultation",
                "20% Co-Insurance per Consultation",
              ]}
              placeholder="Select GP co-payment"
              hint="Employee co-payment at panel general practitioner clinics"
            />
            <Dropdown
              name="spAnnualLimit"
              label="Outpatient Specialist (SP) Annual Limit"
              value={form.spAnnualLimit}
              onChange={(v) => upd("spAnnualLimit", v)}
              options={[
                `${currencySymbol} 1,500 per Member / Year`,
                `${currencySymbol} 2,500 per Member / Year`,
                `${currencySymbol} 3,500 per Member / Year`,
                `${currencySymbol} 5,000 per Member / Year`,
                "As Incurred within Overall Annual Limit",
              ]}
              placeholder="Select specialist limit"
              hint="Maximum outpatient specialist consultation & diagnostic allowance"
            />
            <Dropdown
              name="preExistingWaiver"
              label="Pre-Existing Conditions Waiting Period"
              value={form.preExistingWaiver}
              onChange={(v) => upd("preExistingWaiver", v)}
              options={[
                "Fully Waived (Immediate Inception Coverage)",
                "Waived for Continuous Renewal / Takeover",
                "Standard 12 Months Waiting Period",
              ]}
              placeholder="Select waiting period terms"
              hint="Underwriting concession for pre-existing illness coverage"
            />
            <Dropdown
              name="geographicScope"
              label="Geographic Medical Scope & Network"
              value={form.geographicScope}
              onChange={(v) => upd("geographicScope", v)}
              options={[
                "Domestic / Peninsular & East Malaysia Only",
                "ASEAN Regional (Malaysia, Singapore, Brunei, Thailand)",
                "Worldwide Excluding USA / Canada",
                "Worldwide Unrestricted (Global Health)",
              ]}
              placeholder="Select geographic scope"
              hint="Territorial boundary for emergency and inpatient treatments"
            />
            <Dropdown
              name="inpatientDeductible"
              label="Hospital Room & Board Upgrade Deductible"
              value={form.inpatientDeductible}
              onChange={(v) => upd("inpatientDeductible", v)}
              options={[
                "Nil (Full Cashless Guarantee of Payment - GL)",
                `${currencySymbol} 50.00 per Disability`,
                `${currencySymbol} 100.00 per Disability`,
                "10% Excess on Inpatient Hospitalization",
              ]}
              placeholder="Select hospital deductible"
              hint="Deductible applied to inpatient hospital admissions"
            />
            <Dropdown
              name="emergencyOutpatientAccident"
              label="Emergency Outpatient Accidental Treatment"
              value={form.emergencyOutpatientAccident}
              onChange={(v) => upd("emergencyOutpatientAccident", v)}
              options={[
                `Covered Up to ${currencySymbol} 2,000 per Accident`,
                `Covered Up to ${currencySymbol} 3,500 per Accident`,
                `Covered Up to ${currencySymbol} 5,000 per Accident`,
                "Covered As Incurred (Full Actual Expense)",
              ]}
              placeholder="Select emergency accidental cover"
              hint="Outpatient treatment for accidental injuries within 24 hours"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Dropdown
              required={commercialFamily === "liability"}
              name="glLimit"
              label={
                commercialFamily === "workforce"
                  ? "Common Law Limit per Occurrence (AOO)"
                  : commercialFamily === "bonds"
                  ? "Surety Indemnity Limit per Demand (AOO)"
                  : "Occurrence Limit (AOO)"
              }
              value={form.glLimit}
              onChange={(v) => upd("glLimit", v)}
              options={glOptions}
              placeholder="Select limit"
              error={errors.glLimit}
              hint={
                commercialFamily === "workforce"
                  ? "Maximum Common Law negligence indemnity per incident"
                  : commercialFamily === "bonds"
                  ? "Maximum bond call indemnity per written demand"
                  : undefined
              }
            />
            <Dropdown
              name="aggregateLimit"
              label={
                commercialFamily === "workforce"
                  ? "Common Law Limit in Aggregate (AGG)"
                  : commercialFamily === "bonds"
                  ? "Surety Guarantee Aggregate Exposure (AGG)"
                  : "Aggregate Limit (AGG)"
              }
              value={form.aggregateLimit}
              onChange={(v) => upd("aggregateLimit", v)}
              options={glOptions}
              placeholder="Select aggregate limit"
              hint={
                commercialFamily === "workforce"
                  ? "Maximum Common Law indemnity across entire policy period"
                  : commercialFamily === "bonds"
                  ? "Total cumulative surety guarantee exposure limit"
                  : undefined
              }
            />
            <Dropdown
              name="coverageTrigger"
              label="Coverage Trigger"
              value={form.coverageTrigger}
              onChange={(v) => upd("coverageTrigger", v)}
              options={[
                { value: "occurrence", label: "Occurrence Basis (Standard Peril Trigger)" },
                { value: "claims_made", label: "Claims-Made Basis (Retroactive Date Required)" },
              ]}
              placeholder="Select trigger"
            />
            <Dropdown
              name="jurisdiction"
              label="Territorial & Jurisdiction Limit"
              value={form.jurisdiction}
              onChange={(v) => upd("jurisdiction", v)}
              options={[
                { value: "Domestic", label: "Domestic & Principal Territory Only" },
                { value: "Commonwealth", label: "Commonwealth / Regional Coverage" },
                { value: "Worldwide_Ex_US", label: "Worldwide (Excluding USA / Canada)" },
                { value: "Worldwide", label: "Worldwide (Including USA / Canada)" },
              ]}
              placeholder="Select jurisdiction"
            />
            {form.coverageTrigger === "claims_made" && (
              <Field
                name="retroactiveDate"
                label="Retroactive Date"
                type="date"
                value={form.retroactiveDate}
                onChange={(v) => upd("retroactiveDate", v)}
                hint="Claims arising from events before this date are excluded"
              />
            )}
            <div className="flex items-center gap-2 pt-4">
              <Toggle checked={form.hasUmbrella} onChange={(v) => upd("hasUmbrella", v)} />
              <span className="text-xs text-muted-foreground">Add Umbrella / Excess Liability?</span>
            </div>
            {form.hasUmbrella && (
              <Dropdown name="umbrellaLimit" label="Umbrella Limit" value={form.umbrellaLimit} onChange={(v) => upd("umbrellaLimit", v)} options={umbrellaOptions} placeholder="Select" />
            )}
          </div>
        )}
      </SectionCard>
      {commercialFamily === "marine" ? (
        <SectionCard icon={<ShieldCheck size={14} />} title="Institute Clauses & Transit Warranty Extensions" subtitle="International Institute cargo clauses, radioactive exclusion, and transit warranties">
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Institute Cargo Clauses & War/Strikes Active
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Standard London Institute Cargo Clauses (A/B/C) and Institute War & Strikes terms apply.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Clauses Active</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Institute Radioactive Contamination Exclusion (RACE)</span>
                  <Toggle checked={form.raceClause !== false} onChange={(v) => upd("raceClause", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Standard international exclusion of ionizing radiation and nuclear risks.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Institute Cyber Attack Exclusion (CL 380)</span>
                  <Toggle checked={form.cyberClause !== false} onChange={(v) => upd("cyberClause", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Excludes direct loss from malicious cyber attacks against navigation or cargo operations.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Institute Classification Clause</span>
                  <Toggle checked={form.classificationClause !== false} onChange={(v) => upd("classificationClause", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Ocean vessels must be classed by an approved IACS classification society and &le; 25 years of age.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Pairs & Sets Clause</span>
                  <Toggle checked={form.pairsSetsClause !== false} onChange={(v) => upd("pairsSetsClause", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Loss or damage to part of a pair or set is settled in proportion to value without total loss settlement.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Concealed Damage / De-vanning Notice (14 Days)</span>
                  <Toggle checked={form.concealedDamage !== false} onChange={(v) => upd("concealedDamage", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Allows 14 days after container de-vanning / unpacking to inspect and report concealed damage.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Brand & Label Protection Clause</span>
                  <Toggle checked={form.brandProtection !== false} onChange={(v) => upd("brandProtection", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Insured may surrender damaged branded goods or remove labels before insurer salvage sales.</span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : commercialFamily === "healthcare" ? (
        <SectionCard
          icon={<Heartbeat size={14} />}
          title="Clinical Riders & Cashless TPA Benefit Extensions"
          subtitle="Electronic TPA medical card, dental, optical, maternity, and emergency evacuation riders"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Cashless TPA Panel Clinic & Hospital Direct Billing Active
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Direct billing guarantee letter (GL) issued to 250+ private hospitals and 3,000+ panel GP clinics nationwide.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Cashless TPA Linked</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Outpatient Dental Rider</span>
                  <Toggle checked={form.dentalRider !== false} onChange={(v) => upd("dentalRider", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Routine consultation, scaling, polishing, fillings, root canal therapy, and emergency extractions.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Optical & Vision Care Rider</span>
                  <Toggle checked={form.opticalRider !== false} onChange={(v) => upd("opticalRider", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Annual allowance for prescription spectacle lenses, frames, contact lenses, and eye refraction exams.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Maternity & Obstetric Complications</span>
                  <Toggle checked={Boolean(form.maternityRider)} onChange={(v) => upd("maternityRider", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Normal delivery, caesarean sections, pre-natal ultrasound scans, and acute gestational complications.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Inpatient Room & Board Upgrade Waiver</span>
                  <Toggle checked={form.roomBoardWaiver !== false} onChange={(v) => upd("roomBoardWaiver", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Waives the standard 20% co-insurance penalty when an employee is upgraded to a superior hospital room.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card md:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">24/7 International Medical Evacuation & Repatriation</span>
                  <Toggle checked={form.emergencyEvacuation !== false} onChange={(v) => upd("emergencyEvacuation", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Emergency air ambulance transfer to nearest center of medical excellence and repatriation of mortal remains.
                </span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : commercialFamily === "workforce" ? (
        <SectionCard icon={<Users size={14} />} title="Workforce Statutory Schedule Linked" subtitle="Full staff headcount and wage roll schedule configured in Staff & Wage Roll step">
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Itemized Occupation Risk Tiers Linked
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Statutory acts (FWCS / SKHPPA / SOCSO), wage roll rating, and occupation tiers are active from Step 3.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Schedule Linked</span>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-sm border border-border px-3 py-2.5 bg-card">
              <Toggle checked={form.employersLiability !== false} onChange={(v) => upd("employersLiability", v)} />
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-foreground">Employer's Liability (EL) Extension</p>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${form.employersLiability !== false ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-muted text-muted-foreground border border-border"}`}>
                    {form.employersLiability !== false ? "Common Law Active" : "Statutory Only"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {form.employersLiability !== false
                    ? `Extends policy beyond statutory acts (WCA/FWCS) to indemnify against Common Law negligence lawsuits up to the ${currencySymbol} ${formatCurrencyCompact(parseDisplayAmount(form.glLimit || 2000000) || 2000000, "")} AOO limit.`
                    : "Disabled: Coverage is strictly limited to statutory compensation schedules without Common Law legal defense."}
                </p>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : commercialFamily === "bonds" ? (
        <SectionCard icon={<ShieldCheck size={14} />} title="Surety Counter-Indemnity & Recourse Provisions" subtitle="Legal recourse terms, director guarantees, and forfeiture notice provisions">
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Counter-Indemnity Agreement Linked
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Principal contractor and directors are legally bound to reimburse guarantor in full upon bond execution.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Indemnity Active</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <span className="text-muted-foreground font-medium block">Claim / Forfeiture Notice Period</span>
                <span className="text-foreground font-semibold mt-0.5 block">30 Days Upon Written Demand from Obligee</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <span className="text-muted-foreground font-medium block">Subrogation & Recovery Rights</span>
                <span className="text-foreground font-semibold mt-0.5 block">100% Unconditional Principal Recourse</span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : commercialFamily === "engineering" ? (
        <SectionCard icon={<ShieldCheck size={14} />} title={`${isEar ? "EAR" : "CAR"} Section II Project Site & Engineering Endorsements`} subtitle={`Specialized ${isEar ? "erection & installation" : "construction"} liability, cross-liability, and surrounding property clauses`}>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Cross-Liability & Mutual Indemnity Active
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Principal, Main Contractor, and Subcontractors are covered as separate insured parties under Section II Third Party Liability.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Clause Active</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Vibration, Weakening & Removal of Support</span>
                  <Toggle checked={form.vibrationSupport !== false} onChange={(v) => upd("vibrationSupport", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Protects against damage to adjacent structures arising from piling, shoring, and excavation.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Underground Services, Cables & Pipes</span>
                  <Toggle checked={form.undergroundServices !== false} onChange={(v) => upd("undergroundServices", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Indemnity for accidental damage to existing gas lines, water pipes, and power cables.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Principal's Existing & Surrounding Property</span>
                  <Toggle checked={form.surroundingProperty !== false} onChange={(v) => upd("surroundingProperty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Extends Section II to cover employer's pre-existing buildings situated on or adjacent to site.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">{isEar ? "Erection Plant & Machinery (CPM / EPM)" : "Contractor's Plant & Machinery (CPM)"}</span>
                  <Toggle checked={form.cpmRider !== false} onChange={(v) => upd("cpmRider", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">{isEar ? "Includes temporary structures, testing rigs, scaffolding, and mobile erection equipment." : "Includes temporary structures, scaffolding, and mobile plant equipment operating on site."}</span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : isMedMal ? (
        <SectionCard
          icon={<ShieldCheck size={14} />}
          title="Clinical Legal Defense & Specialized Malpractice Extensions"
          subtitle="Statutory medical council defense, good samaritan protection, and clinical operations extensions"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Professional Medical Indemnity Active (Claims-Made)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Protects insured clinical practitioners against civil compensation claims arising from alleged malpractice, negligence, or error during diagnosis and treatment.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Indemnity Active</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Good Samaritan Acts</span>
                  <Toggle checked={form.goodSamaritan !== false} onChange={(v) => upd("goodSamaritan", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Emergency first aid or treatment rendered outside clinical premises at accident sites.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Medical Council / Board Inquest Defense</span>
                  <Toggle checked={form.inquestDefense !== false} onChange={(v) => upd("inquestDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Legal representation costs for MMC, GMC, or regulatory medical board disciplinary inquiries.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Loss of Documents & Patient Records</span>
                  <Toggle checked={form.recordsDefense !== false} onChange={(v) => upd("recordsDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Costs to restore or replace lost, corrupted, or damaged patient records or diagnostic files.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Breach of Professional Confidentiality</span>
                  <Toggle checked={form.confidentialityDefense !== false} onChange={(v) => upd("confidentialityDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Defense costs against patient claims for unintentional disclosure of private medical information.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Defamation / Slander Defense</span>
                  <Toggle checked={form.defamationDefense !== false} onChange={(v) => upd("defamationDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Defense against allegations of libel, slander, or defamation made during official medical practice.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Cross-Infection & Blood-borne Pathogen</span>
                  <Toggle checked={form.crossInfection !== false} onChange={(v) => upd("crossInfection", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Coverage for liability arising from unintended cross-infection or needle-stick exposures.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Telemedicine & Remote Consultation</span>
                  <Toggle checked={form.telemedicineRider !== false} onChange={(v) => upd("telemedicineRider", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Indemnity for digital video/telephonic consultations conducted within regulatory clinical guidelines.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Emergency First Aid & Defibrillator Operations</span>
                  <Toggle checked={form.emergencyDefibrillator !== false} onChange={(v) => upd("emergencyDefibrillator", v)} />
                </div>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : isPI ? (
        <SectionCard
          icon={<ShieldCheck size={14} />}
          title="Professional Legal Defense & Specialized PI Extensions"
          subtitle="Statutory inquiry defense, intellectual property, document restoration, and contractual extensions"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Professional Civil Liability Active (Claims-Made)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Protects insured partners and consultants against civil financial loss, damages, and defense costs arising from alleged negligence, errors, or breach of duty in professional conduct.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Indemnity Active</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Loss of Documents & Data Restoration</span>
                  <Toggle checked={form.lossOfDocuments !== false} onChange={(v) => upd("lossOfDocuments", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Costs to replace, restore, or reconstruct physical or electronic client documents and records.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Defamation, Libel & Slander Defense</span>
                  <Toggle checked={form.defamationDefense !== false} onChange={(v) => upd("defamationDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Legal defense against allegations of unintentionally defamatory statements made in professional advice.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Intellectual Property (IP) Infringement</span>
                  <Toggle checked={form.ipInfringement !== false} onChange={(v) => upd("ipInfringement", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Unintentional infringement of copyright, trademark, registered design, or plagiarism claims.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Breach of Professional Confidentiality</span>
                  <Toggle checked={form.confidentialityDefense !== false} onChange={(v) => upd("confidentialityDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Damages and defense for inadvertent disclosure of confidential client commercial data.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Dishonesty of Employees / Subcontractors</span>
                  <Toggle checked={form.dishonestyDefense !== false} onChange={(v) => upd("dishonestyDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Coverage for civil liability arising from fraudulent, dishonest, or malicious acts of employees.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Statutory / Professional Inquiry Defense</span>
                  <Toggle checked={form.inquiryDefense !== false} onChange={(v) => upd("inquiryDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Legal representation for formal disciplinary hearings, Bar Council, or professional institute investigations.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Mitigation of Loss Costs</span>
                  <Toggle checked={form.mitigationCosts !== false} onChange={(v) => upd("mitigationCosts", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Reasonable expenses incurred with insurer consent to prevent or mitigate an imminent claim.</span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : isDO ? (
        <SectionCard
          icon={<UsersFour size={14} />}
          title="Executive Indemnity Pillars (Side A / B / C) & Specialized D&O Extensions"
          subtitle="Individual liability defense, regulatory investigations, corporate governance protection, and EPL extensions"
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-border bg-card/70 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Side A: Individual Non-Indemnifiable</span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px] font-semibold border border-emerald-500/20">Nil Excess</span>
                </div>
                <p className="text-[11px] text-muted-foreground">Direct cover for directors & officers when company cannot indemnify them by law or due to insolvency.</p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-card/70 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Side B: Corporate Reimbursement</span>
                  <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 text-[10px] font-semibold border border-blue-500/20">Active</span>
                </div>
                <p className="text-[11px] text-muted-foreground">Reimburses the corporation after it advances defense costs or indemnifies its directors & officers.</p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-card/70 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Side C: Entity Securities Cover</span>
                  <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 text-[10px] font-semibold border border-purple-500/20">Active</span>
                </div>
                <p className="text-[11px] text-muted-foreground">Direct indemnity for the company itself against corporate securities and shareholder actions.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Official Regulatory Inquest & Investigation Costs</span>
                  <Toggle checked={form.officialInvestigation !== false} onChange={(v) => upd("officialInvestigation", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Legal defense representation for formal inquiries by SC, SEC, Bursa, MAS, or other statutory bodies.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Employment Practices Liability (EPL) Extension</span>
                  <Toggle checked={form.eplExtension !== false} onChange={(v) => upd("eplExtension", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Defense costs and damages for wrongful termination, harassment, and workplace discrimination claims.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Crisis Management & PR Reputation Protection</span>
                  <Toggle checked={form.crisisManagement !== false} onChange={(v) => upd("crisisManagement", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Emergency specialist PR consultants to mitigate adverse media exposure and executive brand damage.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Corporate Manslaughter & OH&S Legal Defense</span>
                  <Toggle checked={form.corporateManslaughter !== false} onChange={(v) => upd("corporateManslaughter", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Defense costs for management regarding workplace safety statutes, fatalities, or gross negligence inquiries.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Extradition & Asset Protection Proceedings</span>
                  <Toggle checked={form.extraditionDefense !== false} onChange={(v) => upd("extraditionDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Legal expenses to contest cross-border extradition requests, asset freezing injunctions, or deportation.</span>
              </div>
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Pollution Defense Costs Extension</span>
                  <Toggle checked={form.pollutionDefense !== false} onChange={(v) => upd("pollutionDefense", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">Defense representation for directors in environmental proceedings brought against them personally (excluding clean-up).</span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : isMoney ? (
        <SectionCard
          icon={<LockSimple size={14} />}
          title="Safe Custody Warranties & Assault Protection Extensions"
          subtitle="Mandatory underwriting warranties for safe keys, transit escorts, and accounts registers"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Comprehensive Money Protection Active
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Indemnifies against loss of cash, bank notes, currency, cheques, postal orders, and stamps in transit and locked premises.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Warranties Active</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Safe Key Warranty</span>
                  <Toggle checked={form.safeKeyWarranty !== false} onChange={(v) => upd("safeKeyWarranty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Keys/combination duplicates kept off-premises outside business hours; never left in unattended drawers.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Escort & Transit Security Warranty</span>
                  <Toggle checked={form.escortWarranty !== false} onChange={(v) => upd("escortWarranty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Cash transit over statutory threshold must adhere to dual-custody or authorized security guard protocol.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Books of Accounts & Register Warranty</span>
                  <Toggle checked={form.booksWarranty !== false} onChange={(v) => upd("booksWarranty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  A complete daily register of all money in transit and in safe is maintained in a secure separate location.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Armed Robbery & Hold-Up Assault Rider</span>
                  <Toggle checked={form.assaultRider !== false} onChange={(v) => upd("assaultRider", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Provides personal accident capital benefits for cashiers or messengers injured during armed robbery.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Damage to Clothing & Personal Effects</span>
                  <Toggle checked={form.clothingDamage !== false} onChange={(v) => upd("clothingDamage", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Reimburses employees for damaged personal effects and clothing resulting from robbery attempt.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Duress & Extortion Off-Premises Extension</span>
                  <Toggle checked={form.duressExtortion !== false} onChange={(v) => upd("duressExtortion", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Covers money handed over under imminent threat of violence against keyholders or family members outside premises.
                </span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : isCredit ? (
        <SectionCard
          icon={<ShieldCheck size={14} />}
          title="Debt Recovery Warranties, Subrogation & Title Retention"
          subtitle="Mandatory credit control protocols, overdue notification timelines, and recovery assignment"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card/60">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">
                  Trade Credit & Accounts Receivable Protection Active
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Protects policyholder against catastrophic bad debt write-offs, buyer liquidations, and protracted defaults across approved commercial portfolios.
                </p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-medium">
                <CheckCircle size={13} weight="fill" />
                <span>Credit Terms Active</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Overdue Reporting Warranty (30 Days)</span>
                  <Toggle checked={form.debtCollectionWarranty !== false} onChange={(v) => upd("debtCollectionWarranty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Insured must notify underwriter within 30 days of any invoice remaining unpaid past maximum allowable credit terms.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Retention of Title (ROT) Clause Enforcement</span>
                  <Toggle checked={form.retentionOfTitleWarranty !== false} onChange={(v) => upd("retentionOfTitleWarranty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Commercial sales contracts must incorporate valid Retention of Title clauses reserving ownership of goods until paid.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Standstill & Rescheduling Consent Warranty</span>
                  <Toggle checked={form.standstillNoticeWarranty !== false} onChange={(v) => upd("standstillNoticeWarranty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Written consent of insurer must be secured prior to agreeing any debt restructuring, debt moratorium, or extension beyond standard terms.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Autonomous Discretionary Limit (DCL) Compliance</span>
                  <Toggle checked={form.discretionaryLimitWarranty !== false} onChange={(v) => upd("discretionaryLimitWarranty", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  All un-named buyers traded under DCL must have verified commercial credit reports or 12-month clean trading ledger.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Political Risk & Currency Transfer Embargo Rider</span>
                  <Toggle checked={form.hasPoliticalRisk !== false} onChange={(v) => upd("hasPoliticalRisk", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Indemnifies against foreign buyer default caused by sovereign debt moratoriums, civil unrest, or foreign currency restrictions.
                </span>
              </div>

              <div className="p-3 rounded border border-border bg-card">
                <div className="flex items-center justify-between">
                  <span className="text-foreground font-semibold">Pre-Shipment Manufacturing Loss Rider</span>
                  <Toggle checked={Boolean(form.hasPreShipment)} onChange={(v) => upd("hasPreShipment", v)} />
                </div>
                <span className="text-muted-foreground text-[11px] mt-1 block">
                  Reimburses unrecoverable production and manufacturing costs if a buyer becomes insolvent prior to dispatch of custom goods.
                </span>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : commercialFamily !== "marine" && commercialFamily !== "healthcare" && !isMedMal && !isPI && !isDO && !isMoney && !isCredit ? (
        <SectionCard icon={<User size={14} />} title={wcTitle} subtitle={wcSubtitle || undefined}>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 flex items-center gap-2"><Toggle checked={form.hasWc} onChange={(v) => upd("hasWc", v)} /><span className="text-xs text-muted-foreground">{isMyRegion ? "Employer's Liability / SOCSO required?" : "Workers Comp required?"}</span></div>
            {form.hasWc && (
              <>
                <Dropdown name="wcClass" label="WC Class" value={form.wcClass} onChange={(v) => upd("wcClass", v)} options={WC_CLASSES} placeholder="Select class" />
                <Field name="wcPayroll" label="Annual Payroll" type="number" value={form.wcPayroll} onChange={(v) => upd("wcPayroll", v)} placeholder="e.g. 500000" />
                <div className="col-span-2 overflow-hidden rounded-sm border border-border bg-background">
                  <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/20 px-3 py-2">
                    <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Occupations</p>
                    <button
                      type="button"
                      onClick={addWcRow}
                      disabled={wcRows.length >= 10}
                      className="inline-flex items-center gap-1.5 h-7 px-3 rounded-sm text-xs font-medium cursor-pointer border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus size={11} /> Add Row
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead className="bg-muted/10">
                        <tr className="text-left text-[11px] uppercase tracking-widest text-muted-foreground">
                          <th className="px-3 py-2 font-medium">Occupation</th>
                          <th className="px-3 py-2 font-medium whitespace-nowrap">No. of Workers</th>
                          <th className="px-3 py-2 font-medium whitespace-nowrap">Annual Wageroll</th>
                          <th className="px-3 py-2 font-medium whitespace-nowrap">Rate %</th>
                          <th className="px-3 py-2 font-medium whitespace-nowrap">Premium</th>
                          <th className="px-3 py-2 font-medium text-right whitespace-nowrap">&nbsp;</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wcRows.map((row) => (
                          <tr key={row.id} className="border-t border-border align-top">
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                value={row.occupation}
                                onChange={(e) => updateWcRow(row.id, "occupation", e.target.value)}
                                className={INPUT_CLS + " h-8"}
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                value={row.workers}
                                onChange={(e) => updateWcRow(row.id, "workers", e.target.value)}
                                className={INPUT_CLS + " h-8"}
                              />
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center border border-border rounded-md overflow-hidden">
                                <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                                <input
                                  type="number"
                                  value={row.wageroll}
                                  onChange={(e) => updateWcRow(row.id, "wageroll", e.target.value)}
                                  className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left"
                                  style={{ textAlign: 'left', direction: 'ltr' }}
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                value={row.rate}
                                onChange={(e) => updateWcRow(row.id, "rate", e.target.value)}
                                className={INPUT_CLS + " h-8"}
                              />
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center border border-border rounded-md overflow-hidden">
                                <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                                <input
                                  type="number"
                                  value={row.premium}
                                  readOnly
                                  className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left"
                                  style={{ textAlign: 'left', direction: 'ltr' }}
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => removeWcRow(row.id)}
                                disabled={wcRows.length <= 1}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <X size={12} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-border bg-muted/10">
                        <tr className="text-sm font-medium text-foreground">
                          <td className="px-3 py-2" colSpan={2}>Totals</td>
                          <td className="px-3 py-2">
                            <div className="flex items-center border border-border rounded-md overflow-hidden">
                              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                              <input
                                type="number"
                                value={wcTotals.wageroll}
                                readOnly
                                className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left"
                                style={{ textAlign: 'left', direction: 'ltr' }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2">
                            <div className="flex items-center border border-border rounded-md overflow-hidden">
                              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                              <input
                                type="number"
                                value={wcTotals.premium}
                                readOnly
                                className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left"
                                style={{ textAlign: 'left', direction: 'ltr' }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2" />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </>
            )}
            <div className="col-span-2 flex items-start gap-3 rounded-sm border border-border px-3 py-2">
              <Toggle checked={!!form.employersLiability} onChange={(v) => upd("employersLiability", v)} />
              <div>
                <p className="text-sm font-medium text-foreground">Employer's Liability (EL)</p>
                <p className="text-xs text-muted-foreground">Statutory employer liability coverage</p>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : null}
      <SectionCard
        icon={<Warning size={14} />}
        title={
          isMedMal
            ? "Historical Malpractice Claims & Medical Council Inquiries"
            : isPI
            ? "Historical Professional Liability Claims & Disciplinary Inquiries"
            : isDO
            ? "Historical Management Claims, Shareholder Disputes & Regulatory Inquiries"
            : commercialFamily === "healthcare"
            ? "Group Medical Claims Experience"
            : "Claims History"
        }
        subtitle={
          isMedMal
            ? "Past 5 years clinical loss history, patient litigation, and MMC regulatory inquiries"
            : isPI
            ? "Past 5 years professional negligence claims, client fee disputes, and regulatory inquiries"
            : isDO
            ? "Past 5 years director litigation, shareholder derivative actions, or securities commission investigations"
            : commercialFamily === "healthcare"
            ? "Corporate employee loss ratio and major claimant experience"
            : undefined
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Dropdown
            label={
              isMedMal
                ? "Prior Malpractice Claims / Inquiries"
                : isPI
                ? "Prior Professional Liability Claims / Inquiries"
                : isDO
                ? "Prior Management Claims / Regulatory Inquiries"
                : commercialFamily === "healthcare"
                ? "Historical Loss Ratio / Experience"
                : "Prior Claims"
            }
            value={form.claimsHistory}
            onChange={(v) => upd("claimsHistory", v)}
            options={
              isMedMal || isPI || isDO
                ? ["None in 5 years", "1 Claim / Inquiry", "2 Claims / Inquiries", "3+ Claims / Inquiries"]
                : commercialFamily === "healthcare"
                ? ["None in 3 years", "Loss Ratio < 60%", "Loss Ratio 60% - 80%", "Loss Ratio > 80% (High Loss History)"]
                : ["None in 5 years", "1 claim", "2 claims", "3+ claims"]
            }
            className="col-span-2"
          />
          {form.claimsHistory !== (commercialFamily === "healthcare" ? "None in 3 years" : "None in 5 years") && (
            <div className="col-span-2">
              <FieldWrap label={isMedMal ? "Malpractice Claims / Inquiry Details" : isPI ? "Professional Claims / Inquiry Details" : isDO ? "Management Claims / Inquiry Details" : "Claims Details"}>
                <textarea
                  rows={2}
                  value={form.claimsDetails}
                  onChange={(e) => upd("claimsDetails", e.target.value)}
                  placeholder={
                    isMedMal
                      ? "Brief summary of past malpractice litigation, settled claims, or MMC inquiry findings…"
                      : isPI
                      ? "Brief summary of past professional negligence claims, fee disputes, or regulatory proceedings…"
                      : isDO
                      ? "Brief summary of past management claims, shareholder actions, or SC/SEC regulatory inquiries…"
                      : commercialFamily === "healthcare"
                      ? "Brief description of past claims / chronic care cases…"
                      : "Brief description of claims…"
                  }
                  className="w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none resize-none focus:border-primary/60 transition-colors"
                />
              </FieldWrap>
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
}

function CoverageSection({
  data,
  onChange,
  regionPreset,
  coinsuranceShares: rawCoinsuranceShares = [],
  onChangeCoinsuranceShares,
  grossPremium = 10000,
  carriers = [],
  primaryCarrier = "",
  policyType = "Commercial Combined Package",
}) {
  const coinsuranceShares = safeArray(rawCoinsuranceShares);
  const currencySymbol = regionPreset?.currencySymbol || "RM";
  const isProductPolicy = (policyType || "").toLowerCase().includes("product");
  const isPropertyPolicy = getCommercialFamily(policyType) === "property_package";
  const isPrimaryDO = (policyType || "").toLowerCase().includes("directors & officers") || (policyType || "").toLowerCase().includes("d&o") || (policyType || "").toLowerCase().includes("directors and officers");
  const isPrimaryPI = (policyType || "").toLowerCase().includes("professional indemnity") || (policyType || "").toLowerCase().includes("e&o");
  const isPrimaryMoney = (policyType || "").toLowerCase().includes("money") || (policyType || "").toLowerCase().includes("cash in transit") || (policyType || "").toLowerCase().includes("cit") || (policyType || "").toLowerCase().includes("burglary & money");
  const ALL_COVERAGES = [
    { key: "propertyDamage",   label: "Property Damage",         sub: "Buildings, contents, equipment"    },
    { key: "businessIncome",   label: "Business Income / BI",    sub: "Lost income during closure"         },
    { key: "cyberLiability",   label: "Cyber Liability",         sub: "Data breach, ransomware"            },
    { key: "professionalLiab", label: "Professional Liability",  sub: "E&O for services rendered"          },
    { key: "productLiability", label: "Product Liability",       sub: "Injury or damage from products"     },
    { key: "moneyInsurance",    label: "Money Insurance",        sub: "Cash in safe, till, and in transit"   },
    { key: "goodsInTransit",    label: "Goods in Transit",       sub: "Stock and goods during transportation" },
    { key: "directorsOfficers", label: "Directors & Officers (D&O)", sub: "Personal liability for company directors" },
    { key: "fidelityGuarantee", label: "Fidelity Guarantee / Employee Dishonesty", sub: "Employee theft and fraud protection" },
    { key: "equipmentBD",      label: "Equipment Breakdown",     sub: "Mechanical/electrical failure"      },
    { key: "inlandMarine",     label: "Inland Marine",           sub: "Tools, equipment in transit"        },
  ];
  const COVERAGES = ALL_COVERAGES.filter((c) => {
    if (isPrimaryDO && c.key === "directorsOfficers") return false;
    if (isPrimaryPI && c.key === "professionalLiab") return false;
    if (isPrimaryMoney && c.key === "moneyInsurance") return false;
    return true;
  });
  const [selected, setSelected] = useState(() => {
    const init = {};
    COVERAGES.forEach((c) => {
      init[c.key] = data[c.key] !== undefined ? !!data[c.key] : (
        c.key === "productLiability" ? isProductPolicy :
        (c.key === "propertyDamage" || c.key === "businessIncome") ? isPropertyPolicy :
        false
      );
    });
    return init;
  });
  const [coverageDetails, setCoverageDetails] = useState(() => {
    const d = {};
    COVERAGES.forEach((c) => { const v = data[c.key]; d[c.key] = { sumInsured: v?.sumInsured || "", notes: v?.notes || "" }; });
    return d;
  });

  useEffect(() => {
    const init = {};
    COVERAGES.forEach((c) => {
      init[c.key] = data[c.key] !== undefined ? !!data[c.key] : (
        c.key === "productLiability" ? isProductPolicy :
        (c.key === "propertyDamage" || c.key === "businessIncome") ? isPropertyPolicy :
        false
      );
    });
    setSelected(init);
    const d = {};
    COVERAGES.forEach((c) => { const v = data[c.key]; d[c.key] = { sumInsured: v?.sumInsured || "", notes: v?.notes || "" }; });
    setCoverageDetails(d);
  }, [data, isProductPolicy, isPropertyPolicy]);
  const [covDialogOpen, setCovDialogOpen] = useState(false);
  const [covDialogKey, setCovDialogKey] = useState(null);
  const [bondCoverage, setBondCoverage] = useState(() => ({
    enabled: false,
    bondType: "",
    principal: "",
    contractValue: "",
    bondAmount: "",
    contractPeriod: "",
    validity: "",
    remarks: "",
    ...(data.bondCoverage || {}),
  }));
  const emit = (nextSelected = selected, nextBond = bondCoverage, nextDetails = coverageDetails) => {
    const payload = { ...nextSelected };
    // merge details into payload as objects
    Object.keys(nextDetails || {}).forEach((k) => {
      if (nextDetails[k] && (nextDetails[k].sumInsured || nextDetails[k].notes)) {
        payload[k] = { enabled: !!nextSelected[k], sumInsured: nextDetails[k].sumInsured, notes: nextDetails[k].notes };
      } else {
        payload[k] = !!nextSelected[k];
      }
    });
    onChange({ ...payload, bondCoverage: nextBond });
  };
  const toggle = (key) => {
    // if currently not selected -> open dialog to capture amount/notes
    if (!selected[key]) {
      setCovDialogKey(key);
      setCovDialogOpen(true);
      return;
    }
    // deselect: clear details
    const n = { ...selected, [key]: false };
    const d = { ...coverageDetails, [key]: { sumInsured: "", notes: "" } };
    setSelected(n); setCoverageDetails(d); emit(n, bondCoverage, d);
  };
  const toggleBond = () => {
    const next = { ...bondCoverage, enabled: !bondCoverage.enabled };
    setBondCoverage(next);
    emit(selected, next);
  };
  const updBond = (key, value) => {
    const next = { ...bondCoverage, [key]: value };
    setBondCoverage(next);
    emit(selected, next);
  };
  const confirmCoverage = (key, sumInsured, notes) => {
    const n = { ...selected, [key]: true };
    const d = { ...coverageDetails, [key]: { sumInsured: sumInsured || "", notes: notes || "" } };
    setSelected(n); setCoverageDetails(d); setCovDialogOpen(false); setCovDialogKey(null); emit(n, bondCoverage, d);
  };
  const cancelCoverage = (key) => {
    // Cancel should deselect and clear values
    const n = { ...selected, [key]: false };
    const d = { ...coverageDetails, [key]: { sumInsured: "", notes: "" } };
    setSelected(n); setCoverageDetails(d); setCovDialogOpen(false); setCovDialogKey(null); emit(n, bondCoverage, d);
  };
  return (
    <div className="flex flex-col gap-4 px-6 pt-4 pb-24">
      <SectionCard icon={<Package size={14} />} title="Additional Coverages" subtitle="Select all that apply to this account">
        <div className="grid grid-cols-2 gap-3">
          {COVERAGES.map(({ key, label, sub }) => (
            <div key={key} className="flex items-center justify-between p-3 rounded-sm border border-border cursor-pointer hover:bg-muted/20 transition-colors"
              style={selected[key] ? { borderColor: "hsl(var(--primary))", background: "color-mix(in srgb, hsl(var(--primary)) 6%, transparent)" } : {}}
              onClick={() => toggle(key)}>
              <div>
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground">{sub}</p>
                {selected[key] && coverageDetails[key] && coverageDetails[key].sumInsured ? (
                  <p className="text-xs text-foreground mt-1">✓ {formatCurrency(coverageDetails[key].sumInsured, currencySymbol)}</p>
                ) : null}
              </div>
              <Toggle checked={!!selected[key]} onChange={() => toggle(key)} />
            </div>
          ))}
          {covDialogOpen && covDialogKey && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.55)" }}>
              <div className="w-full max-w-md rounded border border-border bg-card shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Coverage Details</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Set sum insured and notes for this coverage</p>
                  </div>
                  <button type="button" onClick={() => cancelCoverage(covDialogKey)} className="flex h-7 w-7 items-center justify-center rounded-sm hover:bg-muted text-muted-foreground cursor-pointer border-none bg-transparent"><X size={14} /></button>
                </div>
                <div className="px-5 py-4 flex flex-col gap-3">
                  <FieldWrap label="Sum Insured">
                    <div className="flex items-center border border-border rounded-md overflow-hidden">
                      <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                      <input type="number" value={coverageDetails[covDialogKey]?.sumInsured || ""} onChange={(e) => setCoverageDetails({ ...coverageDetails, [covDialogKey]: { ...(coverageDetails[covDialogKey] || {}), sumInsured: e.target.value } })} className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
                    </div>
                  </FieldWrap>
                  <FieldWrap label="Notes (optional)">
                    <textarea rows={3} value={coverageDetails[covDialogKey]?.notes || ""} onChange={(e) => setCoverageDetails({ ...coverageDetails, [covDialogKey]: { ...(coverageDetails[covDialogKey] || {}), notes: e.target.value } })} className="w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none resize-none" />
                  </FieldWrap>
                </div>
                <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-border">
                  <button type="button" onClick={() => cancelCoverage(covDialogKey)} className="inline-flex items-center h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium text-foreground hover:bg-muted cursor-pointer transition-colors">Cancel</button>
                  <button type="button" onClick={() => confirmCoverage(covDialogKey, coverageDetails[covDialogKey]?.sumInsured, coverageDetails[covDialogKey]?.notes)} className="inline-flex items-center gap-1.5 h-8 px-4 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90" style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}><Check size={13} /> Confirm</button>
                </div>
              </div>
            </div>
          )}
          <div
            className="flex items-center justify-between p-3 rounded-sm border border-border cursor-pointer hover:bg-muted/20 transition-colors"
            style={bondCoverage.enabled ? { borderColor: "hsl(var(--primary))", background: "color-mix(in srgb, hsl(var(--primary)) 6%, transparent)" } : {}}
            onClick={toggleBond}
          >
            <div>
              <p className="text-sm font-medium text-foreground">Bond / Surety</p>
              <p className="text-xs text-muted-foreground">Performance, tender, customs, and related bonds</p>
            </div>
            <Toggle checked={!!bondCoverage.enabled} onChange={toggleBond} />
          </div>
          {bondCoverage.enabled && (
            <div className="col-span-2 rounded-sm border border-border bg-background p-3">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Dropdown label="Bond Type" value={bondCoverage.bondType} onChange={(v) => updBond("bondType", v)} options={[
                  "Performance Bond",
                  "Tender Bond",
                  "Advance Payment Bond",
                  "Customs Bond",
                  "Maintenance Bond",
                ]} placeholder="Select bond type" />
                <Field label="Principal" value={bondCoverage.principal} onChange={(v) => updBond("principal", v)} placeholder="Obligee / Principal name" />
                <FieldWrap label="Contract Value">
                  <div className="flex items-center border border-border rounded-md overflow-hidden">
                    <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                    <input type="number" value={bondCoverage.contractValue} onChange={(e) => updBond("contractValue", e.target.value)} placeholder="0" className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
                  </div>
                </FieldWrap>
                <FieldWrap label="Bond Amount">
                  <div className="flex items-center border border-border rounded-md overflow-hidden">
                    <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">{currencySymbol}</span>
                    <input type="number" value={bondCoverage.bondAmount} onChange={(e) => updBond("bondAmount", e.target.value)} placeholder="0" className="flex-1 bg-transparent px-3 py-2 text-sm outline-none text-left" style={{ textAlign: 'left', direction: 'ltr' }} />
                  </div>
                </FieldWrap>
                <Field label="Contract Period" value={bondCoverage.contractPeriod} onChange={(v) => updBond("contractPeriod", v)} placeholder="e.g. 24 months" />
                <Field label="Validity" value={bondCoverage.validity} onChange={(v) => updBond("validity", v)} placeholder="e.g. 30 days after completion" />
                <div className="lg:col-span-2">
                  <FieldWrap label="Remarks">
                    <textarea
                      rows={3}
                      value={bondCoverage.remarks}
                      onChange={(e) => updBond("remarks", e.target.value)}
                      className="w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none resize-none focus:border-primary/60 transition-colors"
                    />
                  </FieldWrap>
                </div>
              </div>
            </div>
          )}
          <div className="mt-4">
            <CustomFieldsRenderer
              section="coverage"
              appliesTo="commercial"
              values={data.customFields || data}
              onChange={(k, v) => onChange({ ...data, customFields: { ...(data.customFields || {}), [k]: v } })}
            />
          </div>
        </div>
      </SectionCard>

      <CoinsuranceSyndicateManager
        coinsuranceShares={coinsuranceShares}
        grossPremium={grossPremium}
        currencySymbol={currencySymbol}
        carriers={carriers}
        primaryCarrier={primaryCarrier}
        onChangeCoinsuranceShares={onChangeCoinsuranceShares}
      />
    </div>
  );
}

function ReviewSection({ quoteData, onJumpTo, regionPreset, insured, commercialFamily = "property_package", policyType = "Commercial Combined Package", estimatedPremium }) {
  const currencySymbol = regionPreset?.currencySymbol || "RM";
  const region = useAppStore.getState().settings?.region ?? regionPreset?.countryCode ?? regionPreset?.code ?? "MY";
  const isMedMal = String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("malpractice");
  const isPI = String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("professional indemnity") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("errors & omissions") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("e&o") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("professional liability");
  const isDO = String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("directors & officers") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("d&o") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("directors and officers") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("management liability");
  const isMoney = String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("money") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("cash in transit") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("cit") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("burglary & money");
  const isCredit = String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("trade credit") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("credit insurance") ||
    String(policyType || quoteData?.setup?.policyType || "").toLowerCase().includes("accounts receivable");

  // Coverage label map for correct display
  const COVERAGE_LABELS = {
    medicalMalpractice: "Medical Malpractice Liability",
    propertyDamage: "Property Damage",
    businessIncome: "Business Income / BI",
    cyberLiability: "Cyber Liability",
    professionalLiab: "Professional Liability",
    productLiability: "Product Liability",
    moneyInsurance: "Money Insurance",
    tradeCredit: "Trade Credit Insurance",
    goodsInTransit: "Goods in Transit",
    directorsOfficers: "Directors & Officers (D&O)",
    fidelityGuarantee: "Fidelity Guarantee / Employee Dishonesty",
    equipmentBD: "Equipment Breakdown",
    inlandMarine: "Inland Marine",
    bondCoverage: "Bond / Surety",
  };

  // Helper to format currency
  const fmtCurr = (val) => {
    return formatCurrency(val, currencySymbol, region);
  };

  const dynamicErrors = validateCommercialQuote(quoteData, regionPreset?.code || "MY");
  const errors = dynamicErrors.map((err) => ({
    step: err.step,
    field: err.field,
    message: err.message,
  }));

  const carriers = (safeArray(quoteData.setup?.carriers)).filter((c) => c?.enabled);
  const buildings = safeArray(quoteData.assets?.buildings);
  const business = quoteData.business || {};
  const liability = quoteData.liability || {};

  const locations = safeArray(quoteData.commercialLocations || quoteData.locations || quoteData.assets?.locations);
  const propertyItems = safeArray(quoteData.commercialPropertyItems || quoteData.propertyItems || quoteData.assets?.propertyItems);
  const workforceSchedules = safeArray(quoteData.commercialWorkforceSchedules || quoteData.workforceSchedules || quoteData.wcOccupations);
  const marineShipments = safeArray(quoteData.commercialMarineShipments || quoteData.marineShipments);
  const engineeringProjects = safeArray(quoteData.commercialEngineeringProjects || quoteData.engineeringProjects);
  const bondsSchedules = safeArray(quoteData.commercialBondsSchedules || quoteData.bondsSchedules);
  const benefitPlans = safeArray(quoteData.commercialBenefitPlans || quoteData.benefitPlans);
  const coinsuranceShares = safeArray(quoteData.commercialCoinsuranceShares || quoteData.coinsuranceShares);
  const moneyData = quoteData.commercialMoneyInsurance || quoteData.moneyInsurance || {};
  const creditData = quoteData.commercialTradeCredit || quoteData.tradeCredit || {};
  const namedBuyers = safeArray(creditData.namedBuyers);
  const totalNamedLimit = namedBuyers.reduce((s, b) => s + (Number(String(b.creditLimit || 0).replace(/[^0-9.]/g, "")) || 0), 0);

  const covSelected = Object.entries(quoteData.coverage || {})
    .filter(([k, v]) => (k === "bondCoverage" ? v?.enabled : v))
    .map(([k]) => COVERAGE_LABELS[k] || k);

  return (
    <div className="overflow-y-auto flex-1 px-6 py-4 pb-32 space-y-4">
      <SectionCard
        icon={<Shield size={14} />}
        title="Commercial Quotation Review & Underwriting Summary"
        subtitle="Verify quotation schedule details and dispatch for commercial line comparison in Quote Results"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Column: 7 cols for Commercial Schedule Summary */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3.5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <p className="text-sm font-semibold text-foreground">Commercial Schedule Summary</p>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border/80">
                {quoteData.quoteRef || quoteData.setup?.refNum || "—"}
              </span>
            </div>

            {/* Key-Value Badge Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Business Name</span>
                <span className="font-semibold text-foreground text-xs">{business.businessName || "—"}</span>
              </div>
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Industry Classification</span>
                <span className="font-semibold text-foreground text-xs">{business.industry || "—"}</span>
              </div>
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Effective Date</span>
                <span className="font-semibold text-foreground text-xs">{business.effectiveDate ? formatDisplayDate(business.effectiveDate) : "—"}</span>
              </div>
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Expiry Date</span>
                <span className="font-semibold text-foreground text-xs">{business.expiryDate ? formatDisplayDate(business.expiryDate) : "—"}</span>
              </div>
              <div className="bg-primary/5 p-2.5 rounded border border-primary/20">
                <span className="text-primary text-[11px] block font-medium">Annual Revenue</span>
                <span className="font-bold text-primary text-sm">{business.annualRevenue ? fmtCurr(business.annualRevenue) : "—"}</span>
              </div>
              <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                <span className="text-muted-foreground text-[11px] block">Employee Count</span>
                <span className="font-semibold text-foreground text-xs">{business.employeeCount ? `${business.employeeCount} employees` : "—"}</span>
              </div>
            </div>

            {/* Primary Insured Card */}
            <div className="p-2.5 rounded border border-border/60 bg-muted/20 text-xs flex items-center justify-between">
              <div>
                <span className="text-muted-foreground text-[11px] block">Primary Insured (Proposer / Corporate Entity)</span>
                <span className="font-semibold text-foreground">{insured?.name || business.businessName || "—"}</span>
                {(insured?.idNo || business.businessRegistration) && (
                  <span className="text-[11px] text-muted-foreground block mt-0.5">
                    {insured?.idType || "Corporate Reg"}: {insured?.idNo || business.businessRegistration}
                  </span>
                )}
              </div>
              <div className="text-right">
                <span className="text-muted-foreground text-[11px] block">Contact Details</span>
                <span className="text-foreground text-[11px] font-medium block">{insured?.phone || "—"}</span>
                <span className="text-muted-foreground text-[10px] block">{insured?.email || "—"}</span>
              </div>
            </div>

            {/* Risk Location Card */}
            <div className="p-2.5 rounded bg-muted/30 border border-border/50 text-xs flex items-start justify-between">
              <div>
                <span className="text-muted-foreground text-[11px] block">Insured Risk Location</span>
                <span className="font-medium text-foreground text-xs">
                  {[business.riskAddress, business.riskCity, business.riskState, business.riskPostal].filter(Boolean).join(", ") || "—"}
                </span>
              </div>
              <button type="button" onClick={() => onJumpTo(1, "riskAddress")} className="text-[11px] text-primary hover:underline cursor-pointer border-none bg-transparent shrink-0 ml-2">Edit Address →</button>
            </div>

            {/* Dynamic Family Underwriting Schedule Breakdown */}
            <div className="pt-2 border-t border-border space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium block">
                  {isMedMal
                    ? "Clinical Practice & Practitioner Schedule:"
                    : isPI
                    ? "Practice Profile & Fee Turnover Schedule:"
                    : isDO
                    ? "Board of Directors & Governance Schedule:"
                    : isMoney
                    ? "Money in Transit & Safe Custody Schedule:"
                    : isCredit
                    ? "Trade Credit & Receivables Portfolio Schedule:"
                    : commercialFamily === "marine"
                    ? "Voyage & Cargo Schedule:"
                    : commercialFamily === "workforce"
                    ? "Staff & Wage Roll Schedule:"
                    : commercialFamily === "engineering"
                    ? "Contract Works Project Schedule:"
                    : commercialFamily === "bonds"
                    ? "Surety Guarantee Schedule:"
                    : commercialFamily === "healthcare"
                    ? "Corporate Healthcare & Benefits Schedule:"
                    : "Insured Assets & Risk Locations:"}
                </span>
                <button type="button" onClick={() => onJumpTo(2)} className="text-[11px] text-primary hover:underline cursor-pointer border-none bg-transparent">Edit Schedule →</button>
              </div>

              {isMedMal ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Practice Category</span>
                    <span className="font-medium text-foreground truncate block">{quoteData.practiceProfile?.practiceCategory || "Private Clinic / GP"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Insured Practitioners</span>
                    <span className="font-semibold text-foreground">
                      {(quoteData.commercialMedicalPractitioners || quoteData.medicalPractitioners || quoteData.commercialWorkforceSchedules || []).reduce((acc, p) => acc + (Number(p.headcount || p.employeeHeadcount) || 0), 0) || 2} Staff
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Specialty Tiers</span>
                    <span className="font-semibold text-foreground">
                      {(quoteData.commercialMedicalPractitioners || quoteData.medicalPractitioners || quoteData.commercialWorkforceSchedules || []).length || 1} Tier(s)
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Telemedicine Cover</span>
                    <span className="font-semibold text-primary">
                      {quoteData.practiceProfile?.telemedicineOffered === "yes" || liability.telemedicineRider !== false ? "Included (+8%)" : "No"}
                    </span>
                  </div>
                </div>
              ) : isPI ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Discipline</span>
                    <span className="font-medium text-foreground truncate block">{quoteData.commercialProfessionalPractice?.discipline || quoteData.professionalPractice?.discipline || "IT & Software Development"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Annual Fee Income</span>
                    <span className="font-semibold text-primary">
                      {fmtCurr(quoteData.commercialProfessionalPractice?.annualFeeTurnover || quoteData.professionalPractice?.annualFeeTurnover || business.annualRevenue || 500000)}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Qualified Staff</span>
                    <span className="font-semibold text-foreground">
                      {(() => {
                        const piPrac = quoteData.commercialProfessionalPractice || quoteData.professionalPractice || {};
                        const rList = Array.isArray(piPrac.staffRoster) ? piPrac.staffRoster : [];
                        const pCount = Number(rList[0]?.headcount) || Number(piPrac.partnerCount) || 0;
                        const sCount = rList.reduce((acc, r) => acc + (Number(r.headcount) || 0), 0) || Number(piPrac.qualifiedStaffCount) || 0;
                        return `${pCount} Partners, ${sCount} Staff`;
                      })()}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">US / Canada Exposure</span>
                    <span className="font-semibold text-foreground">
                      {quoteData.commercialProfessionalPractice?.usExposurePct || 0}% Exposure
                    </span>
                  </div>
                </div>
              ) : isDO ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Company Structure</span>
                    <span className="font-medium text-foreground truncate block">{quoteData.commercialDirectorsOfficers?.companyStructure || quoteData.directorsOfficers?.companyStructure || "Private Limited (Sdn Bhd)"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Board & Officers Roster</span>
                    <span className="font-semibold text-foreground">
                      {(quoteData.commercialDirectorsOfficers?.boardRoster || quoteData.directorsOfficers?.boardRoster || []).length || 4} Members
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Solvency Status</span>
                    <span className="font-medium text-foreground truncate block">
                      {quoteData.commercialDirectorsOfficers?.solvencyStatus || "Confirmed Solvent"}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">US Securities Exposure</span>
                    <span className="font-semibold text-foreground">
                      {quoteData.commercialDirectorsOfficers?.usSecuritiesExposurePct || 0}% Exposure
                    </span>
                  </div>
                </div>
              ) : isMoney ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Any One Transit (AOT)</span>
                    <span className="font-semibold text-primary">
                      {fmtCurr(moneyData.transitLimitAot || 50000)}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Locked Safe Outside Hours</span>
                    <span className="font-semibold text-foreground">
                      {fmtCurr(moneyData.safeLimitOutsideHours || 50000)}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Annual Carrying (EAC)</span>
                    <span className="font-medium text-foreground">
                      {fmtCurr(moneyData.estimatedAnnualCarrying || 1200000)}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Safe Burglary Rating</span>
                    <span className="font-medium text-foreground capitalize truncate block">
                      {String(moneyData.safeBurglaryRating || moneyData.safeClassification || "class_1").replace(/_/g, " ")}
                    </span>
                  </div>
                </div>
              ) : isCredit ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Insurable Credit Turnover</span>
                    <span className="font-semibold text-primary">
                      {fmtCurr(creditData.insurableTurnover || creditData.annualCreditSales || quoteData.business?.annualRevenue || 10000000)}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Indemnity Coverage</span>
                    <span className="font-semibold text-foreground">
                      {creditData.indemnityPercentage || 90}% Indemnity
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Named Buyers Limit</span>
                    <span className="font-medium text-foreground">
                      {namedBuyers.length} Approved ({fmtCurr(totalNamedLimit)})
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Discretionary Limit (DCL)</span>
                    <span className="font-medium text-foreground">
                      {fmtCurr(creditData.discretionaryCreditLimit || (regionPreset?.code === "IN" ? 500000 : 50000))}
                    </span>
                  </div>
                </div>
              ) : commercialFamily === "marine" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Cover Type</span>
                    <span className="font-medium text-foreground capitalize">
                      {marineShipments[0]?.shipmentType === "single_voyage" ? "Single Voyage" : "Annual Open Cover"}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Voyage Route</span>
                    <span className="font-medium text-foreground truncate block">{marineShipments[0]?.voyageFromPort || "Origin"} → {marineShipments[0]?.voyageToDestination || "Destination"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">
                      {marineShipments[0]?.shipmentType === "single_voyage" ? "Consignment SI" : "Annual Turnover SI"}
                    </span>
                    <span className="font-semibold text-foreground">
                      {fmtCurr(
                        marineShipments[0]?.shipmentType === "single_voyage"
                          ? (marineShipments[0]?.limitPerConveyance || 0)
                          : (marineShipments[0]?.estimatedAnnualTurnover || marineShipments[0]?.limitPerConveyance || 0)
                      )}
                    </span>
                  </div>
                </div>
              ) : commercialFamily === "workforce" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Staff Tiers</span>
                    <span className="font-medium text-foreground">{workforceSchedules.length || 1} Category(s)</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Total Headcount</span>
                    <span className="font-semibold text-foreground">{workforceSchedules.reduce((acc, s) => acc + (Number(s.employeeHeadcount) || 0), 0) || business.employeeCount || 10} Employees</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Annual Wage Roll</span>
                    <span className="font-semibold text-foreground">{fmtCurr(workforceSchedules.reduce((acc, s) => acc + (Number(s.annualWageroll) || 0), 0) || 500000)}</span>
                  </div>
                </div>
              ) : commercialFamily === "engineering" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Contract Title</span>
                    <span className="font-medium text-foreground truncate block">{engineeringProjects[0]?.contractTitle || "Contract Works"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Contract Works Value</span>
                    <span className="font-semibold text-foreground">{engineeringProjects[0]?.contractWorksValue ? fmtCurr(engineeringProjects[0]?.contractWorksValue) : "—"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Third Party Liability</span>
                    <span className="font-semibold text-foreground">{engineeringProjects[0]?.thirdPartyLiabilityLimit ? fmtCurr(engineeringProjects[0]?.thirdPartyLiabilityLimit) : "—"}</span>
                  </div>
                </div>
              ) : commercialFamily === "bonds" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Bond Type</span>
                    <span className="font-medium text-foreground capitalize">{(bondsSchedules[0]?.bondType || "performance_bond").replace(/_/g, " ")}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Beneficiary</span>
                    <span className="font-medium text-foreground truncate block">{bondsSchedules[0]?.beneficiaryName || "Principal Beneficiary"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Guarantee Amount</span>
                    <span className="font-semibold text-foreground">{fmtCurr(bondsSchedules[0]?.guaranteeAmount || bondsSchedules[0]?.bondAmount || 0)}</span>
                  </div>
                </div>
              ) : commercialFamily === "healthcare" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Benefit Plans</span>
                    <span className="font-medium text-foreground">{benefitPlans.length} Tier(s)</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Covered Lives</span>
                    <span className="font-semibold text-foreground">{benefitPlans.reduce((acc, p) => acc + (Number(p.eligibleHeadcount) || 0), 0)} Lives</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Primary Annual Limit</span>
                    <span className="font-semibold text-foreground">{benefitPlans[0]?.overallAnnualLimit ? fmtCurr(benefitPlans[0]?.overallAnnualLimit) : "—"}</span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Locations</span>
                    <span className="font-medium text-foreground">{(locations.length || buildings.length || 1)} location(s)</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Property Items</span>
                    <span className="font-medium text-foreground">{(propertyItems.length || 1)} Item(s)</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Equipment / Plant</span>
                    <span className="font-medium text-foreground">{fmtCurr(quoteData.assets?.equipment?.value) || "—"}</span>
                  </div>
                  <div className="p-2 rounded bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground text-[10px] block">Stock Value</span>
                    <span className="font-medium text-foreground">{fmtCurr(quoteData.assets?.stock?.value) || "—"}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Liability & Coverages Breakdown */}
            <div className="pt-2 border-t border-border space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium block">
                  {isMedMal ? "Malpractice Indemnity & Legal Defense:" : isPI ? "Professional Indemnity & Legal Defense:" : isDO ? "Management Indemnity & Legal Defense:" : isMoney ? "Money Security Warranties & Deductibles:" : isCredit ? "Trade Credit Terms, Retention & Warranties:" : "Liability & Operational Protections:"}
                </span>
                <button type="button" onClick={() => onJumpTo(3, "glLimit")} className="text-[11px] text-primary hover:underline cursor-pointer border-none bg-transparent">Edit Liability →</button>
              </div>
              {isMedMal ? (
                <div className="p-2.5 rounded bg-muted/40 border border-border/60 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Any One Claim (AOC) Limit:</span>
                    <span className="font-semibold text-foreground">{liability.glLimit ? fmtCurr(liability.glLimit) : "—"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Aggregate Indemnity Limit:</span>
                    <span className="font-medium text-foreground">{liability.aggregateLimit ? fmtCurr(liability.aggregateLimit) : (liability.glLimit ? fmtCurr(Number(liability.glLimit) * 2) : "—")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Coverage Trigger / Basis:</span>
                    <span className="font-medium text-foreground capitalize">{liability.coverageTrigger === "occurrence" ? "Occurrence Basis" : "Claims-Made Basis"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Retroactive Inception Date:</span>
                    <span className="font-semibold text-primary">{liability.retroactiveDate ? formatDisplayDate(liability.retroactiveDate) : (business.effectiveDate ? formatDisplayDate(business.effectiveDate) : "Inception")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Malpractice Deductible:</span>
                    <span className="font-medium text-foreground">{liability.deductible ? fmtCurr(liability.deductible) : `${currencySymbol} 2,500`}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Defense Costs & Inquest:</span>
                    <span className="font-medium text-emerald-400">Included in Addition to Limits</span>
                  </div>
                  {coinsuranceShares.length > 0 && (
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <span className="text-muted-foreground text-[11px]">Syndication Structure:</span>
                      <span className="font-semibold text-primary">{coinsuranceShares.length} Co-Insurers (Lead: {coinsuranceShares[0]?.participationPercentage || 60}%)</span>
                    </div>
                  )}
                </div>
              ) : isPI ? (
                <div className="p-2.5 rounded bg-muted/40 border border-border/60 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Any One Claim (AOC) Limit:</span>
                    <span className="font-semibold text-foreground">{liability.glLimit ? fmtCurr(liability.glLimit) : "—"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Aggregate Indemnity Limit:</span>
                    <span className="font-medium text-foreground">{liability.aggregateLimit ? fmtCurr(liability.aggregateLimit) : (liability.glLimit ? fmtCurr(Number(liability.glLimit) * 2) : "—")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Coverage Trigger / Basis:</span>
                    <span className="font-medium text-foreground capitalize">{liability.coverageTrigger === "occurrence" ? "Occurrence Basis" : "Claims-Made Basis"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Retroactive Inception Date:</span>
                    <span className="font-semibold text-primary">{liability.retroactiveDate ? formatDisplayDate(liability.retroactiveDate) : (business.effectiveDate ? formatDisplayDate(business.effectiveDate) : "Inception")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Professional Deductible:</span>
                    <span className="font-medium text-foreground">{liability.deductible ? fmtCurr(liability.deductible) : `${currencySymbol} 2,500`}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Defense Costs & Inquiries:</span>
                    <span className="font-medium text-emerald-400">Included in Addition to Limits</span>
                  </div>
                  {coinsuranceShares.length > 0 && (
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <span className="text-muted-foreground text-[11px]">Syndication Structure:</span>
                      <span className="font-semibold text-primary">{coinsuranceShares.length} Co-Insurers (Lead: {coinsuranceShares[0]?.participationPercentage || 60}%)</span>
                    </div>
                  )}
                </div>
              ) : isDO ? (
                <div className="p-2.5 rounded bg-muted/40 border border-border/60 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Any One Claim (AOC) / Wrongful Act Limit:</span>
                    <span className="font-semibold text-foreground">{liability.glLimit ? fmtCurr(liability.glLimit) : "—"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Aggregate Indemnity Limit:</span>
                    <span className="font-medium text-foreground">{liability.aggregateLimit ? fmtCurr(liability.aggregateLimit) : (liability.glLimit ? fmtCurr(liability.glLimit) : "—")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Coverage Trigger / Basis:</span>
                    <span className="font-medium text-foreground capitalize">{liability.coverageTrigger === "occurrence" ? "Occurrence Basis" : "Claims-Made Basis"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Retroactive Inception Date:</span>
                    <span className="font-semibold text-primary">{liability.retroactiveDate ? formatDisplayDate(liability.retroactiveDate) : (business.effectiveDate ? formatDisplayDate(business.effectiveDate) : "Inception")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Corporate Retention (Side B/C):</span>
                    <span className="font-medium text-foreground">{liability.deductible ? fmtCurr(liability.deductible) : `${currencySymbol} 2,500`} (Side A: Nil)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Defense & Investigation Costs:</span>
                    <span className="font-medium text-emerald-400">Included in Addition to Limits</span>
                  </div>
                  {coinsuranceShares.length > 0 && (
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <span className="text-muted-foreground text-[11px]">Syndication Structure:</span>
                      <span className="font-semibold text-primary">{coinsuranceShares.length} Co-Insurers (Lead: {coinsuranceShares[0]?.participationPercentage || 60}%)</span>
                    </div>
                  )}
                </div>
              ) : isMoney ? (
                <div className="p-2.5 rounded bg-muted/40 border border-border/60 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Any One Transit (AOT) Limit:</span>
                    <span className="font-semibold text-foreground">{fmtCurr(moneyData.transitLimitAot || 50000)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Locked Safe Outside Hours:</span>
                    <span className="font-semibold text-foreground">{fmtCurr(moneyData.safeLimitOutsideHours || 50000)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Till & Counter Float Limit:</span>
                    <span className="font-medium text-foreground">{fmtCurr(moneyData.tillLimitBusinessHours || 20000)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Money Policy Deductible:</span>
                    <span className="font-semibold text-primary">{liability.deductible ? fmtCurr(liability.deductible) : `${currencySymbol} 250`}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Security & Key Warranties:</span>
                    <span className="font-medium text-emerald-400">Strict Safe Key & Dual Escort Active</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Armed Robbery Assault Rider:</span>
                    <span className="font-medium text-foreground">{fmtCurr(moneyData.assaultRiderLimit || 25000)} per Insured Life</span>
                  </div>
                  {coinsuranceShares.length > 0 && (
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <span className="text-muted-foreground text-[11px]">Syndication Structure:</span>
                      <span className="font-semibold text-primary">{coinsuranceShares.length} Co-Insurers (Lead: {coinsuranceShares[0]?.participationPercentage || 60}%)</span>
                    </div>
                  )}
                </div>
              ) : isCredit ? (
                <div className="p-2.5 rounded bg-muted/40 border border-border/60 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Primary Default Triggers:</span>
                    <span className="font-semibold text-foreground">Insolvency + Protracted Default ({creditData.waitingPeriod ? String(creditData.waitingPeriod).replace(/_/g, " ") : "90 Days"})</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Deductibles & Retention:</span>
                    <span className="font-semibold text-primary">AAD: {fmtCurr(creditData.annualAggregateDeductible || (regionPreset?.code === "IN" ? 150000 : 25000))} / NQL: {fmtCurr(creditData.nqlThreshold || (regionPreset?.code === "IN" ? 25000 : 5000))}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Sales Geographic Mix:</span>
                    <span className="font-medium text-foreground">{creditData.domesticSalesPct ?? 70}% Domestic / {creditData.exportSalesPct ?? 30}% Export</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Max Credit Window:</span>
                    <span className="font-medium text-foreground">{String(creditData.maxCreditDays || "60 Days").replace(/_/g, " ")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Political Risk Rider:</span>
                    <span className={`font-medium ${creditData.hasPoliticalRisk !== false ? "text-emerald-400" : "text-muted-foreground"}`}>{creditData.hasPoliticalRisk !== false ? "Included (Cross-Border)" : "Not Covered"}</span>
                  </div>
                  {coinsuranceShares.length > 0 && (
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <span className="text-muted-foreground text-[11px]">Syndication Structure:</span>
                      <span className="font-semibold text-primary">{coinsuranceShares.length} Co-Insurers (Lead: {coinsuranceShares[0]?.participationPercentage || 60}%)</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded bg-muted/40 border border-border/60 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">GL Occurrence Limit:</span>
                    <span className="font-semibold text-foreground">{liability.glLimit ? fmtCurr(liability.glLimit) : "—"}</span>
                  </div>
                  {liability.hasUmbrella && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-[11px]">Umbrella Limit:</span>
                      <span className="font-medium text-foreground">{parseDisplayAmount(liability.umbrellaLimit) ? fmtCurr(parseDisplayAmount(liability.umbrellaLimit)) : `${currencySymbol} ${liability.umbrellaLimit}`}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[11px]">Workers Comp / EL:</span>
                    <span className="font-medium text-foreground">{liability.hasWc ? `Yes (Payroll: ${fmtCurr(liability.wcPayroll) || "0"})` : "No"}</span>
                  </div>
                  {coinsuranceShares.length > 0 && (
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <span className="text-muted-foreground text-[11px]">Syndication Structure:</span>
                      <span className="font-semibold text-primary">{coinsuranceShares.length} Co-Insurers (Lead: {coinsuranceShares[0]?.participationPercentage || 60}%)</span>
                    </div>
                  )}
                  {covSelected.length > 0 && (
                    <div className="pt-1.5 border-t border-border/50">
                      <span className="text-muted-foreground text-[10px] block mb-1">Additional Endorsements:</span>
                      <div className="flex flex-wrap gap-1">
                        {covSelected.map((cov) => (
                          <span key={cov} className="px-1.5 py-0.5 rounded bg-muted text-[10px] border border-border/60 text-foreground">
                            {cov}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Active Carriers list */}
            <div className="pt-2.5 border-t border-border mt-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Shield size={13} className="text-primary" />
                  Selected Commercial Underwriting Carriers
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

          {/* Right Column: 5 cols for Underwriting Readiness */}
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
                  <p className="text-muted-foreground text-[11px] mt-0.5">Commercial schedule, risk addresses, and liability limits are validated according to regional underwriting requirements.</p>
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
              <span className="text-xs font-semibold text-foreground block">Commercial Dispatch Summary</span>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Active Carriers:</span>
                <span className="font-medium text-foreground">{carriers.length} Insurer(s)</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Rating Region:</span>
                <span className="font-medium text-foreground">{regionPreset?.code || "MY"}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">
                  {isMedMal
                    ? "Any One Claim (AOC) Limit:"
                    : isPI
                    ? "Any One Claim (AOC) Limit:"
                    : isDO
                    ? "Any One Claim (AOC) Limit:"
                    : isMoney
                    ? "Any One Transit (AOT) Limit:"
                    : isCredit
                    ? "Insurable Credit Turnover:"
                    : commercialFamily === "marine"
                    ? "Cargo Sum Insured:"
                    : commercialFamily === "workforce"
                    ? "Annual Wage Roll:"
                    : commercialFamily === "engineering"
                    ? "Contract Works SI:"
                    : commercialFamily === "bonds"
                    ? "Guarantee Sum:"
                    : commercialFamily === "healthcare"
                    ? "Annual Medical Limit:"
                    : commercialFamily === "property_package"
                    ? "Total Property SI:"
                    : "Primary GL Limit:"}
                </span>
                <span className="font-bold text-foreground">
                  {isMedMal || isPI || isDO
                    ? (liability.glLimit ? fmtCurr(liability.glLimit) : "—")
                    : isMoney
                    ? fmtCurr(moneyData.transitLimitAot || 50000)
                    : isCredit
                    ? fmtCurr(creditData.insurableTurnover || creditData.annualCreditSales || quoteData.business?.annualRevenue || 10000000)
                    : commercialFamily === "marine"
                    ? fmtCurr(
                        marineShipments[0]?.shipmentType === "single_voyage"
                          ? (marineShipments[0]?.limitPerConveyance || 0)
                          : (marineShipments[0]?.estimatedAnnualTurnover || marineShipments[0]?.limitPerConveyance || 0)
                      )
                    : commercialFamily === "workforce"
                    ? fmtCurr(workforceSchedules.reduce((acc, s) => acc + (Number(s.annualWageroll) || 0), 0) || 500000)
                    : commercialFamily === "engineering"
                    ? (engineeringProjects[0]?.contractWorksValue ? fmtCurr(engineeringProjects[0]?.contractWorksValue) : "—")
                    : commercialFamily === "bonds"
                    ? ((bondsSchedules[0]?.guaranteeAmount || bondsSchedules[0]?.bondAmount) ? fmtCurr(bondsSchedules[0]?.guaranteeAmount || bondsSchedules[0]?.bondAmount) : "—")
                    : commercialFamily === "healthcare"
                    ? (benefitPlans[0]?.overallAnnualLimit ? fmtCurr(benefitPlans[0]?.overallAnnualLimit) : "—")
                    : commercialFamily === "property_package"
                    ? fmtCurr(propertyItems.reduce((acc, it) => acc + (Number(it.sumInsured) || 0), 0) || buildings.reduce((acc, b) => acc + (Number(b.buildingValue) || 0), 0) || 0)
                    : (liability.glLimit ? fmtCurr(liability.glLimit) : "—")}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Annual Revenue:</span>
                <span className="font-medium text-foreground">
                  {business.annualRevenue ? fmtCurr(business.annualRevenue) : "—"}
                </span>
              </div>
              {estimatedPremium > 0 && (
                <div className="flex justify-between text-[11px] pt-1.5 border-t border-border/50">
                  <span className="text-muted-foreground font-medium">Estimated Schedule Premium:</span>
                  <span className="font-bold text-primary">
                    {fmtCurr(estimatedPremium)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

export default function CommercialLines({ onBack, setActivePage: setActivePageProp, clientId, clientBreadcrumbSource }) {
  const { settings }        = useSettings();
  const { symbol }          = useCurrency();
  const clientsRaw          = useAppStore((s) => s.clients);
  const activeClientId      = useAppStore((s) => s.activeClientId);
  const policiesRaw         = useAppStore((s) => s.policies);
  const policyDraft         = useAppStore((s) => s.policyDraft);
  const quoteDrafts         = useAppStore((s) => s.quoteDrafts);
  const setActivePageStore  = useAppStore((s) => s.setActivePage);
  const setPolicyDraft      = useAppStore((s) => s.setPolicyDraft);
  const saveQuoteDraft      = useAppStore((s) => s.saveQuoteDraft);
  const addPolicy           = useAppStore((s) => s.addPolicy);
  const setActivePage       = setActivePageProp ?? setActivePageStore;
  const clients             = useMemo(() => (clientsRaw ?? []).filter((c) => c && c.id), [clientsRaw]);
  const policies            = useMemo(() => (policiesRaw ?? []).filter((p) => p && p.id), [policiesRaw]);
  const policyType          = policyDraft?.policyType || policyDraft?.editingPolicy?.policyType || "commercial";
  const currentClientId     = policyDraft?.clientId || activeClientId || clientId || "";
  const currentClient       = useMemo(
    () => (currentClientId ? clients.find((c) => String(c?.id) === String(currentClientId)) : null)
      ?? (policyDraft?.clientName ? clients.find((c) =>
          c.name === policyDraft.clientName ||
          c.displayName === policyDraft.clientName ||
          c.businessName === policyDraft.clientName ||
          c.fullName === policyDraft.clientName
        ) : null)
      ?? null,
    [clients, currentClientId, policyDraft?.clientName]
  );

  // Derive regionPreset from settings
  const presetFromSettings = useMemo(() => REGION_PRESETS[settings?.regionCode] || REGION_PRESETS.GLOBAL, [settings?.regionCode]);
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

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [currentStep,      setCurrentStep]      = useState(0);
  const [visitedSteps,     setVisitedSteps]     = useState(() => new Set([0]));

  useEffect(() => {
    setVisitedSteps((prev) => {
      const next = new Set(prev);
      next.add(currentStep);
      return next;
    });
  }, [currentStep]);
  const [stepErrors,       setStepErrors]       = useState({});
  const [draftSaved,       setDraftSaved]       = useState(false);
  const [prefillBannerClient, setPrefillBannerClient] = useState("");
  const [prefillDismissed, setPrefillDismissed] = useState(false);

  const prefillSignatureRef = useRef("");
  const isDirtyRef = useRef(false);

  const [quoteData, setQuoteData] = useState(() =>
    policyDraft?.quoteData ?? { setup: {}, business: {}, assets: {}, liability: {}, coverage: {}, eb: {}, marine: {}, foreignWorker: {}, iar: {} }
  );
  const activePolicyType =
    (quoteData.setup?.policyType && !["commercial", "business", "commercial lines", "commerciallines", "others"].includes(quoteData.setup.policyType.toLowerCase())) ? quoteData.setup.policyType :
    (policyDraft?.policyType && !["commercial", "business", "commercial lines", "commerciallines", "others"].includes(policyDraft.policyType.toLowerCase())) ? policyDraft.policyType :
    (policyDraft?.editingPolicy?.policyType && !["commercial", "business", "commercial lines", "commerciallines", "others"].includes(policyDraft.editingPolicy.policyType.toLowerCase())) ? policyDraft.editingPolicy.policyType :
    (quoteData.setup?.policyType && String(quoteData.setup.policyType).toLowerCase() !== "others" ? quoteData.setup.policyType : null) ||
    "Commercial Combined Package";
  const commercialFamily = useMemo(() => getCommercialFamily(activePolicyType), [activePolicyType]);
  const isMedMal = useMemo(() => {
    const pt = String(activePolicyType || "").toLowerCase();
    return pt.includes("malpractice") || pt.includes("medical malpractice");
  }, [activePolicyType]);
  const isPI = useMemo(() => {
    const pt = String(activePolicyType || "").toLowerCase();
    return pt.includes("professional indemnity") || pt.includes("errors & omissions") || pt.includes("e&o") || pt.includes("professional liability");
  }, [activePolicyType]);
  const isDO = useMemo(() => {
    const pt = String(activePolicyType || "").toLowerCase();
    return pt.includes("directors & officers") || pt.includes("d&o") || pt.includes("directors and officers") || pt.includes("management liability");
  }, [activePolicyType]);
  const isMoney = useMemo(() => {
    const pt = String(activePolicyType || "").toLowerCase();
    return pt.includes("money") || pt.includes("cash in transit") || pt.includes("cit") || pt.includes("burglary & money");
  }, [activePolicyType]);
  const isCredit = useMemo(() => {
    const pt = String(activePolicyType || "").toLowerCase();
    return pt.includes("trade credit") || pt.includes("credit insurance") || pt.includes("accounts receivable");
  }, [activePolicyType]);
  const steps = useMemo(() => getCommercialSteps(commercialFamily, activePolicyType), [commercialFamily, activePolicyType]);

  const effectiveGrossPremium = useMemo(() => {
    try {
      const primaryCarrier = quoteData?.setup?.carriers?.find((c) => c?.enabled)?.id || "allianz";
      const rating = calculateCommercialRating(quoteData, primaryCarrier, regionPreset?.code || "MY");
      if (rating?.annual && rating.annual > 0) return rating.annual;
    } catch {}
    return Number(quoteData?.premium || quoteData?.annualPremium || 10000);
  }, [quoteData, regionPreset]);

  const setWizardContext = useAppStore((state) => state.setWizardContext);
  useEffect(() => {
    setWizardContext({
      wizardType: "Commercial Quote",
      currentStepIndex: currentStep,
      currentStepLabel: steps[currentStep]?.label || "Unknown Step",
      totalSteps: steps.length,
      policyType: activePolicyType,
    });
    return () => setWizardContext(null);
  }, [currentStep, activePolicyType, steps, setWizardContext]);
  const autosaveDraftIdRef = useRef(policyDraft?.restoredDraftId || policyDraft?.id || null);
  const draftSessionRef = useRef("");
  const retainEditFlow = policyDraft?.needsTxTypePrompt === true && Boolean(policyDraft?.editingPolicy?.id);
    useEffect(() => {
      const sessionKey = [
        policyDraft?.clientId || "",
        activePolicyType || policyType || "",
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
    }, [policyDraft?.clientId, policyDraft?.editingPolicy?.id, policyDraft?.forceNewDraftId, policyDraft?.restoredDraftId, activePolicyType, policyType]);

  const policy = quoteData.policy || {};

  const [completion, setCompletion] = useState(() => {
    const qd = policyDraft?.quoteData;
    if (!qd) return { setup:"empty", business:"empty", assets:"empty", liability:"empty", coverage:"empty", review:"empty" };
    return {
      setup:    HAS_DATA(qd.setup)    ? "complete" : "empty",
      business: HAS_DATA(qd.business) ? "complete" : "empty",
      assets:   HAS_DATA(qd.assets)   ? "complete" : "empty",
      liability:HAS_DATA(qd.liability)? "complete" : "empty",
      coverage: HAS_DATA(qd.coverage) ? "complete" : "empty",
      review:   "empty",
    };
  });

  useEffect(() => {
    if (policyDraft?.editingPolicy?.id) return;

    const selectedClientId = activeClientId || policyDraft?.clientId || clientId;
    const selectedClient = clients.find((c) => String(c.id) === String(selectedClientId)) ?? null;
    const clientVer = selectedClient?.updatedAt || selectedClient?.updated_at || "";
    const signature = `${selectedClient?.id || ""}:${clientVer}:${policyType}`;

    if (!selectedClient) {
      if (prefillSignatureRef.current) {
        setQuoteData((prev) => ({
          ...prev,
          business: {
            ...(prev.business || {}),
            businessName: "",
            industry: "",
            annualRevenue: "",
            employeeCount: "",
            businessDescription: "",
            operations: "",
            priorInsurer: "",
            riskAddress: "",
            riskCity: "",
            riskState: "",
            riskPostal: "",
          },
        }));
      }

      prefillSignatureRef.current = "";
      if (policyDraft?.clientName || policyDraft?.clientPhone || policyDraft?.clientEmail || policyDraft?.clientIdType || policyDraft?.clientIdNo) {
        setPolicyDraft?.({
          ...policyDraft,
          clientName: "",
          clientPhone: "",
          clientEmail: "",
          clientIdType: "",
          clientIdNo: "",
        });
      }
      setPrefillBannerClient("");
      setPrefillDismissed(false);
      return;
    }

    if (prefillSignatureRef.current === signature) return;

    const prefill = prefillFromClient(selectedClient, policyType, regionPreset.country);

    setQuoteData((prev) => {
      const nextSetup = {
        ...(prev.setup || {}),
        policyType: prev.setup?.policyType || policyDraft?.policyType || policyType || "Commercial Combined Package",
      };

      const isWorkforcePolicy = commercialFamily === "workforce" || (activePolicyType || policyType || "").toLowerCase().includes("worker") || (activePolicyType || policyType || "").toLowerCase().includes("workmen") || (activePolicyType || policyType || "").toLowerCase().includes("fwcs") || (activePolicyType || policyType || "").toLowerCase().includes("skhppa") || (activePolicyType || policyType || "").toLowerCase().includes("employer's liability") || (activePolicyType || policyType || "").toLowerCase().includes("employers liability");
      const isForeignWorker = (activePolicyType || policyType || "").toLowerCase().includes("foreign") || (activePolicyType || policyType || "").toLowerCase().includes("fwcs") || (activePolicyType || policyType || "").toLowerCase().includes("skhppa");

      const defaultStatute = isForeignWorker
        ? "FWCS (Foreign Workers)"
        : ((activePolicyType || policyType || "").toLowerCase().includes("workmen") ? "Workmen's Compensation Act 1952" : "SOCSO / PERKESO");

      const existingWf = safeArray(prev.commercialWorkforceSchedules || prev.workforceSchedules || quoteData?.commercialWorkforceSchedules);
      const nextWorkforce = existingWf.length > 0 ? existingWf : (isWorkforcePolicy ? [
        {
          id: uid(),
          occupationTier: "class_1_clerical",
          jobDescription: "General Staff & Operations",
          employeeHeadcount: 5,
          annualWageroll: 180000,
          ratePct: 0.85,
          calculatedPremium: 1530,
          statutoryActCode: defaultStatute,
          medicalExpenseLimit: 25000,
        },
        {
          id: uid(),
          occupationTier: "class_2_supervisory",
          jobDescription: "General Staff & Operations",
          employeeHeadcount: 5,
          annualWageroll: 180000,
          ratePct: 0.85,
          calculatedPremium: 1530,
          statutoryActCode: defaultStatute,
          medicalExpenseLimit: 25000,
        },
        {
          id: uid(),
          occupationTier: "class_3_manual",
          jobDescription: "General Staff & Operations",
          employeeHeadcount: 5,
          annualWageroll: 180000,
          ratePct: 0.85,
          calculatedPremium: 1530,
          statutoryActCode: defaultStatute,
          medicalExpenseLimit: 25000,
        },
        {
          id: uid(),
          occupationTier: "class_4_hazardous",
          jobDescription: "General Staff & Operations",
          employeeHeadcount: 5,
          annualWageroll: 180000,
          ratePct: 0.85,
          calculatedPremium: 1530,
          statutoryActCode: isForeignWorker ? "SKHPPA" : defaultStatute,
          medicalExpenseLimit: 25000,
        },
      ] : []);

      const wfHeadcount = nextWorkforce.reduce((acc, r) => acc + (Number(r.employeeHeadcount) || 0), 0);

      const nextBusiness = {
        ...(prev.business || {}),
        businessName: prefill.businessName || prev.business?.businessName || "",
        businessRegistration: prefill.businessRegistration || prefill.clientIdNo || prev.business?.businessRegistration || "",
        industry: prefill.industry || prev.business?.industry || prev.business?.industryType || "",
        industryType: prefill.industry || prev.business?.industryType || prev.business?.industry || "",
        annualRevenue: prefill.annualRevenue || prev.business?.annualRevenue || "",
        employeeCount: prefill.employeeCount || prev.business?.employeeCount || (isWorkforcePolicy ? String(wfHeadcount || 20) : ""),
        businessDescription: prefill.businessDescription || prev.business?.businessDescription || "",
        operations: prefill.businessDescription || prev.business?.operations || "",
        priorInsurer: prefill.priorInsurer || prev.business?.priorInsurer || "",
        riskAddress: prefill.riskAddress || prev.business?.riskAddress || "",
        riskCity: prefill.riskCity || prev.business?.riskCity || "",
        riskState: prefill.riskState || prev.business?.riskState || "",
        riskPostal: prefill.riskPostal || prev.business?.riskPostal || "",
        effectiveDate: prev.business?.effectiveDate || prefill.effectiveDate,
        expiryDate: prev.business?.expiryDate || prefill.expiryDate,
        internalNotes: selectedClient.internalNotes || selectedClient.notes || prev.business?.internalNotes || "",
      };

      const nextAssets = {
        ...(prev.assets || {}),
        buildings: (prev.assets?.buildings && prev.assets.buildings.length > 0)
          ? [
              {
                ...prev.assets.buildings[0],
                address: prefill.riskAddress || prev.assets.buildings[0].address || "Lot 12, Seksyen 15 Industrial Zone",
                city: prefill.riskCity || prev.assets.buildings[0].city || "Shah Alam",
                state: prefill.riskState || prev.assets.buildings[0].state || "Selangor",
                postal: prefill.riskPostal || prev.assets.buildings[0].postal || "40200",
                occupancy: prefill.industry ? `${prefill.industry} Facility` : (prev.assets.buildings[0].occupancy || "Logistics Warehouse & Hub"),
              },
              ...prev.assets.buildings.slice(1),
            ]
          : [
              {
                id: uid(),
                address: prefill.riskAddress || "Lot 12, Seksyen 15 Industrial Zone",
                city: prefill.riskCity || "Shah Alam",
                state: prefill.riskState || "Selangor",
                postal: prefill.riskPostal || "40200",
                buildingValue: "6000000",
                contentsValue: "2500000",
                occupancy: prefill.industry ? `${prefill.industry} Facility` : "Logistics Warehouse & Hub",
                sqFt: "45000",
                construction: "Steel Frame",
                roof: "Metal",
                sprinkler: true,
                builtYear: "2019",
              },
            ],
        stock: {
          value: prev.assets?.stock?.value || "2500000",
          description: prev.assets?.stock?.description || (prefill.industry ? `${prefill.industry} Inventory / Stock` : "Logistics Warehouse Inventory / Stock"),
        },
      };

      const effectiveType = activePolicyType || policyType || "";
      const currentFamily = getCommercialFamily(effectiveType);
      const regKey = String(regionPreset?.code || "MY").toUpperCase();
      const isProductPolicy = effectiveType.toLowerCase().includes("product");
      const isMedMalPolicy = effectiveType.toLowerCase().includes("malpractice");
      const isPIPolicy = effectiveType.toLowerCase().includes("professional indemnity") || effectiveType.toLowerCase().includes("errors & omissions") || effectiveType.toLowerCase().includes("e&o") || effectiveType.toLowerCase().includes("professional liability");
      const isDOPolicy = effectiveType.toLowerCase().includes("directors & officers") || effectiveType.toLowerCase().includes("d&o") || effectiveType.toLowerCase().includes("directors and officers") || effectiveType.toLowerCase().includes("management liability");
      const isMoneyPolicy = effectiveType.toLowerCase().includes("money") || effectiveType.toLowerCase().includes("cash in transit") || effectiveType.toLowerCase().includes("cit") || effectiveType.toLowerCase().includes("burglary & money");
      const isCreditPolicy = effectiveType.toLowerCase().includes("trade credit") || effectiveType.toLowerCase().includes("credit insurance") || effectiveType.toLowerCase().includes("accounts receivable");
      const isPropertyPolicy = currentFamily === "property_package" && !isMedMalPolicy && !isPIPolicy && !isDOPolicy && !isMoneyPolicy && !isCreditPolicy;
      const isMarinePolicy = currentFamily === "marine";
      const isLiabilityPolicy = currentFamily === "liability";
      const isBondPolicy = currentFamily === "bonds";

      const isEngineeringPolicy = currentFamily === "engineering";

      const nextLiability = isMedMalPolicy ? {
        ...(prev.liability || {}),
        glLimit: prev.liability?.glLimit || "1000000",
        aggregateLimit: prev.liability?.aggregateLimit || "2000000",
        coverageTrigger: prev.liability?.coverageTrigger || "claims_made",
        deductible: prev.liability?.deductible || "2500",
        retroactiveDate: prev.liability?.retroactiveDate || nextBusiness.effectiveDate || new Date().toISOString().slice(0, 10),
        claimsHistory: prev.liability?.claimsHistory || "None in 5 years",
        employersLiability: false,
        hasWc: false,
        hasUmbrella: false,
        goodSamaritan: prev.liability?.goodSamaritan !== false,
        inquestDefense: prev.liability?.inquestDefense !== false,
        recordsDefense: prev.liability?.recordsDefense !== false,
        confidentialityDefense: prev.liability?.confidentialityDefense !== false,
        defamationDefense: prev.liability?.defamationDefense !== false,
        crossInfection: prev.liability?.crossInfection !== false,
        telemedicineRider: prev.liability?.telemedicineRider !== false,
        emergencyDefibrillator: prev.liability?.emergencyDefibrillator !== false,
      } : isPIPolicy ? {
        ...(prev.liability || {}),
        glLimit: prev.liability?.glLimit || "2000000",
        aggregateLimit: prev.liability?.aggregateLimit || "4000000",
        coverageTrigger: prev.liability?.coverageTrigger || "claims_made",
        deductible: prev.liability?.deductible || "2500",
        retroactiveDate: prev.liability?.retroactiveDate || nextBusiness.effectiveDate || new Date().toISOString().slice(0, 10),
        claimsHistory: prev.liability?.claimsHistory || "None in 5 years",
        employersLiability: false,
        hasWc: false,
        hasUmbrella: false,
        lossOfDocuments: prev.liability?.lossOfDocuments !== false,
        defamationDefense: prev.liability?.defamationDefense !== false,
        ipInfringement: prev.liability?.ipInfringement !== false,
        confidentialityDefense: prev.liability?.confidentialityDefense !== false,
        dishonestyDefense: prev.liability?.dishonestyDefense !== false,
        inquiryDefense: prev.liability?.inquiryDefense !== false,
        mitigationCosts: prev.liability?.mitigationCosts !== false,
      } : isDOPolicy ? {
        ...(prev.liability || {}),
        glLimit: prev.liability?.glLimit || "2000000",
        aggregateLimit: prev.liability?.aggregateLimit || "2000000",
        coverageTrigger: "claims_made",
        deductible: prev.liability?.deductible || "2500",
        retroactiveDate: prev.liability?.retroactiveDate || nextBusiness.effectiveDate || new Date().toISOString().slice(0, 10),
        claimsHistory: prev.liability?.claimsHistory || "None in 5 years",
        employersLiability: false,
        hasWc: false,
        hasUmbrella: false,
        officialInvestigation: prev.liability?.officialInvestigation !== false,
        eplExtension: prev.liability?.eplExtension !== false,
        crisisManagement: prev.liability?.crisisManagement !== false,
        corporateManslaughter: prev.liability?.corporateManslaughter !== false,
        extraditionDefense: prev.liability?.extraditionDefense !== false,
        pollutionDefense: prev.liability?.pollutionDefense !== false,
        sideACoverage: true,
        sideBCoverage: true,
        sideCCoverage: true,
      } : isMoneyPolicy ? {
        ...(prev.liability || {}),
        glLimit: "0",
        aggregateLimit: "0",
        coverageTrigger: prev.liability?.coverageTrigger || "losses_discovered_7d",
        deductible: prev.liability?.deductible || "250",
        claimsHistory: prev.liability?.claimsHistory || "None in 5 years",
        employersLiability: false,
        hasWc: false,
        hasUmbrella: false,
        safeKeyWarranty: prev.liability?.safeKeyWarranty !== false,
        escortWarranty: prev.liability?.escortWarranty !== false,
        booksWarranty: prev.liability?.booksWarranty !== false,
        assaultRider: prev.liability?.assaultRider !== false,
        clothingDamage: prev.liability?.clothingDamage !== false,
        duressExtortion: prev.liability?.duressExtortion !== false,
        auditVerification: prev.liability?.auditVerification || "Daily Cash Balance Reconciliation",
      } : isCreditPolicy ? {
        ...(prev.liability || {}),
        glLimit: "0",
        aggregateLimit: "0",
        coverageTrigger: "insolvency_protracted_default",
        deductible: prev.liability?.deductible || (regKey === "IN" ? "150000" : "25000"),
        nqlThreshold: prev.liability?.nqlThreshold || (regKey === "IN" ? "25000" : "5000"),
        annualAggregateDeductible: prev.liability?.annualAggregateDeductible || (regKey === "IN" ? "150000" : "25000"),
        claimsHistory: prev.liability?.claimsHistory || "None in 5 years",
        employersLiability: false,
        hasWc: false,
        hasUmbrella: false,
        debtCollectionWarranty: prev.liability?.debtCollectionWarranty !== false,
        retentionOfTitleWarranty: prev.liability?.retentionOfTitleWarranty !== false,
        standstillNoticeWarranty: prev.liability?.standstillNoticeWarranty !== false,
        discretionaryLimitWarranty: prev.liability?.discretionaryLimitWarranty !== false,
        hasPoliticalRisk: prev.liability?.hasPoliticalRisk !== false,
        hasPreShipment: Boolean(prev.liability?.hasPreShipment),
      } : {
        ...(prev.liability || {}),
        glLimit: prev.liability?.glLimit || "2000000",
        aggregateLimit: prev.liability?.aggregateLimit || prev.liability?.liabilityLimitAgg || prev.liability?.glLimit || "2000000",
        claimsHistory: prev.liability?.claimsHistory || "None in 5 years",
        employersLiability: prev.liability?.employersLiability ?? (currentFamily === "workforce"),
        hasWc: prev.liability?.hasWc ?? (currentFamily === "workforce"),
      };

      const nextCoverage = {
        ...(prev.coverage || {}),
        medicalMalpractice: isMedMalPolicy,
        professionalLiab: isPIPolicy,
        directorsOfficers: isDOPolicy,
        moneyInsurance: isMoneyPolicy,
        tradeCredit: isCreditPolicy,
        propertyDamage: isPropertyPolicy ? (prev.coverage?.propertyDamage ?? true) : false,
        businessIncome: isPropertyPolicy ? (prev.coverage?.businessIncome ?? true) : false,
        publicLiability: (isMedMalPolicy || isPIPolicy || isDOPolicy || isMoneyPolicy || isCreditPolicy) ? false : (isLiabilityPolicy ? (prev.coverage?.publicLiability ?? true) : false),
        productLiability: isProductPolicy ? (prev.coverage?.productLiability ?? true) : false,
        goodsInTransit: isMarinePolicy ? (prev.coverage?.goodsInTransit ?? true) : false,
        bondSurety: isBondPolicy ? (prev.coverage?.bondSurety ?? true) : false,
      };
      const medBenchmark = REGION_MEDMAL_BENCHMARKS?.[regKey] || REGION_MEDMAL_BENCHMARKS?.GLOBAL;
      const starterCouncil = regKey === "SG" ? "SMC / Singapore Medical Council"
        : regKey === "US" ? "State Medical Board / FSMB"
        : regKey === "UK" ? "GMC / General Medical Council"
        : regKey === "UAE" ? "DHA / DoH / MOHAP"
        : regKey === "IN" ? "NMC / State Medical Council"
        : regKey === "PH" ? "PRC / Board of Medicine"
        : "MMC / Malaysian Medical Council";
      const starterRate = medBenchmark?.rates?.gp || 3200;
      const starterLimit = regKey === "IN" ? 10000000 : 1000000;

      const starterMedPractitioners = isMedMalPolicy && (!prev.commercialMedicalPractitioners || prev.commercialMedicalPractitioners.length === 0)
        ? [
            {
              id: crypto.randomUUID ? crypto.randomUUID() : "med_1",
              categoryName: "General Practitioners (GPs) / Medical Officers",
              headcount: 2,
              registrationCouncil: starterCouncil,
              limitPerPractitioner: starterLimit,
              annualPremiumPerPractitioner: starterRate,
            },
          ]
        : (prev.commercialMedicalPractitioners || []);

      const starterPractice = isPIPolicy && (!prev.commercialProfessionalPractice || !prev.commercialProfessionalPractice.discipline)
        ? {
            discipline: "IT & Software Development / Cybersecurity / SaaS",
            regulatoryCouncil: "",
            annualFeeTurnover: Number(prefill.annualRevenue) || 500000,
            largestContractValue: "",
            usExposurePct: "",
            subcontractorPct: "",
            partnerCount: "",
            qualifiedStaffCount: "",
            territorialScope: "Domestic & Principal Territory Only",
            jurisdictionScope: "Domestic",
            staffRoster: [
              { id: "tier_1", tierName: "Partners, Directors & Principals", headcount: "", qualifications: "Fully Qualified / Certified Practicing", avgExperienceYears: "" },
              { id: "tier_2", tierName: "Senior Qualified Consultants / Associates", headcount: "", qualifications: "Degree / Professional Accreditation", avgExperienceYears: "" },
              { id: "tier_3", tierName: "Technical & Junior Staff", headcount: "", qualifications: "Technical Support / Analyst", avgExperienceYears: "" },
            ],
          }
        : (prev.commercialProfessionalPractice || {});

      const starterDO = isDOPolicy && (!prev.commercialDirectorsOfficers || !prev.commercialDirectorsOfficers.companyStructure)
        ? {
            companyStructure: "Private Limited Company (Sdn Bhd / Ltd / LLC)",
            totalAssets: "",
            totalLiabilities: "",
            annualRevenue: Number(prefill.annualRevenue) || 1000000,
            netProfit: "",
            solvencyStatus: "Confirmed Solvent & Profitable / Positive Operating Cash Flow",
            usSecuritiesExposurePct: "",
            maActivity: "None Contemplated (Stable Ongoing Capital Structure)",
            shareholderCount: "",
            boardRoster: [
              { id: "do_1", name: "", role: "Executive Chairman / Board Chair", qualifications: "Fellow Director / Institute of Directors", tenureYears: "", shareholdingPct: "" },
              { id: "do_2", name: "", role: "Chief Executive Officer (CEO) / Managing Director", qualifications: "Degree / C-Suite Executive", tenureYears: "", shareholdingPct: "" },
              { id: "do_3", name: "", role: "Chief Financial Officer (CFO) / Finance Director", qualifications: "Chartered Accountant (CA / CPA)", tenureYears: "", shareholdingPct: "" },
              { id: "do_4", name: "", role: "Independent Non-Executive Director (INED)", qualifications: "Senior Professional / Industry Leader", tenureYears: "", shareholdingPct: "" },
            ],
          }
        : (prev.commercialDirectorsOfficers || {});

      const starterMoney = isMoneyPolicy && (!prev.commercialMoneyInsurance || !prev.commercialMoneyInsurance.transitLimitAot)
        ? {
            transitLimitAot: 50000,
            estimatedAnnualCarrying: 1200000,
            escortProtocol: "dual_employee",
            transitRoute: "Bank to Office & Client Collections",
            transitFrequency: "Weekly / Twice Weekly",
            transitRadiusKm: 25,
            safeLimitOutsideHours: 50000,
            tillLimitBusinessHours: 20000,
            outsideSafeLockedDrawer: 5000,
            custodyPrivateResidence: 10000,
            safeMakeModel: "Chubb Viper / Chubbsafes Fortress",
            safeBurglaryRating: "class_1",
            safeLockType: "key_combination",
            safeAnchored: true,
            safeAlarmLinked: true,
            damageToSafeLimit: 10000,
            assaultRiderLimit: 25000,
            cashierHeadcount: 2,
          }
        : (prev.commercialMoneyInsurance || {});

      const starterCredit = isCreditPolicy && (!prev.commercialTradeCredit || !prev.commercialTradeCredit.insurableTurnover)
        ? {
            insurableTurnover: prefill.annualRevenue || "",
            annualCreditSales: prefill.annualRevenue || "",
            domesticSalesPct: "",
            exportSalesPct: "",
            maxCreditDays: "60_days",
            discretionaryCreditLimit: "",
            avgDsoDays: "",
            waitingPeriod: "90_days",
            indemnityPercentage: 90,
            hasInsolvency: true,
            hasProtractedDefault: true,
            hasPoliticalRisk: true,
            hasPreShipment: false,
            nqlThreshold: "",
            annualAggregateDeductible: "",
            pastBadDebtLosses: "",
            currentOverdueDebts: "",
            namedBuyers: [],
          }
        : (prev.commercialTradeCredit || {});

      const medWfSync = (isMedMalPolicy || isPIPolicy || isDOPolicy || isMoneyPolicy || isCreditPolicy) ? [] : nextWorkforce;

      return {
        ...prev,
        setup: nextSetup,
        policy: {
          ...(prev.policy || {}),
          insured_name: prefill.clientName || prev.policy?.insured_name || "",
          insured_ic: prefill.clientIdNo || prev.policy?.insured_ic || "",
          insured_phone: prefill.clientPhone || prev.policy?.insured_phone || "",
          insured_email: prefill.clientEmail || prev.policy?.insured_email || "",
        },
        business: nextBusiness,
        assets: (isMedMalPolicy || isPIPolicy || isDOPolicy || isMoneyPolicy || isCreditPolicy) ? { ...nextAssets, propertyItems: [] } : nextAssets,
        liability: nextLiability,
        coverage: nextCoverage,
        commercialPropertyItems: (isMedMalPolicy || isPIPolicy || isDOPolicy || isMoneyPolicy || isCreditPolicy) ? [] : (prev.commercialPropertyItems || []),
        propertyItems: (isMedMalPolicy || isPIPolicy || isDOPolicy || isMoneyPolicy || isCreditPolicy) ? [] : (prev.propertyItems || []),
        commercialMedicalPractitioners: isMedMalPolicy ? starterMedPractitioners : prev.commercialMedicalPractitioners,
        medicalPractitioners: isMedMalPolicy ? starterMedPractitioners : prev.medicalPractitioners,
        commercialProfessionalPractice: isPIPolicy ? starterPractice : prev.commercialProfessionalPractice,
        professionalPractice: isPIPolicy ? starterPractice : prev.professionalPractice,
        practiceProfile: isPIPolicy ? starterPractice : prev.practiceProfile,
        commercialDirectorsOfficers: isDOPolicy ? starterDO : prev.commercialDirectorsOfficers,
        directorsOfficers: isDOPolicy ? starterDO : prev.directorsOfficers,
        commercialMoneyInsurance: isMoneyPolicy ? starterMoney : prev.commercialMoneyInsurance,
        moneyInsurance: isMoneyPolicy ? starterMoney : prev.moneyInsurance,
        commercialTradeCredit: isCreditPolicy ? starterCredit : prev.commercialTradeCredit,
        tradeCredit: isCreditPolicy ? starterCredit : prev.tradeCredit,
        commercialWorkforceSchedules: medWfSync,
        workforceSchedules: medWfSync,
        wcOccupations: medWfSync,
      };
    });

    setCompletion({
      setup: "complete",
      business: "complete",
      assets: "complete",
      liability: "complete",
      coverage: "complete",
      review: "empty",
    });

    setPolicyDraft?.({
      ...policyDraft,
      clientId: prefill.clientId,
      clientName: prefill.clientName,
      clientPhone: prefill.clientPhone,
      clientEmail: prefill.clientEmail,
      clientIdType: prefill.clientIdType,
      clientIdNo: prefill.clientIdNo,
    });

    prefillSignatureRef.current = signature;
    setPrefillBannerClient(prefill.clientName || getDisplayName(selectedClient));
    setPrefillDismissed(false);
  }, [activeClientId, clientId, clients, policyDraft?.clientId, policyDraft?.editingPolicy?.id, policyType, regionPreset.country, setPolicyDraft]);

  // ── Pre-fill with clientId prop if provided ────────────────────────────
  useEffect(() => {
    if (!clientId || policyDraft?.clientId === clientId) return;
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    
    setPolicyDraft?.({
      ...policyDraft,
      clientId: client.id,
      clientName: getDisplayName(client),
      clientPhone: client.phone || "",
      clientEmail: client.email || "",
      clientIdType: client.idType || "",
      clientIdNo: client.idNumber || "",
    });
  }, [clientId, clients, policyDraft, setPolicyDraft]);

  // Auto-restore the latest saved commercial draft for this client.
  useEffect(() => {
    if (!policyDraft?.clientId || policyDraft?.forceNewDraftId) return;
    const normalizedPolicyType = String(policyType || "").toLowerCase();
    const hasLiveData = policyDraft.quoteData &&
      Object.values(policyDraft.quoteData).some(
        (v) => v && typeof v === "object" && Object.keys(v).length > 0
      );
    if (hasLiveData) return;
    const candidateDrafts = Object.values(quoteDrafts)
      .filter((d) => d.clientId === policyDraft.clientId)
      .filter((d) => {
        const draftType = String(d.policyType || "").toLowerCase();
        return isCommercialType(draftType);
      });
    const isRestoredPI = isPI || normalizedPolicyType.includes("indemnity");
    const isRestoredMedMal = isMedMal || normalizedPolicyType.includes("malpractice");
    const isRestoredDO = isDO || normalizedPolicyType.includes("directors") || normalizedPolicyType.includes("d&o");
    const isRestoredMoney = isMoney || normalizedPolicyType.includes("money") || normalizedPolicyType.includes("cash in transit") || normalizedPolicyType.includes("cit");
    const isRestoredCredit = isCredit || normalizedPolicyType.includes("trade credit") || normalizedPolicyType.includes("credit insurance") || normalizedPolicyType.includes("accounts receivable");

    const exactMatches = candidateDrafts.filter((d) => {
      const draftType = String(d.policyType || "").toLowerCase();
      return draftType === normalizedPolicyType ||
        (isRestoredPI && draftType.includes("indemnity")) ||
        (isRestoredMedMal && draftType.includes("malpractice")) ||
        (isRestoredDO && (draftType.includes("directors") || draftType.includes("d&o"))) ||
        (isRestoredMoney && (draftType.includes("money") || draftType.includes("cash in transit") || draftType.includes("cit"))) ||
        (isRestoredCredit && (draftType.includes("trade credit") || draftType.includes("credit insurance") || draftType.includes("accounts receivable")));
    });
    const saved = (exactMatches.length > 0 ? exactMatches : candidateDrafts)
      .sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt))[0];

    if (saved && saved.quoteData) {
      const mergedQuoteData = { ...saved.quoteData };
      const targetClient = (policyDraft?.clientId ? clients.find((c) => String(c.id) === String(policyDraft.clientId)) : null)
        ?? (clientId ? clients.find((c) => String(c.id) === String(clientId)) : null)
        ?? null;
      let livePrefill = null;
      if (targetClient) {
        livePrefill = prefillFromClient(targetClient, regionPreset.country);
        mergedQuoteData.business = {
          ...(mergedQuoteData.business || {}),
          businessName: livePrefill.businessName || mergedQuoteData.business?.businessName || "",
          businessRegistration: livePrefill.businessRegistration || livePrefill.clientIdNo || mergedQuoteData.business?.businessRegistration || "",
          industry: livePrefill.industry || mergedQuoteData.business?.industry || mergedQuoteData.business?.industryType || saved.industryType || saved.industry_type || "",
          industryType: livePrefill.industry || mergedQuoteData.business?.industry || mergedQuoteData.business?.industryType || saved.industryType || saved.industry_type || "",
          annualRevenue: livePrefill.annualRevenue || mergedQuoteData.business?.annualRevenue || "",
          employeeCount: livePrefill.employeeCount || mergedQuoteData.business?.employeeCount || "",
          riskAddress: livePrefill.riskAddress || mergedQuoteData.business?.riskAddress || "",
          riskCity: livePrefill.riskCity || mergedQuoteData.business?.riskCity || "",
          riskState: livePrefill.riskState || mergedQuoteData.business?.riskState || "",
          riskPostal: livePrefill.riskPostal || mergedQuoteData.business?.riskPostal || "",
        };
      }

      const isDraftPI = isRestoredPI || String(saved.policyType || "").toLowerCase().includes("indemnity");
      const isDraftMedMal = isRestoredMedMal || String(saved.policyType || "").toLowerCase().includes("malpractice");
      const isDraftDO = isRestoredDO || String(saved.policyType || "").toLowerCase().includes("directors") || String(saved.policyType || "").toLowerCase().includes("d&o");
      const isDraftMoney = isRestoredMoney || String(saved.policyType || "").toLowerCase().includes("money") || String(saved.policyType || "").toLowerCase().includes("cash in transit") || String(saved.policyType || "").toLowerCase().includes("cit");
      const isDraftCredit = isRestoredCredit || String(saved.policyType || "").toLowerCase().includes("trade credit") || String(saved.policyType || "").toLowerCase().includes("credit insurance") || String(saved.policyType || "").toLowerCase().includes("accounts receivable");

      if (isDraftPI || isDraftMedMal || isDraftDO || isDraftMoney || isDraftCredit) {
        mergedQuoteData.commercialPropertyItems = [];
        mergedQuoteData.propertyItems = [];
        mergedQuoteData.commercialWorkforceSchedules = [];
        mergedQuoteData.workforceSchedules = [];
        mergedQuoteData.wcOccupations = [];
        if (mergedQuoteData.assets) {
          mergedQuoteData.assets.propertyItems = [];
        }
      }

      if (isDraftPI && (!mergedQuoteData.commercialProfessionalPractice || !mergedQuoteData.commercialProfessionalPractice.discipline)) {
        mergedQuoteData.commercialProfessionalPractice = {
          discipline: "IT & Software Development / Cybersecurity / SaaS",
          regulatoryCouncil: "",
          annualFeeTurnover: Number(livePrefill?.annualRevenue) || 500000,
          largestContractValue: "",
          usExposurePct: "",
          subcontractorPct: "",
          partnerCount: "",
          qualifiedStaffCount: "",
          territorialScope: "Domestic & Principal Territory Only",
          jurisdictionScope: "Domestic",
          staffRoster: [
            { id: "tier_1", tierName: "Partners, Directors & Principals", headcount: "", qualifications: "Fully Qualified / Certified Practicing", avgExperienceYears: "" },
            { id: "tier_2", tierName: "Senior Qualified Consultants / Associates", headcount: "", qualifications: "Degree / Professional Accreditation", avgExperienceYears: "" },
            { id: "tier_3", tierName: "Technical & Junior Staff", headcount: "", qualifications: "Technical Support / Analyst", avgExperienceYears: "" },
          ],
        };
      }

      if (isDraftDO && (!mergedQuoteData.commercialDirectorsOfficers || !mergedQuoteData.commercialDirectorsOfficers.companyStructure)) {
        mergedQuoteData.commercialDirectorsOfficers = {
          companyStructure: "Private Limited Company (Sdn Bhd / Ltd / LLC)",
          totalAssets: "",
          totalLiabilities: "",
          annualRevenue: Number(livePrefill?.annualRevenue) || 1000000,
          netProfit: "",
          solvencyStatus: "Confirmed Solvent & Profitable / Positive Operating Cash Flow",
          usSecuritiesExposurePct: "",
          maActivity: "None Contemplated (Stable Ongoing Capital Structure)",
          shareholderCount: "",
          boardRoster: [
            { id: "do_1", name: "", role: "Executive Chairman / Board Chair", qualifications: "Fellow Director / Institute of Directors", tenureYears: "", shareholdingPct: "" },
            { id: "do_2", name: "", role: "Chief Executive Officer (CEO) / Managing Director", qualifications: "Degree / C-Suite Executive", tenureYears: "", shareholdingPct: "" },
            { id: "do_3", name: "", role: "Chief Financial Officer (CFO) / Finance Director", qualifications: "Chartered Accountant (CA / CPA)", tenureYears: "", shareholdingPct: "" },
            { id: "do_4", name: "", role: "Independent Non-Executive Director (INED)", qualifications: "Senior Professional / Industry Leader", tenureYears: "", shareholdingPct: "" },
          ],
        };
        mergedQuoteData.directorsOfficers = mergedQuoteData.commercialDirectorsOfficers;
      }

      if (isDraftMoney && (!mergedQuoteData.commercialMoneyInsurance || !mergedQuoteData.commercialMoneyInsurance.transitLimitAot)) {
        mergedQuoteData.commercialMoneyInsurance = {
          transitLimitAot: 50000,
          estimatedAnnualCarrying: 1200000,
          escortProtocol: "dual_employee",
          transitRoute: "Bank to Office & Client Collections",
          transitFrequency: "Weekly / Twice Weekly",
          transitRadiusKm: 25,
          safeLimitOutsideHours: 50000,
          tillLimitBusinessHours: 20000,
          outsideSafeLockedDrawer: 5000,
          custodyPrivateResidence: 10000,
          safeMakeModel: "Chubb Viper / Chubbsafes Fortress",
          safeBurglaryRating: "class_1",
          safeLockType: "key_combination",
          safeAnchored: true,
          safeAlarmLinked: true,
          damageToSafeLimit: 10000,
          assaultRiderLimit: 25000,
          cashierHeadcount: 2,
        };
        mergedQuoteData.moneyInsurance = mergedQuoteData.commercialMoneyInsurance;
      }

      if (isDraftCredit && (!mergedQuoteData.commercialTradeCredit || !mergedQuoteData.commercialTradeCredit.insurableTurnover)) {
        mergedQuoteData.commercialTradeCredit = {
          insurableTurnover: livePrefill?.annualRevenue || "",
          annualCreditSales: livePrefill?.annualRevenue || "",
          domesticSalesPct: "",
          exportSalesPct: "",
          maxCreditDays: "60_days",
          discretionaryCreditLimit: "",
          avgDsoDays: "",
          waitingPeriod: "90_days",
          indemnityPercentage: 90,
          hasInsolvency: true,
          hasProtractedDefault: true,
          hasPoliticalRisk: true,
          hasPreShipment: false,
          nqlThreshold: "",
          annualAggregateDeductible: "",
          pastBadDebtLosses: "",
          currentOverdueDebts: "",
          namedBuyers: [],
        };
        mergedQuoteData.tradeCredit = mergedQuoteData.commercialTradeCredit;
      }

      autosaveDraftIdRef.current = saved.id || autosaveDraftIdRef.current;
      setPolicyDraft?.({
        ...policyDraft,
        quoteData: mergedQuoteData,
        _restoredAt: saved.savedAt,
        restoredDraftId: saved.id,
        currentStep: saved.currentStep ?? 0,
        needsTxTypePrompt: retainEditFlow,
        editingPolicy: retainEditFlow ? policyDraft?.editingPolicy : null,
      });
      setQuoteData(mergedQuoteData);
      setCurrentStep(Number.isFinite(Number(saved.currentStep)) ? Number(saved.currentStep) : 0);
    }
  }, []);

  useEffect(() => {
    if (!policyDraft?.editingPolicy?.id) return;

    const existingPolicy = policies.find((p) => p.id === policyDraft.editingPolicy.id);
    if (!existingPolicy) {
      console.warn("[CommercialLines] Editing policy not found:", policyDraft.editingPolicy.id);
      return;
    }

    const loadedQuoteData = {
      ...(existingPolicy.quoteData || {}),
      setup: existingPolicy.quoteData?.setup || existingPolicy.setup || {},
      business: existingPolicy.quoteData?.business || existingPolicy.business || {},
      assets: existingPolicy.quoteData?.assets || existingPolicy.assets || {},
      liability: existingPolicy.quoteData?.liability || existingPolicy.liability || {},
      coverage: existingPolicy.quoteData?.coverage || existingPolicy.coverage || {},
      policy: existingPolicy.quoteData?.policy || existingPolicy.policyData || {},
      eb: existingPolicy.quoteData?.eb || {},
      marine: existingPolicy.quoteData?.marine || {},
      foreignWorker: existingPolicy.quoteData?.foreignWorker || {},
      iar: existingPolicy.quoteData?.iar || {},
    };

    const draftQuoteData = policyDraft?.quoteData;
    const hasDraftData =
      draftQuoteData &&
      Object.values(draftQuoteData).some(
        (v) => v && typeof v === "object" && Object.keys(v).length > 0
      );

    const resolvedQuoteData = hasDraftData
      ? {
          ...loadedQuoteData,
          ...draftQuoteData,
          setup: pickNonEmpty(draftQuoteData?.setup, loadedQuoteData.setup),
          business: pickNonEmpty(draftQuoteData?.business, loadedQuoteData.business),
          assets: pickNonEmpty(draftQuoteData?.assets, loadedQuoteData.assets),
          liability: pickNonEmpty(draftQuoteData?.liability, loadedQuoteData.liability),
          coverage: pickNonEmpty(draftQuoteData?.coverage, loadedQuoteData.coverage),
          policy: pickNonEmpty(draftQuoteData?.policy, loadedQuoteData.policy),
          eb: pickNonEmpty(draftQuoteData?.eb, loadedQuoteData.eb),
          marine: pickNonEmpty(draftQuoteData?.marine, loadedQuoteData.marine),
          foreignWorker: pickNonEmpty(draftQuoteData?.foreignWorker, loadedQuoteData.foreignWorker),
          iar: pickNonEmpty(draftQuoteData?.iar, loadedQuoteData.iar),
        }
      : loadedQuoteData;

    setQuoteData(resolvedQuoteData);
    setCompletion({
      setup: HAS_DATA(resolvedQuoteData.setup) ? "complete" : "empty",
      business: HAS_DATA(resolvedQuoteData.business) ? "complete" : "empty",
      assets: HAS_DATA(resolvedQuoteData.assets) ? "complete" : "empty",
      liability: HAS_DATA(resolvedQuoteData.liability) ? "complete" : "empty",
      coverage: HAS_DATA(resolvedQuoteData.coverage) ? "complete" : "empty",
      review: "empty",
    });
  }, [policyDraft?.editingPolicy?.id, policyDraft?.quoteData, policies]);

  const handleBack = () => { if (typeof onBack === "function") onBack(); else setActivePage("Clients"); };

  useEffect(() => {
    if (!policyDraft?.clientId || !isDirtyRef.current) return;

    const hasProgress =
      currentStep > 0 ||
      Object.values(quoteData || {}).some((v) => v && typeof v === "object" && Object.keys(v).length > 0);

    if (!hasProgress) return;

    const draftKey = `${policyDraft.clientId}:commercial`;
    if (!autosaveDraftIdRef.current) {
      if (policyDraft?.forceNewDraftId && !policyDraft?.editingPolicy?.id && !policyDraft?.restoredDraftId) {
        autosaveDraftIdRef.current = crypto.randomUUID();
      } else {
        autosaveDraftIdRef.current = policyDraft.restoredDraftId || policyDraft.editingPolicy?.id || crypto.randomUUID();
      }
    }

    const timeoutId = setTimeout(() => {
      const draft = {
        id: autosaveDraftIdRef.current || draftKey,
        clientId: policyDraft.clientId,
        clientName: policyDraft.clientName || "",
        policyType: activePolicyType || policyDraft?.policyType || "Commercial Combined Package",
        sourcePage: "CommercialLines",
        quoteData,
        currentStep,
        commercialLocations: safeArray(quoteData?.commercialLocations || quoteData?.locations || quoteData?.assets?.locations),
        commercialPropertyItems: (isMedMal || isPI || isDO || isMoney || isCredit) ? [] : safeArray(quoteData?.commercialPropertyItems || quoteData?.propertyItems || quoteData?.assets?.propertyItems),
        commercialWorkforceSchedules: (isMedMal || isPI || isDO || isMoney || isCredit) ? [] : safeArray(quoteData?.commercialWorkforceSchedules || quoteData?.workforceSchedules || quoteData?.wcOccupations),
        commercialMarineShipments: safeArray(quoteData?.commercialMarineShipments || quoteData?.marineShipments),
        commercialEngineeringProjects: safeArray(quoteData?.commercialEngineeringProjects || quoteData?.engineeringProjects),
        commercialBondsSchedules: safeArray(quoteData?.commercialBondsSchedules || quoteData?.bondsSchedules),
        commercialBenefitPlans: safeArray(quoteData?.commercialBenefitPlans || quoteData?.benefitPlans),
        commercialCoinsuranceShares: safeArray(quoteData?.commercialCoinsuranceShares || quoteData?.coinsuranceShares),
        commercialPolicyClauses: safeArray(quoteData?.commercialPolicyClauses || quoteData?.policyClauses),
        commercialMedicalPractitioners: safeArray(quoteData?.commercialMedicalPractitioners || quoteData?.medicalPractitioners),
        commercialProfessionalPractice: quoteData?.commercialProfessionalPractice || quoteData?.professionalPractice || quoteData?.practiceProfile || null,
        commercialDirectorsOfficers: quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers || null,
        directorsOfficers: quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers || null,
        commercialMoneyInsurance: quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || null,
        moneyInsurance: quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || null,
        commercialTradeCredit: quoteData?.commercialTradeCredit || quoteData?.tradeCredit || null,
        tradeCredit: quoteData?.commercialTradeCredit || quoteData?.tradeCredit || null,
        practiceProfile: quoteData?.practiceProfile || {},
        commercialCategory: commercialFamily,
        savedAt: new Date().toISOString(),
      };

      saveQuoteDraft?.(draft)
        ?.then?.((saved) => {
          if (saved?.id) {
            autosaveDraftIdRef.current = saved.id;
            const retainEditFlow =
              policyDraft?.needsTxTypePrompt === true &&
              Boolean(policyDraft?.editingPolicy?.id);
            const resolvedRefNum = String(saved.quoteRef || saved.quoteData?.quoteRef || saved.quoteData?.setup?.refNum || draft.quoteData?.setup?.refNum || "").trim();
            const currentRefNum = String(quoteData?.setup?.refNum || "").trim();
            const needsQuoteDataSync =
              (Boolean(resolvedRefNum) && currentRefNum !== resolvedRefNum) ||
              quoteData?.setup?.quoteRefAutoSeeded === true;

            const nextQuoteData = needsQuoteDataSync
              ? {
                  ...quoteData,
                  setup: {
                    ...(quoteData.setup || {}),
                    ...(resolvedRefNum ? { refNum: resolvedRefNum } : {}),
                    quoteRefAutoSeeded: false,
                  },
                }
              : quoteData;

            if (needsQuoteDataSync) {
              setQuoteData(nextQuoteData);
            }
            if (saved.id !== policyDraft?.restoredDraftId || needsQuoteDataSync) {
              setPolicyDraft?.({
                ...policyDraft,
                quoteData: nextQuoteData,
                currentStep,
                restoredDraftId: saved.id,
                savedAt: saved.savedAt,
                needsTxTypePrompt: retainEditFlow,
                editingPolicy: retainEditFlow ? policyDraft?.editingPolicy : null,
              });
            }
          }
        })
        ?.catch?.((error) => console.warn("Auto-save draft failed:", error));
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [quoteData, currentStep, policyDraft?.clientId, policyDraft?.clientName, policyDraft?.restoredDraftId, saveQuoteDraft, setPolicyDraft, activePolicyType, commercialFamily]);

  const updateSection = (key, data) => {
    isDirtyRef.current = true;
    setQuoteData((prev) => {
      const mergedVal = Array.isArray(data)
        ? data
        : (typeof data === "object" && data !== null && !Array.isArray(prev[key]))
          ? { ...(prev[key] || {}), ...data }
          : data;
      const next = { ...prev, [key]: mergedVal };

      // 🔹 if business step updates dates, also update policy
      if (key === "business" && typeof data === "object" && data !== null) {
        const eff = data.effectiveDate ?? prev.business?.effectiveDate;
        const exp = data.expiryDate    ?? prev.business?.expiryDate;

        next.policy = {
          ...(prev.policy || {}),
          ...(eff ? { effectiveDate: eff } : {}),
          ...(exp ? { expiryDate:   exp } : {}),
        };
      }

      // 🔹 if setup step changes policyType, synchronize coverages to match new line of business
      if (key === "setup" && typeof data === "object" && data !== null && data.policyType) {
        const nextFam = getCommercialFamily(data.policyType);
        const prevFam = getCommercialFamily(prev.setup?.policyType || activePolicyType);
        const isNextMedMal = String(data.policyType).toLowerCase().includes("malpractice");
        const isNextPI = String(data.policyType).toLowerCase().includes("professional indemnity") || String(data.policyType).toLowerCase().includes("errors & omissions") || String(data.policyType).toLowerCase().includes("e&o") || String(data.policyType).toLowerCase().includes("professional liability");
        const isNextDO = String(data.policyType).toLowerCase().includes("directors & officers") || String(data.policyType).toLowerCase().includes("d&o") || String(data.policyType).toLowerCase().includes("directors and officers") || String(data.policyType).toLowerCase().includes("management liability");
        const isNextMoney = nextFam === "money" || String(data.policyType).toLowerCase().includes("money") || String(data.policyType).toLowerCase().includes("cash in transit") || String(data.policyType).toLowerCase().includes("cit") || String(data.policyType).toLowerCase().includes("burglary & money");
        const isNextCredit = nextFam === "credit" || String(data.policyType).toLowerCase().includes("trade credit") || String(data.policyType).toLowerCase().includes("credit insurance") || String(data.policyType).toLowerCase().includes("accounts receivable");

        if (isNextMedMal) {
          next.coverage = {
            ...(prev.coverage || {}),
            propertyDamage: false,
            businessIncome: false,
            publicLiability: false,
            productLiability: false,
            medicalMalpractice: true,
          };
          next.commercialPropertyItems = [];
          next.propertyItems = [];
          if (!next.commercialMedicalPractitioners || next.commercialMedicalPractitioners.length === 0) {
            const starterP = [
              {
                id: crypto.randomUUID ? crypto.randomUUID() : "med_1",
                categoryName: "General Practitioners (GPs) / Medical Officers",
                headcount: 2,
                registrationCouncil: "MMC / State Medical Council",
                limitPerPractitioner: 1000000,
                annualPremiumPerPractitioner: 2200,
              },
            ];
            next.commercialMedicalPractitioners = starterP;
            next.medicalPractitioners = starterP;
            const wfSync = starterP.map((p, idx) => ({
              id: p.id || `med_${idx + 1}`,
              occupationTier: p.categoryName,
              jobDescription: p.registrationCouncil,
              employeeHeadcount: Number(p.headcount) || 2,
              annualWageroll: Number(p.limitPerPractitioner) || 1000000,
              statutoryActCode: "MED_MALPRACTICE",
              calculatedPremium: (Number(p.headcount) || 2) * (Number(p.annualPremiumPerPractitioner) || 2200),
            }));
            next.commercialWorkforceSchedules = wfSync;
            next.workforceSchedules = wfSync;
          }
          next.liability = {
            ...(prev.liability || {}),
            glLimit: prev.liability?.glLimit || "1000000",
            aggregateLimit: prev.liability?.aggregateLimit || "2000000",
            coverageTrigger: prev.liability?.coverageTrigger || "claims_made",
            deductible: prev.liability?.deductible || "2500",
            retroactiveDate: prev.liability?.retroactiveDate || prev.business?.effectiveDate || new Date().toISOString().slice(0, 10),
            hasWc: false,
            hasUmbrella: false,
            goodSamaritan: prev.liability?.goodSamaritan !== false,
            inquestDefense: prev.liability?.inquestDefense !== false,
            recordsDefense: prev.liability?.recordsDefense !== false,
            confidentialityDefense: prev.liability?.confidentialityDefense !== false,
            defamationDefense: prev.liability?.defamationDefense !== false,
            crossInfection: prev.liability?.crossInfection !== false,
            telemedicineRider: prev.liability?.telemedicineRider !== false,
            emergencyDefibrillator: prev.liability?.emergencyDefibrillator !== false,
          };
        } else if (isNextPI) {
          next.coverage = {
            ...(prev.coverage || {}),
            propertyDamage: false,
            businessIncome: false,
            publicLiability: false,
            productLiability: false,
            medicalMalpractice: false,
            professionalLiab: true,
          };
          next.commercialPropertyItems = [];
          next.propertyItems = [];
          next.commercialWorkforceSchedules = [];
          next.workforceSchedules = [];
          next.wcOccupations = [];
          if (!next.commercialProfessionalPractice || Object.keys(next.commercialProfessionalPractice).length === 0) {
            const starterPractice = {
              discipline: "IT & Software Development / Cybersecurity / SaaS",
              regulatoryCouncil: "",
              annualFeeTurnover: Number(prev.business?.annualRevenue) || 500000,
              largestContractValue: "",
              usExposurePct: "",
              subcontractorPct: "",
              partnerCount: "",
              qualifiedStaffCount: "",
              territorialScope: "Domestic & Principal Territory Only",
              jurisdictionScope: "Domestic",
              staffRoster: [
                { id: "tier_1", tierName: "Partners, Directors & Principals", headcount: "", qualifications: "Fully Qualified / Certified Practicing", avgExperienceYears: "" },
                { id: "tier_2", tierName: "Senior Qualified Consultants / Associates", headcount: "", qualifications: "Degree / Professional Accreditation", avgExperienceYears: "" },
                { id: "tier_3", tierName: "Technical & Junior Staff", headcount: "", qualifications: "Technical Support / Analyst", avgExperienceYears: "" },
              ],
            };
            next.commercialProfessionalPractice = starterPractice;
            next.professionalPractice = starterPractice;
            next.practiceProfile = starterPractice;
          }
          next.liability = {
            ...(prev.liability || {}),
            glLimit: prev.liability?.glLimit || "2000000",
            aggregateLimit: prev.liability?.aggregateLimit || "4000000",
            coverageTrigger: prev.liability?.coverageTrigger || "claims_made",
            deductible: prev.liability?.deductible || "2500",
            retroactiveDate: prev.liability?.retroactiveDate || prev.business?.effectiveDate || new Date().toISOString().slice(0, 10),
            hasWc: false,
            hasUmbrella: false,
            lossOfDocuments: prev.liability?.lossOfDocuments !== false,
            defamationDefense: prev.liability?.defamationDefense !== false,
            ipInfringement: prev.liability?.ipInfringement !== false,
            confidentialityDefense: prev.liability?.confidentialityDefense !== false,
            dishonestyDefense: prev.liability?.dishonestyDefense !== false,
            inquiryDefense: prev.liability?.inquiryDefense !== false,
            mitigationCosts: prev.liability?.mitigationCosts !== false,
          };
        } else if (isNextDO) {
          next.coverage = {
            ...(prev.coverage || {}),
            propertyDamage: false,
            businessIncome: false,
            publicLiability: false,
            productLiability: false,
            medicalMalpractice: false,
            professionalLiab: false,
            directorsOfficers: true,
          };
          next.commercialPropertyItems = [];
          next.propertyItems = [];
          next.commercialWorkforceSchedules = [];
          next.workforceSchedules = [];
          next.wcOccupations = [];
          if (!next.commercialDirectorsOfficers || !next.commercialDirectorsOfficers.companyStructure) {
            const starterDO = {
              companyStructure: "Private Limited Company (Sdn Bhd / Ltd / LLC)",
              totalAssets: "",
              totalLiabilities: "",
              annualRevenue: Number(prev.business?.annualRevenue) || 1000000,
              netProfit: "",
              solvencyStatus: "Confirmed Solvent & Profitable / Positive Operating Cash Flow",
              usSecuritiesExposurePct: "",
              maActivity: "None Contemplated (Stable Ongoing Capital Structure)",
              shareholderCount: "",
              boardRoster: [
                { id: "do_1", name: "", role: "Executive Chairman / Board Chair", qualifications: "Fellow Director / Institute of Directors", tenureYears: "", shareholdingPct: "" },
                { id: "do_2", name: "", role: "Chief Executive Officer (CEO) / Managing Director", qualifications: "Degree / C-Suite Executive", tenureYears: "", shareholdingPct: "" },
                { id: "do_3", name: "", role: "Chief Financial Officer (CFO) / Finance Director", qualifications: "Chartered Accountant (CA / CPA)", tenureYears: "", shareholdingPct: "" },
                { id: "do_4", name: "", role: "Independent Non-Executive Director (INED)", qualifications: "Senior Professional / Industry Leader", tenureYears: "", shareholdingPct: "" },
              ],
            };
            next.commercialDirectorsOfficers = starterDO;
            next.directorsOfficers = starterDO;
          }
          next.liability = {
            ...(prev.liability || {}),
            glLimit: prev.liability?.glLimit || "2000000",
            aggregateLimit: prev.liability?.aggregateLimit || "2000000",
            coverageTrigger: "claims_made",
            deductible: prev.liability?.deductible || "2500",
            retroactiveDate: prev.liability?.retroactiveDate || prev.business?.effectiveDate || new Date().toISOString().slice(0, 10),
            hasWc: false,
            hasUmbrella: false,
            officialInvestigation: prev.liability?.officialInvestigation !== false,
            eplExtension: prev.liability?.eplExtension !== false,
            crisisManagement: prev.liability?.crisisManagement !== false,
            corporateManslaughter: prev.liability?.corporateManslaughter !== false,
            extraditionDefense: prev.liability?.extraditionDefense !== false,
            pollutionDefense: prev.liability?.pollutionDefense !== false,
            sideACoverage: true,
            sideBCoverage: true,
            sideCCoverage: true,
          };
        } else if (isNextMoney) {
          next.coverage = {
            ...(prev.coverage || {}),
            propertyDamage: false,
            businessIncome: false,
            publicLiability: false,
            productLiability: false,
            medicalMalpractice: false,
            professionalLiab: false,
            directorsOfficers: false,
            moneyInsurance: true,
          };
          next.commercialPropertyItems = [];
          next.propertyItems = [];
          next.commercialWorkforceSchedules = [];
          next.workforceSchedules = [];
          next.wcOccupations = [];
          if (!next.commercialMoneyInsurance || (!next.commercialMoneyInsurance.transitLimitAot && !next.commercialMoneyInsurance.safeLimitOutsideHours)) {
            const starterMoney = {
              transitLimitAot: 50000,
              estimatedAnnualCarrying: 600000,
              escortProtocol: "Dual Regular Employees (Dual Custody)",
              transitRoutePurpose: "Bank Deposits & Collections within City Limits",
              transitFrequency: "Daily (Business Days)",
              transitRadiusKm: 25,
              safeLimitOutsideHours: 100000,
              tillCounterLimitWorkingHours: 15000,
              lockedDrawersLimitOutsideHours: 5000,
              custodyPrivateResidenceLimit: 10000,
              safeMakeModel: "Chubb / Rosengrens Fortress Grade III",
              safeBurglaryRating: "Class 1 Burglary Resistant (Anchored Under 750kg)",
              safeLockMechanism: "Dual Key + Mechanical Combination Dial",
              safeWeightKg: 850,
              isAnchoredToConcrete: true,
              alarmLinkage: "24/7 Monitored Central Alarm + Dual Path GSM Backed",
              damageToSafeLimit: 15000,
              assaultDeathBenefit: 25000,
              insuredHeadcount: 4,
            };
            next.commercialMoneyInsurance = starterMoney;
            next.moneyInsurance = starterMoney;
          }
          next.liability = {
            ...(prev.liability || {}),
            glLimit: prev.liability?.glLimit || "100000",
            aggregateLimit: prev.liability?.aggregateLimit || "200000",
            coverageTrigger: "losses_discovered",
            deductible: prev.liability?.deductible || "250",
            hasWc: false,
            hasUmbrella: false,
            safeKeyWarranty: prev.liability?.safeKeyWarranty !== false,
            escortWarranty: prev.liability?.escortWarranty !== false,
            booksWarranty: prev.liability?.booksWarranty !== false,
            assaultRider: prev.liability?.assaultRider !== false,
            clothingDamage: prev.liability?.clothingDamage !== false,
            duressExtortion: prev.liability?.duressExtortion !== false,
            auditVerification: prev.liability?.auditVerification !== false,
          };
        } else if (isNextCredit) {
          next.coverage = {
            ...(prev.coverage || {}),
            propertyDamage: false,
            businessIncome: false,
            publicLiability: false,
            productLiability: false,
            medicalMalpractice: false,
            professionalLiab: false,
            directorsOfficers: false,
            moneyInsurance: false,
            tradeCredit: true,
          };
          next.commercialPropertyItems = [];
          next.propertyItems = [];
          next.commercialWorkforceSchedules = [];
          next.workforceSchedules = [];
          next.wcOccupations = [];
          if (!next.commercialTradeCredit || !next.commercialTradeCredit.insurableTurnover) {
            const regKey = String(regionPreset?.code || "MY").toUpperCase();
            const starterCredit = {
              insurableTurnover: prev.business?.annualRevenue || "",
              annualCreditSales: prev.business?.annualRevenue || "",
              domesticSalesPct: "",
              exportSalesPct: "",
              maxCreditDays: "60_days",
              discretionaryCreditLimit: "",
              avgDsoDays: "",
              waitingPeriod: "90_days",
              indemnityPercentage: 90,
              hasInsolvency: true,
              hasProtractedDefault: true,
              hasPoliticalRisk: true,
              hasPreShipment: false,
              nqlThreshold: "",
              annualAggregateDeductible: "",
              pastBadDebtLosses: "",
              currentOverdueDebts: "",
              namedBuyers: [],
            };
            next.commercialTradeCredit = starterCredit;
            next.tradeCredit = starterCredit;
          }
          next.liability = {
            ...(prev.liability || {}),
            glLimit: "0",
            aggregateLimit: "0",
            coverageTrigger: "insolvency_protracted_default",
            deductible: prev.liability?.deductible || (String(regionPreset?.code || "MY").toUpperCase() === "IN" ? "150000" : "25000"),
            nqlThreshold: prev.liability?.nqlThreshold || (String(regionPreset?.code || "MY").toUpperCase() === "IN" ? "25000" : "5000"),
            annualAggregateDeductible: prev.liability?.annualAggregateDeductible || (String(regionPreset?.code || "MY").toUpperCase() === "IN" ? "150000" : "25000"),
            claimsHistory: prev.liability?.claimsHistory || "None in 5 years",
            employersLiability: false,
            hasWc: false,
            hasUmbrella: false,
            debtRecoveryService: prev.liability?.debtRecoveryService !== false,
            retentionOfTitleEnforcement: prev.liability?.retentionOfTitleEnforcement !== false,
            standstillAgreementConsent: prev.liability?.standstillAgreementConsent !== false,
            dclComplianceAuditing: prev.liability?.dclComplianceAuditing !== false,
            politicalRiskRider: prev.liability?.politicalRiskRider !== false,
            preShipmentRiskRider: Boolean(prev.liability?.preShipmentRiskRider),
          };
        } else if (nextFam !== prevFam) {
          const isNextProp = nextFam === "property_package";
          const isNextLiab = nextFam === "liability";
          const isNextProd = data.policyType.toLowerCase().includes("product");
          const isNextMarine = nextFam === "marine";
          const isNextBonds = nextFam === "bonds";
          next.coverage = {
            ...(prev.coverage || {}),
            propertyDamage: isNextProp,
            businessIncome: isNextProp,
            publicLiability: isNextLiab,
            productLiability: isNextProd,
            goodsInTransit: isNextMarine,
            bondSurety: isNextBonds,
          };
          if (nextFam === "healthcare") {
            next.liability = {
              ...(prev.liability || {}),
              hasWc: false,
              hasUmbrella: false,
              gpCopayment: prev.liability?.gpCopayment || "Nil (100% Cashless Panel Direct Billing)",
              spAnnualLimit: prev.liability?.spAnnualLimit || `${regionPreset?.currencySymbol || "RM"} 2,500 per Member / Year`,
              preExistingWaiver: prev.liability?.preExistingWaiver || "Fully Waived (Immediate Inception Coverage)",
              geographicScope: prev.liability?.geographicScope || "Domestic / Peninsular & East Malaysia Only",
              inpatientDeductible: prev.liability?.inpatientDeductible || "Nil (Full Cashless Guarantee of Payment - GL)",
              emergencyOutpatientAccident: prev.liability?.emergencyOutpatientAccident || `Covered Up to ${regionPreset?.currencySymbol || "RM"} 3,500 per Accident`,
              cashlessTpa: prev.liability?.cashlessTpa !== false,
              dentalRider: prev.liability?.dentalRider !== false,
              opticalRider: prev.liability?.opticalRider !== false,
              maternityRider: Boolean(prev.liability?.maternityRider),
              roomBoardWaiver: prev.liability?.roomBoardWaiver !== false,
              emergencyEvacuation: prev.liability?.emergencyEvacuation !== false,
              claimsHistory: prev.liability?.claimsHistory || "None in 3 years",
            };
          } else if (nextFam === "engineering" || nextFam === "bonds" || nextFam === "marine") {
            next.liability = {
              ...(prev.liability || {}),
              hasWc: false,
            };
          }
        }
      }

      return next;
    });

  if (HAS_DATA(data)) {
    setCompletion((prev) => ({ ...prev, [key]: "partial" }));
  }
};

  const activeCountryCode = regionPreset?.code || regionPreset?.countryCode || settings?.countryCode || "MY";
  const allValidationErrors = useMemo(() => {
    return validateCommercialQuote(quoteData, activeCountryCode);
  }, [quoteData, activeCountryCode]);

  const stepStatusMap = useMemo(() => {
    const isRestored = Boolean(policyDraft?.restoredDraftId || policyDraft?._restoredAt || policyDraft?.restoredAt);
    const map = {};
    steps.forEach((step, idx) => {
      const errorsForStep = (allValidationErrors || []).filter((err) => err.step === idx);
      const hasErrors = errorsForStep.length > 0;
      const wasVisited = visitedSteps.has(idx) || currentStep >= idx || completion[step.key] === "complete" || completion[step.key] === "partial" || completion[step.key] === "error";

      if (idx === steps.length - 1 || step.key === "review") {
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
  }, [allValidationErrors, visitedSteps, policyDraft?.restoredDraftId, policyDraft?._restoredAt, policyDraft?.restoredAt, currentStep, completion, steps]);

  const handleSaveDraft = async () => {
    setDraftSaved(true);
    setTimeout(() => setDraftSaved(false), 2500);
    try {
      const now = new Date().toISOString();
      const retainEditFlow =
        policyDraft?.needsTxTypePrompt === true &&
        Boolean(policyDraft?.editingPolicy?.id);
      const draft = {
        id: autosaveDraftIdRef.current || "draft_" + (policyDraft?.clientId || "unknown") + "_" + Date.now(),
        clientId: policyDraft?.clientId || currentClient?.id || clientId || "",
        clientName: policyDraft?.clientName || currentClient?.displayName || "",
        policyType: activePolicyType || policyDraft?.policyType || "Commercial Combined Package",
        sourcePage: "CommercialLines",
        status: "draft",
        quoteRef: quoteData?.setup?.refNum || quoteData?.quoteRef || policyDraft?.quoteRef || null,
        premium: effectiveGrossPremium,
        annualPremium: effectiveGrossPremium,
        grossPremium: effectiveGrossPremium,
        source: quoteData,
        quoteData,
        data: quoteData,
        buildings: quoteData?.assets?.buildings || [],
        vehicles: quoteData?.assets?.vehicles || [],
        currentStep,
        commercialLocations: safeArray(quoteData?.commercialLocations || quoteData?.locations || quoteData?.assets?.locations),
        commercialPropertyItems: (isMedMal || isPI || isDO || isMoney || isCredit) ? [] : safeArray(quoteData?.commercialPropertyItems || quoteData?.propertyItems || quoteData?.assets?.propertyItems),
        commercialWorkforceSchedules: (isMedMal || isPI || isDO || isMoney || isCredit) ? [] : safeArray(quoteData?.commercialWorkforceSchedules || quoteData?.workforceSchedules || quoteData?.wcOccupations),
        commercialMarineShipments: safeArray(quoteData?.commercialMarineShipments || quoteData?.marineShipments),
        commercialEngineeringProjects: safeArray(quoteData?.commercialEngineeringProjects || quoteData?.engineeringProjects),
        commercialBondsSchedules: safeArray(quoteData?.commercialBondsSchedules || quoteData?.bondsSchedules),
        commercialBenefitPlans: safeArray(quoteData?.commercialBenefitPlans || quoteData?.benefitPlans),
        commercialCoinsuranceShares: safeArray(quoteData?.commercialCoinsuranceShares || quoteData?.coinsuranceShares),
        commercialPolicyClauses: safeArray(quoteData?.commercialPolicyClauses || quoteData?.policyClauses),
        commercialMedicalPractitioners: safeArray(quoteData?.commercialMedicalPractitioners || quoteData?.medicalPractitioners),
        commercialProfessionalPractice: quoteData?.commercialProfessionalPractice || quoteData?.professionalPractice || quoteData?.practiceProfile || null,
        commercialDirectorsOfficers: quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers || null,
        directorsOfficers: quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers || null,
        commercialMoneyInsurance: quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || null,
        moneyInsurance: quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || null,
        commercialTradeCredit: quoteData?.commercialTradeCredit || quoteData?.tradeCredit || null,
        tradeCredit: quoteData?.commercialTradeCredit || quoteData?.tradeCredit || null,
        practiceProfile: quoteData?.practiceProfile || {},
        commercialCategory: commercialFamily,
        savedAt: now,
      };
      if (typeof setPolicyDraft === "function") {
        const resolvedRefNum = String(draft.quoteRef || draft.quoteData?.quoteRef || draft.quoteData?.setup?.refNum || quoteData?.setup?.refNum || "").trim();
        const nextQuoteData = resolvedRefNum
          ? {
              ...quoteData,
              setup: {
                ...(quoteData.setup || {}),
                refNum: resolvedRefNum,
                quoteRefAutoSeeded: false,
              },
            }
          : {
              ...quoteData,
              setup: {
                ...(quoteData.setup || {}),
                quoteRefAutoSeeded: false,
              },
            };
        setQuoteData(nextQuoteData);
        setPolicyDraft({
          ...policyDraft,
          sourcePage: "CommercialLines",
          quoteData: nextQuoteData,
          currentStep,
          savedAt: now,
          restoredDraftId: draft.id,
          needsTxTypePrompt: retainEditFlow,
          editingPolicy: retainEditFlow ? policyDraft?.editingPolicy : null,
        });
      }
      if (typeof saveQuoteDraft === "function") {
        await saveQuoteDraft(draft);
      }
    } catch (e) { console.warn("Draft save:", e); }
  };

  const goNext = () => {
    const key = steps[currentStep]?.key;

    if (key === "business") {
      const bRes = validateCommercialBusinessStep(quoteData.business || {}, regionPreset?.code || "MY", activePolicyType);
      if (!bRes.valid) {
        setStepErrors(bRes.errors);
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    } else if (currentStep === 2 && commercialFamily === "property_package") {
      const aRes = validateCommercialAssetsStep(quoteData.assets || {}, regionPreset?.code || "MY");
      if (!aRes.valid) {
        setStepErrors(aRes.errors);
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    } else if ((key === "exposure" || currentStep === 2) && isMedMal) {
      const docs = quoteData?.commercialMedicalPractitioners || quoteData?.medicalPractitioners;
      const validDocs = Array.isArray(docs) && docs.some((d) => Number(d.headcount) > 0);
      if (!validDocs) {
        setStepErrors({ medicalPractitioners: "At least one clinical practitioner category with headcount is required" });
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    } else if ((key === "exposure" || currentStep === 2) && isPI) {
      const practice = quoteData?.commercialProfessionalPractice || quoteData?.professionalPractice || quoteData?.practiceProfile;
      const turnover = Number(practice?.annualFeeTurnover || quoteData?.business?.annualRevenue || 0);
      if (!turnover || turnover <= 0) {
        setStepErrors({ professionalPractice: "Annual gross fee income / turnover is required for Professional Indemnity rating" });
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    } else if ((key === "exposure" || currentStep === 2) && isDO) {
      const doData = quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers;
      const roster = doData?.boardRoster || [];
      const hasRoster = Array.isArray(roster) && roster.length > 0;
      if (!hasRoster) {
        setStepErrors({ directorsOfficers: "At least one board member / officer must be specified in the Governance roster" });
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    } else if ((key === "exposure" || currentStep === 2) && isMoney) {
      const mData = quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || {};
      const aot = Number(mData.transitLimitAot) || 0;
      const safe = Number(mData.safeLimitOutsideHours) || 0;
      const till = Number(mData.tillCounterLimitWorkingHours) || 0;
      if (aot <= 0 && safe <= 0 && till <= 0) {
        setStepErrors({ moneyInsurance: "At least one Money in Transit limit or Premises Safe/Till limit is required" });
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    } else if ((key === "exposure" || currentStep === 2) && isCredit) {
      const cData = quoteData?.commercialTradeCredit || quoteData?.tradeCredit || {};
      const turnover = Number(cData.insurableTurnover || quoteData?.business?.annualRevenue || 0);
      if (!turnover || turnover <= 0) {
        setStepErrors({ tradeCredit: "Annual insurable credit turnover is required for Trade Credit Insurance rating" });
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    } else if (key === "liability" && commercialFamily === "liability") {
      const lRes = validateCommercialLiabilityStep(quoteData.liability || {}, regionPreset?.code || "MY", activePolicyType);
      if (!lRes.valid) {
        setStepErrors(lRes.errors);
        setCompletion((prev) => ({ ...prev, [key]: "error" }));
        return;
      }
    }

    const currentStepErrors = (allValidationErrors || []).filter((err) => err.step === currentStep);

    if (currentStepErrors.length > 0) {
      setCompletion((prev) => ({ ...prev, [key]: "error" }));
    } else {
      setStepErrors({});
      setCompletion((prev) => ({ ...prev, [key]: "complete" }));
    }

    if (currentStep < steps.length - 1) { setCurrentStep((p) => p + 1); }
    else {
      if (allValidationErrors.length > 0) {
        setStepErrors({ general: `Please resolve all ${allValidationErrors.length} mandatory issue(s) before proceeding.` });
        return;
      }
      try {
        const commercialPremium = Number(
          effectiveGrossPremium ||
          quoteData?.premium ||
          quoteData?.annualPremium ||
          quoteData?.grossPremium ||
          quoteData?.netPremium ||
          quoteData?.coverage?.targetPremium ||
          0
        ) || 0;
        const effectiveCommercialType =
          (quoteData?.setup?.policyType && !["commercial", "business", "commercial lines", "commerciallines", "others"].includes(quoteData.setup.policyType.toLowerCase())) ? quoteData.setup.policyType :
          (activePolicyType && !["commercial", "business", "commercial lines", "commerciallines", "others"].includes(activePolicyType.toLowerCase())) ? activePolicyType :
          (policyDraft?.policyType && !["commercial", "business", "commercial lines", "commerciallines", "others"].includes(policyDraft.policyType.toLowerCase())) ? policyDraft.policyType :
          (activePolicyType && String(activePolicyType).toLowerCase() !== "others" ? activePolicyType : null) ||
          "Commercial Combined Package";

        const policySource = {
          ...quoteData,
          policyType: effectiveCommercialType,
          setup: {
            ...(quoteData.setup || {}),
            policyType: effectiveCommercialType,
          },
          policy: {
            ...(quoteData.policy || {}),
            policyType: effectiveCommercialType,
          },
          premium: commercialPremium,
          premiumAmount: commercialPremium,
          annualPremium: commercialPremium,
          grossPremium: commercialPremium,
          netPremium: commercialPremium,
          totalPremium: commercialPremium,
          totalDue: commercialPremium,
        };
        const resolvedDraftId =
          autosaveDraftIdRef.current ||
          policyDraft?.restoredDraftId ||
          policyDraft?.editingPolicy?.id ||
          null;
        const submittedDraft = {
          id: resolvedDraftId,
          clientId: policyDraft?.clientId || currentClient?.id || clientId || "",
          clientName: policyDraft?.clientName || currentClient?.displayName || "",
          policyType: effectiveCommercialType,
          sourcePage: "CommercialLines",
          status: "submitted",
          quoteRef: policySource?.setup?.refNum || policySource?.quoteRef || policyDraft?.quoteRef || null,
          source: policySource,
          quoteData: policySource,
          currentStep,
          commercialLocations: safeArray(quoteData?.commercialLocations || quoteData?.locations || quoteData?.assets?.locations),
          commercialPropertyItems: (isMedMal || isPI || isDO || isMoney || isCredit) ? [] : safeArray(quoteData?.commercialPropertyItems || quoteData?.propertyItems || quoteData?.assets?.propertyItems),
          commercialWorkforceSchedules: (isMedMal || isPI || isDO || isMoney || isCredit) ? [] : safeArray(quoteData?.commercialWorkforceSchedules || quoteData?.workforceSchedules || quoteData?.wcOccupations),
          commercialMarineShipments: safeArray(quoteData?.commercialMarineShipments || quoteData?.marineShipments),
          commercialEngineeringProjects: safeArray(quoteData?.commercialEngineeringProjects || quoteData?.engineeringProjects),
          commercialBondsSchedules: safeArray(quoteData?.commercialBondsSchedules || quoteData?.bondsSchedules),
          commercialBenefitPlans: safeArray(quoteData?.commercialBenefitPlans || quoteData?.benefitPlans),
          commercialCoinsuranceShares: safeArray(quoteData?.commercialCoinsuranceShares || quoteData?.coinsuranceShares),
          commercialPolicyClauses: safeArray(quoteData?.commercialPolicyClauses || quoteData?.policyClauses),
          commercialMedicalPractitioners: safeArray(quoteData?.commercialMedicalPractitioners || quoteData?.medicalPractitioners),
          commercialProfessionalPractice: quoteData?.commercialProfessionalPractice || quoteData?.professionalPractice || quoteData?.practiceProfile || null,
          commercialDirectorsOfficers: quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers || null,
          directorsOfficers: quoteData?.commercialDirectorsOfficers || quoteData?.directorsOfficers || null,
          commercialMoneyInsurance: quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || null,
          moneyInsurance: quoteData?.commercialMoneyInsurance || quoteData?.moneyInsurance || null,
          commercialTradeCredit: quoteData?.commercialTradeCredit || quoteData?.tradeCredit || null,
          tradeCredit: quoteData?.commercialTradeCredit || quoteData?.tradeCredit || null,
          practiceProfile: quoteData?.practiceProfile || {},
          commercialCategory: commercialFamily,
          savedAt: new Date().toISOString(),
        };
        void saveQuoteDraft?.(submittedDraft)?.catch?.((error) => console.warn("Quote submit draft save failed:", error));
        setPolicyDraft?.({
          ...policyDraft,
          policyType: effectiveCommercialType,
          sourcePage: "CommercialLines",
          quoteData: policySource,
          currentStep,
          needsTxTypePrompt: retainEditFlow,
          editingPolicy: retainEditFlow ? policyDraft?.editingPolicy : null,
          restoredDraftId: resolvedDraftId || submittedDraft?.id || null,
        });
      } catch (e) {}
      setActivePage("QuoteResults");
    }
  };

  const handleJumpTo = (stepIdx, fieldName) => {
    if (typeof stepIdx === "number" && stepIdx >= 0) {
      setStepErrors({});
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
    setStepErrors({});
    if (currentStep > 0) {
      setCurrentStep((p) => p - 1);
    } else {
      handleBack();
    }
  };
  const sectionKey = steps[currentStep]?.key || "setup";

  // Disable Continue if on business step and date validation fails
  const tNow = new Date();
  const tStr = `${tNow.getFullYear()}-${String(tNow.getMonth() + 1).padStart(2, "0")}-${String(tNow.getDate()).padStart(2, "0")}`;
  const effectiveInPast = Boolean(
    quoteData.business?.effectiveDate &&
    String(quoteData.business.effectiveDate).trim().split("T")[0] < tStr
  );
  const expiryBeforeEffective = Boolean(
    quoteData.business?.effectiveDate &&
    quoteData.business?.expiryDate &&
    String(quoteData.business.expiryDate).trim().split("T")[0] <= String(quoteData.business.effectiveDate).trim().split("T")[0]
  );
  
  // Calculate review errors to disable Submit Quote
  const regionCode = regionPreset?.code || regionPreset?.countryCode || "MY";
  const dynamicErrors = validateCommercialQuote(quoteData, regionCode);
  const reviewErrors = [];
  if (!quoteData.setup?.policyType)         reviewErrors.push("Policy type required");
  if (!quoteData.business?.effectiveDate)   reviewErrors.push("Effective date required");
  if (!quoteData.business?.expiryDate)      reviewErrors.push("Expiry date required");
  if (commercialFamily === "liability" && !quoteData.liability?.glLimit) {
    reviewErrors.push(isMedMal ? "Any One Claim (AOC) limit required" : isPI ? "Any One Claim (AOC) Limit required" : isDO ? "Any One Claim (AOC) Wrongful Act Limit required" : "GL limit required");
  }
  dynamicErrors.forEach((err) => {
    if (!reviewErrors.includes(err.message)) {
      reviewErrors.push(err.message);
    }
  });
  
  const disableNext = (sectionKey === "business" && (expiryBeforeEffective || effectiveInPast)) || (currentStep === steps.length - 1 && (reviewErrors.length > 0 || dynamicErrors.length > 0));

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-background">
      <ClientSidebar
        client={currentClient}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((p) => !p)}
        onBack={handleBack}
        settings={settings}
        backLabel={
          policyDraft?.sourcePage === "ClientView" ||
          policyDraft?.origin === "ClientView" ||
          policyDraft?.returnPage === "ClientView" ||
          Boolean(policyDraft?.clientId && currentClient)
            ? "Back to Client"
            : (clientBreadcrumbSource === "Quotes" ? "Back to Quotes" : "All Clients")
        }
      />
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        <StepBar current={currentStep} steps={steps} completion={completion} onSelect={(stepIdx) => { setStepErrors({}); setCurrentStep(stepIdx); }} stepStatusMap={stepStatusMap} />
        {policyDraft?._restoredAt && (
          <div className="shrink-0 flex items-center gap-2 px-6 py-2 text-xs border-b border-border"
            style={{ background: "color-mix(in srgb, hsl(var(--primary)) 6%, transparent)" }}>
            <CheckCircle size={13} weight="fill" style={{ color: "hsl(var(--primary))" }} />
            <span className="text-muted-foreground">
              Draft restored from {formatDateHuman(policyDraft._restoredAt)} {new Date(policyDraft._restoredAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} — your progress is safe.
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
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col pb-8">
          {sectionKey === "setup" && (
            <SetupSection
              data={quoteData.setup || {}}
              onChange={(d) => updateSection("setup", d)}
              policyTypes={getCommercialPolicyTypes(regionPreset?.code)}
              regionPreset={regionPreset}
              countryCode={regionPreset?.code}
              client={currentClient}
              lockPolicyType={false}
            />
          )}
          {sectionKey === "business" && (
            <BusinessSection
              data={quoteData.business || {}}
              onChange={(d) => updateSection("business", d)}
              regionPreset={regionPreset}
              errors={stepErrors}
              setErrors={setStepErrors}
              policyType={activePolicyType}
              commercialFamily={commercialFamily}
            />
          )}
          {(currentStep === 2 || ["assets", "marine", "workforce", "engineering", "bonds", "benefits", "exposure"].includes(sectionKey)) && (
            <div className="flex flex-col gap-4 px-6 pt-4 pb-24">
              {commercialFamily === "marine" ? (
                <MarineCargoSchedule
                  marineShipments={safeArray(quoteData.commercialMarineShipments || quoteData.marineShipments)}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  countryCode={regionPreset?.code || "MY"}
                  clientRevenue={quoteData.business?.annualRevenue}
                  onChangeMarineShipments={(shipments) => {
                    updateSection("commercialMarineShipments", shipments);
                    updateSection("marineShipments", shipments);
                  }}
                />
              ) : commercialFamily === "workforce" ? (
                <WorkforceScheduleManager
                  workforceSchedules={safeArray(quoteData.commercialWorkforceSchedules || quoteData.workforceSchedules || quoteData.wcOccupations)}
                  countryCode={regionPreset?.code || "MY"}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  policyType={activePolicyType}
                  onChangeWorkforceSchedules={(schedules) => {
                    updateSection("commercialWorkforceSchedules", schedules);
                    updateSection("workforceSchedules", schedules);
                    updateSection("wcOccupations", schedules);
                    const totalCount = (schedules || []).reduce((acc, r) => acc + (Number(r.employeeHeadcount) || 0), 0);
                    if (totalCount > 0) {
                      updateSection("business", { employeeCount: String(totalCount) });
                    }
                  }}
                />
              ) : commercialFamily === "engineering" ? (
                <EngineeringProjectSchedule
                  policyType={activePolicyType || policyDraft?.policyType || "Contractor's All Risk (CAR)"}
                  engineeringProjects={safeArray(quoteData.commercialEngineeringProjects || quoteData.engineeringProjects)}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  countryCode={regionPreset?.code || "MY"}
                  onChangeEngineeringProjects={(projects) => {
                    updateSection("commercialEngineeringProjects", projects);
                    updateSection("engineeringProjects", projects);
                  }}
                />
              ) : commercialFamily === "bonds" ? (
                <BondsScheduleManager
                  bondsSchedules={safeArray(quoteData.commercialBondsSchedules || quoteData.bondsSchedules)}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  onChangeBondsSchedules={(bonds) => {
                    updateSection("commercialBondsSchedules", bonds);
                    updateSection("bondsSchedules", bonds);
                  }}
                />
              ) : commercialFamily === "healthcare" ? (
                <CorporateHealthcareSchedule
                  benefitPlans={safeArray(quoteData.commercialBenefitPlans || quoteData.benefitPlans)}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  employeeCount={Number(quoteData.business?.employeeCount) || 0}
                  onHeadcountChange={(newTotal) => {
                    updateSection("business", {
                      ...(quoteData.business || {}),
                      employeeCount: String(newTotal),
                    });
                  }}
                  onChangeBenefitPlans={(plans) => {
                    updateSection("commercialBenefitPlans", plans);
                    updateSection("benefitPlans", plans);
                  }}
                />
              ) : isMedMal ? (
                <MedicalMalpracticeSchedule
                  medicalPractitioners={safeArray(
                    quoteData.commercialMedicalPractitioners ||
                    quoteData.medicalPractitioners ||
                    (quoteData.commercialWorkforceSchedules && quoteData.commercialWorkforceSchedules.length > 0 && quoteData.commercialWorkforceSchedules[0]?.statutoryActCode === "MED_MALPRACTICE"
                      ? quoteData.commercialWorkforceSchedules.map((w) => ({
                          id: w.id,
                          categoryName: w.occupationTier,
                          registrationCouncil: w.jobDescription,
                          headcount: w.employeeHeadcount,
                          limitPerPractitioner: w.annualWageroll,
                          annualPremiumPerPractitioner: w.employeeHeadcount > 0 ? Math.round(w.calculatedPremium / w.employeeHeadcount) : (REGION_MEDMAL_BENCHMARKS?.[regionPreset?.code || "MY"]?.rates?.gp || 3200),
                        }))
                      : null)
                  )}
                  practiceProfile={quoteData.practiceProfile || {}}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  countryCode={regionPreset?.code || "MY"}
                  onChangePractitioners={(practitioners) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialMedicalPractitioners: practitioners,
                      medicalPractitioners: practitioners,
                      commercialWorkforceSchedules: [],
                      workforceSchedules: [],
                      commercialPropertyItems: [],
                      propertyItems: [],
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, exposure: "complete" }));
                  }}
                  onChangePracticeProfile={(profile) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      practiceProfile: profile,
                    }));
                    isDirtyRef.current = true;
                  }}
                />
              ) : isPI ? (
                <ProfessionalIndemnitySchedule
                  practiceData={quoteData.commercialProfessionalPractice || quoteData.professionalPractice || quoteData.practiceProfile || {}}
                  practiceProfile={quoteData.commercialProfessionalPractice || quoteData.professionalPractice || quoteData.practiceProfile || {}}
                  staffRoster={quoteData.commercialProfessionalPractice?.staffRoster || []}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  countryCode={regionPreset?.code || "MY"}
                  clientRevenue={quoteData.business?.annualRevenue}
                  onChangePractice={(practice) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialProfessionalPractice: practice,
                      professionalPractice: practice,
                      practiceProfile: practice,
                      commercialPropertyItems: [],
                      propertyItems: [],
                      commercialWorkforceSchedules: [],
                      workforceSchedules: [],
                      wcOccupations: [],
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, exposure: "complete" }));
                  }}
                  onChangePracticeProfile={(practice) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialProfessionalPractice: practice,
                      professionalPractice: practice,
                      practiceProfile: practice,
                      commercialPropertyItems: [],
                      propertyItems: [],
                      commercialWorkforceSchedules: [],
                      workforceSchedules: [],
                      wcOccupations: [],
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, exposure: "complete" }));
                  }}
                  onChangeStaffRoster={(roster) => {
                    setQuoteData((prev) => {
                      const cur = prev.commercialProfessionalPractice || prev.professionalPractice || prev.practiceProfile || {};
                      const updated = { ...cur, staffRoster: roster };
                      return {
                        ...prev,
                        commercialProfessionalPractice: updated,
                        professionalPractice: updated,
                        practiceProfile: updated,
                      };
                    });
                    isDirtyRef.current = true;
                  }}
                />
              ) : isDO ? (
                <DirectorsOfficersSchedule
                  doData={quoteData.commercialDirectorsOfficers || quoteData.directorsOfficers || {}}
                  boardRoster={quoteData.commercialDirectorsOfficers?.boardRoster || quoteData.directorsOfficers?.boardRoster || []}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  countryCode={regionPreset?.code || "MY"}
                  clientRevenue={quoteData.business?.annualRevenue}
                  onChangeDo={(doData) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialDirectorsOfficers: doData,
                      directorsOfficers: doData,
                      commercialPropertyItems: [],
                      propertyItems: [],
                      commercialWorkforceSchedules: [],
                      workforceSchedules: [],
                      wcOccupations: [],
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, exposure: "complete" }));
                  }}
                  onChangeBoardRoster={(roster) => {
                    setQuoteData((prev) => {
                      const cur = prev.commercialDirectorsOfficers || prev.directorsOfficers || {};
                      const updated = { ...cur, boardRoster: roster };
                      return {
                        ...prev,
                        commercialDirectorsOfficers: updated,
                        directorsOfficers: updated,
                      };
                    });
                    isDirtyRef.current = true;
                  }}
                />
              ) : (isMoney || commercialFamily === "money") ? (
                <MoneyInsuranceSchedule
                  moneyData={quoteData.commercialMoneyInsurance || quoteData.moneyInsurance || {}}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  countryCode={regionPreset?.code || "MY"}
                  clientRevenue={quoteData.business?.annualRevenue}
                  onChangeMoney={(moneyData) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialMoneyInsurance: moneyData,
                      moneyInsurance: moneyData,
                      commercialPropertyItems: [],
                      propertyItems: [],
                      commercialWorkforceSchedules: [],
                      workforceSchedules: [],
                      wcOccupations: [],
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, exposure: "complete" }));
                  }}
                />
              ) : (isCredit || commercialFamily === "credit") ? (
                <TradeCreditSchedule
                  creditData={quoteData.commercialTradeCredit || quoteData.tradeCredit || {}}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  countryCode={regionPreset?.code || "MY"}
                  clientRevenue={quoteData.business?.annualRevenue}
                  onChangeCredit={(creditData) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialTradeCredit: creditData,
                      tradeCredit: creditData,
                      commercialPropertyItems: [],
                      propertyItems: [],
                      commercialWorkforceSchedules: [],
                      workforceSchedules: [],
                      wcOccupations: [],
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, exposure: "complete" }));
                  }}
                />
              ) : (
                <MultiLocationSchedule
                  locations={safeArray(quoteData.commercialLocations || quoteData.locations || quoteData.assets?.locations)}
                  propertyItems={safeArray(quoteData.commercialPropertyItems || quoteData.propertyItems || quoteData.assets?.propertyItems)}
                  currencySymbol={regionPreset?.currencySymbol || "$"}
                  primaryRiskAddress={{
                    riskAddress: quoteData.business?.riskAddress,
                    riskCity: quoteData.business?.riskCity,
                    riskState: quoteData.business?.riskState,
                    riskPostal: quoteData.business?.riskPostal,
                    businessName: quoteData.business?.businessName,
                  }}
                  onChangeLocations={(locs) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialLocations: locs,
                      locations: locs,
                      assets: { ...(prev.assets || {}), locations: locs },
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, assets: "partial" }));
                  }}
                  onChangePropertyItems={(items) => {
                    setQuoteData((prev) => ({
                      ...prev,
                      commercialPropertyItems: items,
                      propertyItems: items,
                      assets: { ...(prev.assets || {}), propertyItems: items },
                    }));
                    isDirtyRef.current = true;
                    setCompletion((prev) => ({ ...prev, assets: "partial" }));
                  }}
                />
              )}
            </div>
          )}
          {(currentStep === 3 || sectionKey === "liability") && (
            <LiabilitySection
              data={quoteData.liability || {}}
              onChange={(d) => updateSection("liability", d)}
              regionPreset={regionPreset}
              errors={stepErrors}
              setErrors={setStepErrors}
              policyType={activePolicyType}
              commercialFamily={commercialFamily}
            />
          )}
          {(currentStep === 4 || sectionKey === "coverage") && (
            <CoverageSection
              data={quoteData.coverage || {}}
              onChange={(d) => {
                updateSection("coverage", d);
                updateSection("additionalCoverages", d);
              }}
              regionPreset={regionPreset}
              coinsuranceShares={safeArray(quoteData.commercialCoinsuranceShares || quoteData.coinsuranceShares)}
              onChangeCoinsuranceShares={(shares) => {
                updateSection("commercialCoinsuranceShares", shares);
                updateSection("coinsuranceShares", shares);
              }}
              grossPremium={effectiveGrossPremium}
              carriers={quoteData.setup?.carriers || []}
              primaryCarrier={quoteData.setup?.primaryCarrier}
              policyType={activePolicyType}
            />
          )}
          {(currentStep === 5 || sectionKey === "review") && (
            <ReviewSection
              quoteData={quoteData}
              onJumpTo={handleJumpTo}
              regionPreset={regionPreset}
              reviewErrors={reviewErrors}
              commercialFamily={commercialFamily}
              policyType={activePolicyType}
              estimatedPremium={effectiveGrossPremium}
              insured={{
                name: policyDraft?.clientName,
                idType: policyDraft?.clientIdType,
                idNo: policyDraft?.clientIdNo,
                phone: policyDraft?.clientPhone,
                email: policyDraft?.clientEmail,
              }}
            />
          )}
        </div>
        <StepFooter onBack={goPrev} onNext={goNext} onSave={handleSaveDraft} isFirst={currentStep === 0} isLast={currentStep === steps.length - 1} currentStep={currentStep} totalSteps={steps.length} draftSaved={draftSaved} disableNext={disableNext} />
      </div>
    </div>
  );
}

function FormField({
  label,
  name,
  type = "text",
  required = false,
  value,
  onChange,
  options = [],
  placeholder,
  hint,
  prefix,
  suffix,
  readOnly = false,
  className = "",
}) {
  if (type === "select") {
    return (
      <Dropdown
        label={label}
        required={required}
        value={value}
        onChange={(v) => onChange?.({ target: { value: v, name } })}
        options={options}
        placeholder={placeholder || "Select"}
        className={className}
      />
    );
  }

  if (type === "toggle") {
    return (
      <FieldWrap label={label} required={required} hint={hint} className={className}>
        <button
          type="button"
          onClick={() => onChange?.({ target: { value: !value, name } })}
          className={`px-3 py-1.5 rounded-sm border text-xs font-semibold cursor-pointer transition-colors ${
            value
              ? "border-primary/50 bg-primary/10 text-primary"
              : "border-border bg-input text-muted-foreground"
          }`}
        >
          {value ? "Yes (Included)" : "No"}
        </button>
      </FieldWrap>
    );
  }

  if (type === "textarea") {
    return (
      <FieldWrap label={label} required={required} hint={hint} className={className}>
        <textarea
          rows={3}
          value={value || ""}
          onChange={(e) => onChange?.(e)}
          placeholder={placeholder}
          readOnly={readOnly}
          className={INPUT_CLS + " h-auto py-2 resize-none"}
        />
      </FieldWrap>
    );
  }

  if (type === "decimal" || type === "number") {
    return (
      <FieldWrap label={label} required={required} hint={hint} className={className}>
        <div className="flex items-center gap-0 rounded-sm border border-border bg-input">
          {prefix && <span className="pl-3 text-sm text-muted-foreground font-medium">{prefix}</span>}
          <input
            type="number"
            step={type === "decimal" ? "0.01" : "1"}
            value={value ?? ""}
            onChange={(e) => onChange?.(e)}
            placeholder={placeholder}
            readOnly={readOnly}
            className={INPUT_CLS + " border-0 " + (prefix ? "rounded-l-none" : "")}
          />
          {suffix && <span className="pr-3 text-sm text-muted-foreground font-medium">{suffix}</span>}
        </div>
      </FieldWrap>
    );
  }

  return (
    <Field
      label={label}
      required={required}
      type={type}
      value={value}
      onChange={(val) => onChange?.({ target: { value: val, name } })}
      placeholder={placeholder}
      prefix={prefix}
      className={className}
    />
  );
}

function EmployeeBenefitsSection({ data, onChange, regionPreset }) {
  const safe = data || {};
  const handle = (key) => (e) => {
    const v = e && e.target ? e.target.value : e;
    onChange({ [key]: v });
  };

  return (
    <div className="px-6 pb-3">
      <CollapsibleCard icon={<User size={12} />} color="hsl(var(--primary))" title={"Employee Benefits"} onRemove={() => {}}>
        <FormField label="Cover Type" name="eb_cover_type" type="select" required value={safe.eb_cover_type || ""} onChange={handle('eb_cover_type')}
          options={[
            { value: 'Group Life', label: 'Group Life' },
            { value: 'Group PA', label: 'Group PA' },
            { value: 'Group Hospitalisation', label: 'Group Hospitalisation' },
            { value: 'Group Critical Illness', label: 'Group Critical Illness' },
            { value: 'Group Disability Income', label: 'Group Disability Income' },
            { value: 'Combined', label: 'Combined' },
          ]} />

        <FormField label="No. of Employees (Headcount)" name="eb_headcount" type="number" required value={safe.eb_headcount || ""} onChange={handle('eb_headcount')} />

        <FormField label="Min Age" name="eb_min_age" type="number" value={safe.eb_min_age || ""} onChange={handle('eb_min_age')} hint={"Minimum member age"} />

        <FormField label="Max Age (Renewal Age)" name="eb_max_age" type="number" value={safe.eb_max_age || ""} onChange={handle('eb_max_age')} />

        <FormField label="Geographic Coverage" name="eb_geography" type="select" value={safe.eb_geography || ""} onChange={handle('eb_geography')}
          options={[
            { value: 'Domestic Only', label: 'Domestic Only' },
            { value: 'Regional / Cross-Border', label: 'Regional / Cross-Border' },
            { value: 'Worldwide (Excl. USA/Canada)', label: 'Worldwide (Excl. USA/Canada)' },
            { value: 'Worldwide', label: 'Worldwide' },
          ]} />

        <FormField label="Sum Insured per Member" name="eb_sum_insured" type="decimal" required value={safe.eb_sum_insured || ""} onChange={handle('eb_sum_insured')} prefix={regionPreset?.currencySymbol || ""} />

        <FormField label="Plan Type" name="eb_plan_type" type="select" value={safe.eb_plan_type || ""} onChange={handle('eb_plan_type')}
          options={[{ value: 'Single Plan', label: 'Single Plan' }, { value: 'Plan 1 & Plan 2', label: 'Plan 1 & Plan 2' }, { value: 'Multiple Plans', label: 'Multiple Plans' }]} />

        <FormField label="Pre-Payment Term" name="eb_prepay_term" value={safe.eb_prepay_term || ""} onChange={handle('eb_prepay_term')} hint={"e.g. Annual, Semi-Annual"} />

        <div className="col-span-2">
          <FormField label="Benefit Summary / Notes" name="eb_benefit_notes" type="textarea" value={safe.eb_benefit_notes || ""} onChange={handle('eb_benefit_notes')} />
        </div>
      </CollapsibleCard>
    </div>
  );
}

function ForeignWorkerSection({ data, onChange, regionPreset }) {
  const safe = data || {};
  const handle = (key) => (e) => {
    const v = e && e.target ? e.target.value : e;
    const update = { [key]: v };
    if (key === 'fw_worker_count' || key === 'fw_sum_insured_per_worker') {
      const workerCount = Number(key === 'fw_worker_count' ? v : (safe.fw_worker_count || 0)) || 0;
      const perWorker = Number(key === 'fw_sum_insured_per_worker' ? v : (safe.fw_sum_insured_per_worker || 0)) || 0;
      const total = workerCount * perWorker;
      update.fw_total_sum_insured = total === 0 ? "" : total;
    }
    onChange(update);
  };

  return (
    <div className="px-6 pb-3">
      <CollapsibleCard icon={<User size={12} />} color="hsl(var(--primary))" title={"Foreign Worker Details"} onRemove={() => {}}>
        <div className="mb-3">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Foreign Worker</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-1">
            <FormField label="No. of Workers" name="fw_worker_count" type="number" required value={safe.fw_worker_count || ""} onChange={handle('fw_worker_count')} />

            <FormField label="Nationality" name="fw_nationality" value={safe.fw_nationality || ""} onChange={handle('fw_nationality')} hint={"e.g. Bangladesh, Indonesia"} />

            <FormField label="Work Sector" name="fw_sector" type="select" value={safe.fw_sector || ""} onChange={handle('fw_sector')}
              options={[
                { value: 'Construction', label: 'Construction' },
                { value: 'Manufacturing', label: 'Manufacturing' },
                { value: 'Plantation', label: 'Plantation' },
                { value: 'Agriculture', label: 'Agriculture' },
                { value: 'Services', label: 'Services' },
                { value: 'Others', label: 'Others' },
              ]} />

            <FormField label="Sum Insured per Worker" name="fw_sum_insured_per_worker" type="decimal" required value={safe.fw_sum_insured_per_worker || ""} onChange={handle('fw_sum_insured_per_worker')} prefix={regionPreset?.currencySymbol || ""} />

            <FormField label="Total Sum Insured" name="fw_total_sum_insured" type="decimal" readOnly value={safe.fw_total_sum_insured || ((Number(safe.fw_worker_count||0) * Number(safe.fw_sum_insured_per_worker||0)) || "")} prefix={regionPreset?.currencySymbol || ""} />

            <FormField label="SOCSO Coverage Included" name="fw_socso" type="toggle" value={safe.fw_socso || false} onChange={handle('fw_socso')} />

            <div className="col-span-2">
              <FormField label="Notes" name="fw_notes" type="textarea" value={safe.fw_notes || ""} onChange={handle('fw_notes')} />
            </div>
          </div>
        </div>
      </CollapsibleCard>
    </div>
  );
}

function IARSection({ data, onChange, regionPreset }) {
  const safe = data || {};
  const handle = (key) => (e) => {
    const v = e && e.target ? e.target.value : e;
    onChange({ [key]: v });
  };

  return (
    <div className="px-6 pb-3">
      <CollapsibleCard icon={<Factory size={12} />} color="hsl(var(--primary))" title={"Industrial All Risk Details"} onRemove={() => {}}>
        <div className="mb-3">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Industrial All Risk</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-1">
            <FormField label="Risk Location / Address" name="iar_location" required value={safe.iar_location || ""} onChange={handle('iar_location')} placeholder="Factory address" />

            <FormField label="Occupancy / Business Activity" name="iar_occupancy" required value={safe.iar_occupancy || ""} onChange={handle('iar_occupancy')} placeholder="e.g. Manufacturing, Assembly" />

            <FormField label="Construction Type" name="iar_construction" type="select" value={safe.iar_construction || ""} onChange={handle('iar_construction')}
              options={[
                { value: 'Reinforced Concrete', label: 'Reinforced Concrete' },
                { value: 'Brick', label: 'Brick' },
                { value: 'Timber', label: 'Timber' },
                { value: 'Steel Frame', label: 'Steel Frame' },
                { value: 'Mixed', label: 'Mixed' },
              ]} />

            <FormField label="Sum Insured (Building + Contents)" name="iar_sum_insured" type="decimal" required value={safe.iar_sum_insured || ""} onChange={handle('iar_sum_insured')} prefix={regionPreset?.currencySymbol || ""} />

            <FormField label="Rate (%)" name="iar_rate" type="decimal" value={safe.iar_rate || ""} onChange={handle('iar_rate')} suffix="%" />

            <FormField label="No. of Employees on Premises" name="iar_num_employees" type="number" value={safe.iar_num_employees || ""} onChange={handle('iar_num_employees')} />

            <FormField label="Est. Annual Carrying Value" name="iar_est_annual_carrying" type="decimal" value={safe.iar_est_annual_carrying || ""} onChange={handle('iar_est_annual_carrying')} prefix={regionPreset?.currencySymbol || ""} />

            <div className="col-span-2">
              <FormField label="Notes" name="iar_notes" type="textarea" value={safe.iar_notes || ""} onChange={handle('iar_notes')} />
            </div>
          </div>
        </div>
      </CollapsibleCard>
    </div>
  );
}

function MarineSection({ data, onChange, regionPreset }) {
  const safe = data || {};
  const handle = (key) => (e) => {
    const v = e && e.target ? e.target.value : e;
    onChange({ [key]: v });
  };

  return (
    <div className="px-6 pb-3">
      <CollapsibleCard icon={<Package size={12} />} color="hsl(var(--primary))" title={"Marine Details"} onRemove={() => {}}>
        <FormField label="Vessel / Craft Name" name="vessel_name" required value={safe.marine_vessel_name || ""} onChange={handle('marine_vessel_name')} />

        <FormField label="Vessel Type" name="vessel_type" type="select" required value={safe.marine_vessel_type || ""} onChange={handle('marine_vessel_type')}
          options={[
            { value: 'Cargo Vessel', label: 'Cargo Vessel' },
            { value: 'Tanker', label: 'Tanker' },
            { value: 'Fishing Vessel', label: 'Fishing Vessel' },
            { value: 'Pleasure Craft', label: 'Pleasure Craft' },
            { value: 'Barge', label: 'Barge' },
            { value: 'Others', label: 'Others' },
          ]} />

        <FormField label="Year Built" name="vessel_year" type="number" value={safe.marine_vessel_year || ""} onChange={handle('marine_vessel_year')} />

        <FormField label="Voyage Type" name="voyage_type" type="select" required value={safe.marine_voyage_type || ""} onChange={handle('marine_voyage_type')}
          options={[{ value: 'Single Voyage', label: 'Single Voyage' }, { value: 'Open Cover', label: 'Open Cover' }, { value: 'Annual Cargo', label: 'Annual Cargo' }, { value: 'Institute Voyage', label: 'Institute Voyage' }]} />

        <FormField label="Port of Origin" name="port_of_origin" value={safe.marine_port_of_origin || ""} onChange={handle('marine_port_of_origin')} />

        <FormField label="Port of Destination" name="port_of_destination" value={safe.marine_port_of_destination || ""} onChange={handle('marine_port_of_destination')} />

        <FormField label="Commodity / Cargo" name="commodity" value={safe.marine_commodity || ""} onChange={handle('marine_commodity')} hint={"e.g. Electronics, Machinery"} />

        <FormField label="Sum Insured" name="marine_sum_insured" type="decimal" required value={safe.marine_sum_insured || ""} onChange={handle('marine_sum_insured')} prefix={regionPreset?.currencySymbol || ""} />

        <div className="col-span-2">
          <FormField label="Notes" name="marine_notes" type="textarea" value={safe.marine_notes || ""} onChange={handle('marine_notes')} />
        </div>
      </CollapsibleCard>
    </div>
  );
}