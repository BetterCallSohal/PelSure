import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  FloppyDisk,
  CheckCircle,
  X,
  Check,
  Warning,
  Shield,
  User,
  Plus,
  CaretLeft,
  Heartbeat,
  AirplaneTilt,
  FirstAid,
  Users,
  Calendar,
  Globe,
  MapPin,
  Briefcase,
  WarningCircle,
  CurrencyDollar,
  Sparkle,
} from "@phosphor-icons/react";
import { useSettings } from "../SettingsContext";
import FormField from "../components/shared/FormField";
import { addOneYear } from "../components/ui/DateField";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { quoteFieldConfig } from "../config/quoteFields";
import useAppStore from "../store/useAppStore";
import { useQuoteDraftRestore } from "../hooks/useQuoteDraftRestore";
import { useQuoteReferenceSeed } from "../hooks/useQuoteReferenceSeed";
import { formatCurrency, getCurrencyForRegion, getCurrencySymbol } from "../utils/format.js";
import { formatDisplayDate } from "../utils/formatDate.js";
import CustomFieldsRenderer from "../components/shared/CustomFieldsRenderer";
import ClientSidebarRail from "../components/clients/ClientSidebarRail.jsx";
import { decodeNationalId } from "../lib/dataEnrichmentEngine.js";
import { resolvePaymentPlanFromFrequency } from "./QuoteResults.jsx";

// ── Underwriting & Regional Helpers ──────────────────────────────────────────

function calculateBMI(heightCm, weightKg) {
  const h = parseFloat(heightCm);
  const w = parseFloat(weightKg);
  if (!h || !w || h <= 0 || w <= 0) return null;
  const heightM = h / 100;
  const bmi = (w / (heightM * heightM)).toFixed(1);
  const val = parseFloat(bmi);
  if (val < 18.5) return { value: val, label: "Underweight", color: "#f59e0b", bg: "rgba(245,158,11,0.12)" };
  if (val <= 24.9) return { value: val, label: "Normal (Ideal)", color: "#10b981", bg: "rgba(16,185,129,0.12)" };
  if (val <= 29.9) return { value: val, label: "Overweight", color: "#eab308", bg: "rgba(234,179,8,0.12)" };
  return { value: val, label: "Obese (Loading Likely)", color: "#ef4444", bg: "rgba(239,68,68,0.12)" };
}

function calculateAge(dobString) {
  if (!dobString) return null;
  const dob = new Date(dobString);
  if (isNaN(dob.getTime())) return null;
  const diffMs = Date.now() - dob.getTime();
  const ageDt = new Date(diffMs);
  return Math.abs(ageDt.getUTCFullYear() - 1970);
}

function normalizeDateToInput(dateStr) {
  if (!dateStr) return "";
  const s = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return s;
}

function calculateTravelDays(departure, returnDate) {
  if (!departure || !returnDate) return 0;
  const d1 = new Date(departure);
  const d2 = new Date(returnDate);
  if (isNaN(d1.getTime()) || isNaN(d2.getTime()) || d2 < d1) return 0;
  const diffTime = Math.abs(d2 - d1);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
}

function getIdFieldLabel(regionCode = "IN") {
  const r = String(regionCode || "IN").toUpperCase();
  if (r === "IN") return "Aadhaar / PAN Card No";
  if (r === "US") return "SSN / Driver License / State ID";
  if (r === "UK") return "National Insurance (NI) / NHS No";
  if (r === "SG") return "NRIC / FIN No";
  if (r === "MY") return "MyKad / Passport No";
  if (r === "UAE" || r === "AE") return "Emirates ID / Resident Visa No";
  return "National ID / Passport No";
}

function getRatingLocationLabel(regionCode = "IN") {
  const r = String(regionCode || "IN").toUpperCase();
  if (r === "IN") return "Pincode / City Tier (Zone Rating)";
  if (r === "US") return "ZIP Code & County";
  if (r === "UK") return "Postal Code & Hospital Band";
  if (r === "UAE" || r === "AE") return "Visa Emirate (DHA / DoH)";
  return "Postal / Area Code";
}

function getPaPlanTypeOptions(regionCode = "MY") {
  return [
    { value: 'Individual Comprehensive', label: 'Individual Comprehensive (Proposer Only)' },
    { value: 'Family Package PA', label: 'Family Package PA (Self + Spouse + Children)' },
    { value: 'Group Personal Accident', label: 'Group Personal Accident / GPA (Corporate & SME)' },
    { value: 'Student & Youth Accident Shield', label: 'Student & Youth Accident Shield' },
    { value: 'Senior Citizen Care PA', label: 'Senior Citizen Care PA (Ages 65+)' },
  ];
}

function getPaTerritorialOptions(regionCode = "MY") {
  const r = String(regionCode || "MY").toUpperCase();
  if (r === "MY") {
    return [
      { value: '24 Hours Worldwide Protection', label: '24 Hours Worldwide Protection (Standard)' },
      { value: 'Malaysia & Singapore Only', label: 'Malaysia & Singapore Only' },
      { value: 'Domestic Malaysia (West & East Malaysia) Only', label: 'Domestic Malaysia (West & East Malaysia) Only' },
      { value: 'Worldwide Excluding Sanctioned / War Zones', label: 'Worldwide Excluding Sanctioned / War Zones' },
    ];
  }
  if (r === "SG") {
    return [
      { value: '24 Hours Worldwide Protection', label: '24 Hours Worldwide Protection' },
      { value: 'Singapore & ASEAN Only', label: 'Singapore & ASEAN Only' },
      { value: 'Singapore Domestic Only', label: 'Singapore Domestic Only' },
      { value: 'Worldwide Excluding Sanctioned Zones', label: 'Worldwide Excluding Sanctioned Zones' },
    ];
  }
  if (r === "IN") {
    return [
      { value: '24x7 Worldwide Protection', label: '24x7 Worldwide Protection' },
      { value: 'Domestic India / National Only', label: 'Domestic India / National Only' },
      { value: 'Worldwide Excluding USA / Canada', label: 'Worldwide Excluding USA / Canada' },
    ];
  }
  return [
    { value: '24 Hours Worldwide Protection', label: '24 Hours Worldwide Protection' },
    { value: 'Domestic Territory Only', label: 'Domestic Territory Only' },
    { value: 'Worldwide Excluding Sanctioned / War Zones', label: 'Worldwide Excluding Sanctioned / War Zones' },
  ];
}

function getPaPhysicalDefectOptions() {
  return [
    { value: 'None', label: 'None (Clean Physical Record / Fully Able-Bodied)' },
    { value: 'Defective Vision', label: 'Defective Vision / Loss of Sight in One Eye' },
    { value: 'Hearing Impairment', label: 'Hearing Impairment / Partial or Total Deafness' },
    { value: 'Limb / Hand / Foot Impairment', label: 'Physical Defect / Loss / Impairment of Limb, Hand or Foot' },
    { value: 'Spinal / Mobility Limitation', label: 'Spinal Condition / Musculoskeletal Mobility Limitation' },
    { value: 'Other Underwriting Disclosure', label: 'Other Disclosed Physical Impairment' },
  ];
}

function getPaBeneficiaryRelationshipOptions() {
  return [
    { value: 'Spouse', label: 'Spouse (Husband / Wife)' },
    { value: 'Son', label: 'Son' },
    { value: 'Daughter', label: 'Daughter' },
    { value: 'Father', label: 'Father' },
    { value: 'Mother', label: 'Mother' },
    { value: 'Brother', label: 'Brother' },
    { value: 'Sister', label: 'Sister' },
    { value: 'Fiancé / Partner', label: 'Fiancé / Partner' },
    { value: 'Estate / Legal Representative', label: 'Estate / Legal Representative' },
    { value: 'Other', label: 'Other' },
  ];
}

function getPaMemberRelationshipOptions() {
  return [
    { value: 'Self', label: 'Self (Proposer / Life Assured)' },
    { value: 'Spouse', label: 'Spouse' },
    { value: 'Son', label: 'Son' },
    { value: 'Daughter', label: 'Daughter' },
    { value: 'Father', label: 'Father' },
    { value: 'Mother', label: 'Mother' },
    { value: 'Employee', label: 'Employee / Staff Member' },
  ];
}

function getLifeBeneficiaryRelationshipOptions() {
  return [
    { value: 'Spouse', label: 'Spouse (Husband / Wife)' },
    { value: 'Son', label: 'Son (Child)' },
    { value: 'Daughter', label: 'Daughter (Child)' },
    { value: 'Father', label: 'Father (Parent)' },
    { value: 'Mother', label: 'Mother (Parent)' },
    { value: 'Brother', label: 'Brother (Sibling)' },
    { value: 'Sister', label: 'Sister (Sibling)' },
    { value: 'Fiancé / Partner', label: 'Fiancé / Partner' },
    { value: 'Estate / Legal Heir / Executor', label: 'Estate / Legal Heir / Executor' },
    { value: 'Other', label: 'Other (Specify in Notes)' },
  ];
}

function getTravelDestinationOptions(regionCode = "MY") {
  const r = String(regionCode || "MY").toUpperCase();
  if (r === "MY") {
    return [
      { value: 'Area 1: Domestic Malaysia (West & East Malaysia)', label: 'Area 1: Domestic Malaysia (West & East Malaysia)' },
      { value: 'Area 2: Asia & ASEAN (Singapore, Thailand, Indonesia, Japan, China, etc.)', label: 'Area 2: Asia & ASEAN (Singapore, Thailand, Indonesia, Japan, China, etc.)' },
      { value: 'Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)', label: 'Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)' },
      { value: 'Area 4: Worldwide (Excluding USA, Canada, Nepal & Tibet)', label: 'Area 4: Worldwide (Excluding USA, Canada, Nepal & Tibet)' },
      { value: 'Area 5: Worldwide Comprehensive (Including USA & Canada)', label: 'Area 5: Worldwide Comprehensive (Including USA & Canada)' },
      { value: 'Area 6: Umrah & Hajj Pilgrimage (Special Saudi Arabia Medical Care)', label: 'Area 6: Umrah & Hajj Pilgrimage (Special Saudi Arabia Medical Care)' },
    ];
  }
  if (r === "SG") {
    return [
      { value: 'Area 1: Regional ASEAN (Malaysia, Indonesia, Thailand, Vietnam, etc.)', label: 'Area 1: Regional ASEAN (Malaysia, Indonesia, Thailand, Vietnam, etc.)' },
      { value: 'Area 2: Asia Pacific (Australia, New Zealand, Japan, China, India, etc.)', label: 'Area 2: Asia Pacific (Australia, New Zealand, Japan, China, India, etc.)' },
      { value: 'Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)', label: 'Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)' },
      { value: 'Area 4: Worldwide (Excluding USA & Canada)', label: 'Area 4: Worldwide (Excluding USA & Canada)' },
      { value: 'Area 5: Worldwide (Including USA & Canada)', label: 'Area 5: Worldwide (Including USA & Canada)' },
    ];
  }
  if (r === "IN") {
    return [
      { value: 'Domestic India (National Territory / Bharat Travel)', label: 'Domestic India (National Territory / Bharat Travel)' },
      { value: 'Asia & ASEAN (Thailand, Singapore, Malaysia, UAE, Sri Lanka, Nepal)', label: 'Asia & ASEAN (Thailand, Singapore, Malaysia, UAE, Sri Lanka, Nepal)' },
      { value: 'Schengen & Europe (EUR 30,000 / €30,000 Mandatory Visa Cover)', label: 'Schengen & Europe (EUR 30,000 / €30,000 Mandatory Visa Cover)' },
      { value: 'Gulf & Middle East (GCC Countries)', label: 'Gulf & Middle East (GCC Countries)' },
      { value: 'Worldwide (Excluding USA & Canada)', label: 'Worldwide (Excluding USA & Canada)' },
      { value: 'Worldwide (Including USA & Canada)', label: 'Worldwide (Including USA & Canada)' },
    ];
  }
  if (r === "US") {
    return [
      { value: 'Domestic USA & Canada', label: 'Domestic USA & Canada' },
      { value: 'International (Excluding USA & Canada)', label: 'International (Excluding USA & Canada)' },
      { value: 'International Worldwide Comprehensive', label: 'International Worldwide Comprehensive' },
      { value: 'Schengen & Europe (EUR 30,000 Consular Certified)', label: 'Schengen & Europe (EUR 30,000 Consular Certified)' },
      { value: 'Cruise & International Waters', label: 'Cruise & International Waters' },
    ];
  }
  if (r === "UK") {
    return [
      { value: 'Domestic UK & Channel Islands', label: 'Domestic UK & Channel Islands' },
      { value: 'Europe & Schengen Area (Including Mediterranean Islands)', label: 'Europe & Schengen Area (Including Mediterranean Islands)' },
      { value: 'Worldwide (Excluding USA, Canada, Caribbean & Mexico)', label: 'Worldwide (Excluding USA, Canada, Caribbean & Mexico)' },
      { value: 'Worldwide (Including USA, Canada, Caribbean & Mexico)', label: 'Worldwide (Including USA, Canada, Caribbean & Mexico)' },
      { value: 'Australia & New Zealand', label: 'Australia & New Zealand' },
    ];
  }
  if (r === "UAE" || r === "AE") {
    return [
      { value: 'Regional GCC (Saudi Arabia, Oman, Bahrain, Kuwait, Qatar)', label: 'Regional GCC (Saudi Arabia, Oman, Bahrain, Kuwait, Qatar)' },
      { value: 'Schengen & Europe (EUR 30,000 Mandatory Visa Cover)', label: 'Schengen & Europe (EUR 30,000 Mandatory Visa Cover)' },
      { value: 'Asia & Indian Subcontinent', label: 'Asia & Indian Subcontinent' },
      { value: 'Worldwide (Excluding USA & Canada)', label: 'Worldwide (Excluding USA & Canada)' },
      { value: 'Worldwide (Including USA & Canada)', label: 'Worldwide (Including USA & Canada)' },
    ];
  }
  return [
    { value: 'Domestic Territory', label: 'Domestic Territory Only' },
    { value: 'Regional / Continental Travel', label: 'Regional / Continental Travel' },
    { value: 'Schengen & Europe (EUR 30,000 / €30k Consular Compliant)', label: 'Schengen & Europe (EUR 30,000 / €30k Consular Compliant)' },
    { value: 'Worldwide (Excluding USA & Canada)', label: 'Worldwide (Excluding USA & Canada)' },
    { value: 'Worldwide (Including USA & Canada)', label: 'Worldwide (Including USA & Canada)' },
  ];
}

function getTravelTripTypeOptions(regionCode = "MY") {
  return [
    { value: 'Single Trip', label: 'Single Trip (Standard Short-Stay)' },
    { value: 'Annual Multi-Trip', label: 'Annual Multi-Trip (Frequent Business / Leisure Flyer)' },
    { value: 'Student Overseas', label: 'Student Overseas Travel (Higher Education)' },
    { value: 'Senior Citizen Travel', label: 'Senior Citizen Travel (Ages 65+)' },
    { value: 'Family Travel Package', label: 'Family Travel Package (Spouse & Dependent Children)' },
    { value: 'Corporate / Business Group', label: 'Corporate / SME Business Group Delegations' },
  ];
}

function getTravelPurposeOptions() {
  return [
    { value: 'Holiday / Tourism', label: 'Holiday / Tourism / Leisure' },
    { value: 'Business', label: 'Business Meetings & Corporate Conferences' },
    { value: 'Higher Education (Student)', label: 'Higher Education / Overseas Student' },
    { value: 'Employment / Work', label: 'Employment / Overseas Work Assignment' },
    { value: 'Visiting Friends & Relatives (VFR)', label: 'Visiting Friends & Relatives (VFR)' },
    { value: 'Pilgrimage / Religious (Umrah/Hajj)', label: 'Pilgrimage & Religious (Umrah / Hajj / Holy Land)' },
    { value: 'Cruise / Sea Voyage', label: 'International Cruise & Sailing Voyage' },
  ];
}

function getTravelRelationshipOptions() {
  return [
    { value: 'Self', label: 'Self (Primary Proposer / Life Insured)' },
    { value: 'Spouse', label: 'Spouse (Husband / Wife)' },
    { value: 'Son', label: 'Son' },
    { value: 'Daughter', label: 'Daughter' },
    { value: 'Father', label: 'Father' },
    { value: 'Mother', label: 'Mother' },
    { value: 'Brother', label: 'Brother' },
    { value: 'Sister', label: 'Sister' },
    { value: 'Friend / Companion', label: 'Friend / Travelling Companion' },
    { value: 'Colleague / Employee', label: 'Colleague / Corporate Employee' },
    { value: 'Other', label: 'Other' },
  ];
}

function getInitialValues(fields) {
  return (fields || []).reduce((acc, field) => {
    acc[field.name] = field.type === "toggle" ? false : "";
    return acc;
  }, {});
}

function getDisplayName(c) {
  if (!c) return "Unknown";
  return c.displayName || c.name || c.fullName || `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.businessName || "Unknown";
}

function getInitials(n = "") {
  return n.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase() || "??";
}

function normalizeGenericPolicyType(policyType) {
  const raw = String(policyType || "").trim();
  const lower = raw.toLowerCase();

  if (!raw) return "";
  if (lower.includes("medical") || lower.includes("health")) return "Medical / Health";
  if (lower.includes("personal accident") || lower === "pa") return "Personal Accident";
  if (lower.includes("travel")) return "Travel";
  if (lower.includes("life") || lower.includes("term")) return "Life / Term";

  return raw;
}

function resolveQuoteReference(...values) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

const EDIT_TRANSACTION_TYPES = [
  "Endorsement",
  "Requote",
  "Rebound",
  "Renewal",
  "Correction",
  "Cancellation",
  "Carrier Change",
];

function normalizeTransactionType(value, fallback = "New Business") {
  const raw = String(value ?? "").trim();
  const key = raw.toLowerCase().replace(/\s+/g, " ");

  if (!key) return fallback;
  if (key === "new business") return "New Business";
  if (key === "endorsement") return "Endorsement";
  if (key === "requote" || key === "requoted") return "Requote";
  if (key === "rebound" || key === "reinstatement") return "Rebound";
  if (key === "renewal") return "Renewal";
  if (key === "correction" || key === "edited") return "Correction";
  if (key === "cancellation") return "Cancellation";
  if (key === "carrier change") return "Carrier Change";

  return raw || fallback;
}

function TransactionTypeModal({ value, onConfirm, onClose }) {
  const [selected, setSelected] = useState(normalizeTransactionType(value, "Endorsement"));

  useEffect(() => {
    setSelected(normalizeTransactionType(value, "Endorsement"));
  }, [value]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-lg border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-foreground">Transaction Type</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Choose how this edit should bind</p>
          </div>
          <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-sm border-none bg-transparent text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer">
            <X size={14} />
          </button>
        </div>
        <div className="flex flex-col gap-1.5 px-5 py-4">
          {EDIT_TRANSACTION_TYPES.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSelected(option)}
              className={`flex items-center justify-between rounded-sm border px-3 py-2.5 text-left transition-colors ${selected === option ? "border-primary bg-primary/10" : "border-border bg-transparent hover:bg-muted/40"}`}
            >
              <span className="text-sm font-medium text-foreground">{option}</span>
              {selected === option && <CheckCircle size={16} weight="fill" className="shrink-0 text-primary" />}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" onClick={() => onConfirm(selected)}>Confirm</Button>
        </div>
      </div>
    </div>
  );
}

const BTN_GHOST = "flex items-center justify-center rounded-sm border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer";
const GENDER_OPTIONS = [
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
  { value: "Other", label: "Other" },
];

function getCarriersForPolicyTypeAndRegion(policyType = "", regionCode = "IN") {
  const p = String(policyType || "").toLowerCase();
  const r = String(regionCode || "IN").toUpperCase();

  if (p.includes("medical") || p.includes("health")) {
    if (r === "MY") {
      return [
        { id: "aia-my", name: "AIA Malaysia", website: "https://www.aia.com.my" },
        { id: "great-eastern-my", name: "Great Eastern Life Malaysia", website: "https://www.greateasternlife.com/my" },
        { id: "prudential-my", name: "Prudential Assurance Malaysia", website: "https://www.prudential.com.my" },
        { id: "allianz-my-life", name: "Allianz Life Insurance Malaysia", website: "https://www.allianz.com.my" },
        { id: "etiqa-my", name: "Etiqa Insurance & Takaful", website: "https://www.etiqa.com.my" },
        { id: "zurich-my-life", name: "Zurich Life Insurance Malaysia", website: "https://www.zurich.com.my" },
        { id: "hla-my", name: "Hong Leong Assurance (HLA)", website: "https://www.hla.com.my" },
        { id: "manulife-my", name: "Manulife Insurance Malaysia", website: "https://www.manulife.com.my" },
      ];
    }
    if (r === "SG") {
      return [
        { id: "great-eastern-sg", name: "Great Eastern Singapore", website: "https://www.greateasternlife.com/sg" },
        { id: "prudential-sg", name: "Prudential Singapore", website: "https://www.prudential.com.sg" },
        { id: "aia-sg", name: "AIA Singapore", website: "https://www.aia.com.sg" },
        { id: "singlife", name: "Singlife (Singapore Life)", website: "https://www.singlife.com" },
        { id: "income-sg", name: "Income Insurance (NTUC Income)", website: "https://www.income.com.sg" },
        { id: "raffles-health", name: "Raffles Health Insurance", website: "https://www.raffleshealthinsurance.com" },
      ];
    }
    if (r === "IN") {
      return [
        { id: "star-health", name: "Star Health & Allied Insurance", website: "https://www.starhealth.in" },
        { id: "hdfc-ergo-health", name: "HDFC ERGO Health", website: "https://www.hdfcergo.com" },
        { id: "care-health", name: "Care Health Insurance", website: "https://www.careinsurance.com" },
        { id: "niva-bupa", name: "Niva Bupa Health Insurance", website: "https://www.nivabupa.com" },
        { id: "icici-lombard-health", name: "ICICI Lombard Health", website: "https://www.icicilombard.com" },
        { id: "tata-aig-health", name: "Tata AIG Health", website: "https://www.tataaig.com" },
        { id: "aditya-birla-health", name: "Aditya Birla Health", website: "https://www.adityabirlacapital.com" },
      ];
    }
    if (r === "US") {
      return [
        { id: "unitedhealthcare", name: "UnitedHealthcare", website: "https://www.uhc.com" },
        { id: "bluecross-blueshield", name: "Blue Cross Blue Shield", website: "https://www.bcbs.com" },
        { id: "aetna", name: "Aetna Health", website: "https://www.aetna.com" },
        { id: "cigna", name: "Cigna Healthcare", website: "https://www.cigna.com" },
      ];
    }
    if (r === "UK") {
      return [
        { id: "bupa-uk", name: "Bupa UK", website: "https://www.bupa.co.uk" },
        { id: "axa-health-uk", name: "AXA Health", website: "https://www.axahealth.co.uk" },
        { id: "aviva-health-uk", name: "Aviva Health", website: "https://www.aviva.co.uk" },
        { id: "vitality-health", name: "VitalityHealth", website: "https://www.vitality.co.uk" },
      ];
    }
    return [
      { id: "bupa-global", name: "Bupa Global", website: "https://www.bupaglobal.com" },
      { id: "cigna-global", name: "Cigna Global Health", website: "https://www.cignaglobal.com" },
      { id: "allianz-care", name: "Allianz Care", website: "https://www.allianzcare.com" },
      { id: "axa-global", name: "AXA Global Healthcare", website: "https://www.axaglobalhealthcare.com" },
    ];
  }

  if (p.includes("personal accident") || p.includes("pa")) {
    if (r === "MY") {
      return [
        { id: "allianz-my-pa", name: "Allianz General Malaysia", website: "https://www.allianz.com.my" },
        { id: "etiqa-my-pa", name: "Etiqa General Insurance", website: "https://www.etiqa.com.my" },
        { id: "kurnia-my-pa", name: "Kurnia Insurans (AmGeneral)", website: "https://www.kurnia.com" },
        { id: "msig-my-pa", name: "MSIG Insurance Malaysia", website: "https://www.msig.com.my" },
        { id: "zurich-my-pa", name: "Zurich General Malaysia", website: "https://www.zurich.com.my" },
        { id: "tokio-marine-my-pa", name: "Tokio Marine Insurans Malaysia", website: "https://www.tokiomarine.com/my" },
        { id: "chubb-my-pa", name: "Chubb Insurance Malaysia", website: "https://www.chubb.com/my" },
        { id: "berjaya-sompo-my-pa", name: "Berjaya Sompo Insurance", website: "https://www.berjayasompo.com.my" },
      ];
    }
    if (r === "SG") {
      return [
        { id: "income-sg-pa", name: "Income Insurance PA", website: "https://www.income.com.sg" },
        { id: "chubb-sg-pa", name: "Chubb Insurance Singapore", website: "https://www.chubb.com/sg" },
        { id: "aia-sg-pa", name: "AIA Singapore PA", website: "https://www.aia.com.sg" },
        { id: "great-eastern-sg-pa", name: "Great Eastern Singapore PA", website: "https://www.greateasternlife.com/sg" },
      ];
    }
    if (r === "IN") {
      return [
        { id: "hdfc-ergo-pa", name: "HDFC ERGO General", website: "https://www.hdfcergo.com" },
        { id: "icici-lombard-pa", name: "ICICI Lombard General", website: "https://www.icicilombard.com" },
        { id: "tata-aig-pa", name: "Tata AIG General", website: "https://www.tataaig.com" },
        { id: "bajaj-allianz-pa", name: "Bajaj Allianz General", website: "https://www.bajajallianz.com" },
        { id: "new-india-pa", name: "New India Assurance", website: "https://www.newindia.co.in" },
      ];
    }
    return [
      { id: "chubb-pa", name: "Chubb Insurance", website: "https://www.chubb.com" },
      { id: "aig-pa", name: "AIG Personal Accident", website: "https://www.aig.com" },
      { id: "zurich-pa", name: "Zurich Insurance", website: "https://www.zurich.com" },
      { id: "allianz-pa", name: "Allianz General", website: "https://www.allianz.com" },
    ];
  }

  if (p.includes("travel")) {
    if (r === "MY") {
      return [
        { id: "allianz-my-travel", name: "Allianz Travel Care Malaysia", website: "https://www.allianz.com.my" },
        { id: "etiqa-my-travel", name: "Etiqa TripCare 360", website: "https://www.etiqa.com.my" },
        { id: "msig-my-travel", name: "MSIG TravelRight Plus", website: "https://www.msig.com.my" },
        { id: "zurich-my-travel", name: "Zurich Travel Insurance Malaysia", website: "https://www.zurich.com.my" },
        { id: "tune-protect-travel", name: "Tune Protect Travel Insurance", website: "https://www.tuneprotect.com" },
        { id: "sompo-travelsafe", name: "Berjaya Sompo Travelsafe", website: "https://www.berjayasompo.com.my" },
        { id: "chubb-my-travel", name: "Chubb Travel Insurance", website: "https://www.chubb.com/my" },
      ];
    }
    if (r === "SG") {
      return [
        { id: "income-sg-travel", name: "Income Travel Insurance", website: "https://www.income.com.sg" },
        { id: "chubb-sg-travel", name: "Chubb Travel Insurance Singapore", website: "https://www.chubb.com/sg" },
        { id: "fwd-sg-travel", name: "FWD Singapore Travel", website: "https://www.fwd.com.sg" },
        { id: "aig-sg-travel", name: "AIG Singapore Travel Guard", website: "https://www.aig.sg" },
      ];
    }
    if (r === "IN") {
      return [
        { id: "tata-aig-travel", name: "Tata AIG Travel Guard", website: "https://www.tataaig.com" },
        { id: "hdfc-ergo-travel", name: "HDFC ERGO Travel Protect", website: "https://www.hdfcergo.com" },
        { id: "bajaj-allianz-travel", name: "Bajaj Allianz Global Travel", website: "https://www.bajajallianz.com" },
        { id: "icici-lombard-travel", name: "ICICI Lombard Travel", website: "https://www.icicilombard.com" },
        { id: "reliance-general-travel", name: "Reliance Travel Care", website: "https://www.reliancegeneral.co.in" },
      ];
    }
    if (r === "US") {
      return [
        { id: "allianz-us-travel", name: "Allianz Global Assistance US", website: "https://www.allianztravelinsurance.com" },
        { id: "aig-us-travelguard", name: "Travel Guard by AIG", website: "https://www.travelguard.com" },
        { id: "travelex-insurance", name: "Travelex Insurance Services", website: "https://www.travelexinsurance.com" },
        { id: "berkshire-travel", name: "Berkshire Hathaway Travel Protection", website: "https://www.bhtp.com" },
        { id: "seven-corners", name: "Seven Corners Travel Insurance", website: "https://www.sevencorners.com" },
      ];
    }
    if (r === "UK") {
      return [
        { id: "aviva-uk-travel", name: "Aviva Travel Insurance", website: "https://www.aviva.co.uk" },
        { id: "axa-uk-travel", name: "AXA Travel Insurance UK", website: "https://www.axainsurance.com" },
        { id: "staysure-uk-travel", name: "Staysure Travel Insurance", website: "https://www.staysure.co.uk" },
        { id: "churchill-travel", name: "Churchill Travel Insurance", website: "https://www.churchill.com" },
        { id: "post-office-travel", name: "Post Office Travel Money & Insurance", website: "https://www.postoffice.co.uk" },
      ];
    }
    if (r === "UAE" || r === "AE") {
      return [
        { id: "sukoon-uae-travel", name: "Sukoon (Oman Insurance) Travel", website: "https://www.sukoon.com" },
        { id: "gig-gulf-travel", name: "GIG Gulf (formerly AXA) Travel", website: "https://www.giggulf.ae" },
        { id: "orient-uae-travel", name: "Orient Insurance Travel", website: "https://www.insuranceorient.com" },
        { id: "qic-uae-travel", name: "Qatar Insurance (QIC) Travel", website: "https://www.qic.online" },
      ];
    }
    return [
      { id: "allianz-travel", name: "Allianz Global Assistance", website: "https://www.allianztravelinsurance.com" },
      { id: "aig-travelguard", name: "Travel Guard by AIG", website: "https://www.travelguard.com" },
      { id: "world-nomads", name: "World Nomads Travel", website: "https://www.worldnomads.com" },
      { id: "axa-travel", name: "AXA Assistance Travel", website: "https://www.axatravelinsurance.com" },
    ];
  }

  if (p.includes("life") || p.includes("term")) {
    if (r === "MY") {
      return [
        { id: "great-eastern-life-my", name: "Great Eastern Life Malaysia", website: "https://www.greateasternlife.com/my" },
        { id: "prudential-life-my", name: "Prudential Assurance Malaysia", website: "https://www.prudential.com.my" },
        { id: "aia-life-my", name: "AIA Malaysia Life", website: "https://www.aia.com.my" },
        { id: "allianz-life-my", name: "Allianz Life Malaysia", website: "https://www.allianz.com.my" },
        { id: "hla-life-my", name: "Hong Leong Assurance (HLA)", website: "https://www.hla.com.my" },
        { id: "sun-life-my", name: "Sun Life Malaysia", website: "https://www.sunlife.com.my" },
        { id: "manulife-life-my", name: "Manulife Insurance Malaysia", website: "https://www.manulife.com.my" },
        { id: "zurich-life-my", name: "Zurich Life Malaysia", website: "https://www.zurich.com.my" },
        { id: "etiqa-life-my", name: "Etiqa Life Insurance", website: "https://www.etiqa.com.my" },
      ];
    }
    if (r === "SG") {
      return [
        { id: "great-eastern-life-sg", name: "Great Eastern Life Singapore", website: "https://www.greateasternlife.com/sg" },
        { id: "prudential-life-sg", name: "Prudential Singapore", website: "https://www.prudential.com.sg" },
        { id: "aia-life-sg", name: "AIA Singapore Life", website: "https://www.aia.com.sg" },
        { id: "singlife-life", name: "Singlife Singapore Life", website: "https://www.singlife.com" },
        { id: "income-life-sg", name: "Income Insurance Life", website: "https://www.income.com.sg" },
        { id: "manulife-life-sg", name: "Manulife Singapore", website: "https://www.manulife.com.sg" },
      ];
    }
    if (r === "IN") {
      return [
        { id: "lic-india", name: "Life Insurance Corporation (LIC)", website: "https://www.licindia.in" },
        { id: "hdfc-life", name: "HDFC Life Insurance", website: "https://www.hdfclife.com" },
        { id: "icici-pru-life", name: "ICICI Prudential Life", website: "https://www.iciciprulife.com" },
        { id: "max-life", name: "Max Life Insurance", website: "https://www.maxlifeinsurance.com" },
        { id: "sbi-life", name: "SBI Life Insurance", website: "https://www.sbilife.co.in" },
        { id: "tata-aia-life", name: "Tata AIA Life", website: "https://www.tataaia.com" },
      ];
    }
    if (r === "US") {
      return [
        { id: "prudential-us-life", name: "Prudential Financial", website: "https://www.prudential.com" },
        { id: "metlife-us", name: "MetLife", website: "https://www.metlife.com" },
        { id: "new-york-life-us", name: "New York Life", website: "https://www.newyorklife.com" },
        { id: "northwestern-mutual-us", name: "Northwestern Mutual", website: "https://www.northwesternmutual.com" },
        { id: "lincoln-financial", name: "Lincoln Financial Group", website: "https://www.lfg.com" },
        { id: "mutual-of-omaha", name: "Mutual of Omaha", website: "https://www.mutualofomaha.com" },
      ];
    }
    if (r === "UK") {
      return [
        { id: "legal-and-general-uk", name: "Legal & General Life", website: "https://www.legalandgeneral.com" },
        { id: "aviva-life-uk", name: "Aviva Life UK", website: "https://www.aviva.co.uk" },
        { id: "royal-london-uk", name: "Royal London Life", website: "https://www.royallondon.com" },
        { id: "vitality-life-uk", name: "VitalityLife", website: "https://www.vitality.co.uk" },
        { id: "scottish-widows-uk", name: "Scottish Widows", website: "https://www.scottishwidows.co.uk" },
        { id: "zurich-uk-life", name: "Zurich UK Life", website: "https://www.zurich.co.uk" },
      ];
    }
    if (r === "UAE" || r === "AE") {
      return [
        { id: "sukoon-uae-life", name: "Sukoon Insurance Life (Oman Ins)", website: "https://www.sukoon.com" },
        { id: "zurich-me-life", name: "Zurich Middle East Life", website: "https://www.zurich.ae" },
        { id: "metlife-gulf", name: "MetLife Gulf", website: "https://www.metlife.ae" },
        { id: "gig-gulf-life", name: "GIG Gulf Life", website: "https://www.giggulf.ae" },
        { id: "aman-uae-life", name: "Dubai Islamic Insurance (Aman)", website: "https://www.aman.ae" },
      ];
    }
    return [
      { id: "prudential", name: "Prudential Life", website: "https://www.prudential.com" },
      { id: "metlife", name: "MetLife", website: "https://www.metlife.com" },
      { id: "new-york-life", name: "New York Life", website: "https://www.newyorklife.com" },
      { id: "northwestern-mutual", name: "Northwestern Mutual", website: "https://www.northwesternmutual.com" },
    ];
  }

  if (r === "MY") {
    return [
      { id: "allianz-my", name: "Allianz General Insurance Malaysia", website: "https://www.allianz.com.my" },
      { id: "etiqa-my", name: "Etiqa General Insurance", website: "https://www.etiqa.com.my" },
      { id: "msig-my", name: "MSIG Insurance Malaysia", website: "https://www.msig.com.my" },
      { id: "kurnia-my", name: "Kurnia Insurans (AmGeneral)", website: "https://www.kurnia.com" },
      { id: "zurich-my", name: "Zurich General Insurance Malaysia", website: "https://www.zurich.com.my" },
      { id: "tokio-marine-my", name: "Tokio Marine Insurans Malaysia", website: "https://www.tokiomarine.com/my" },
      { id: "chubb-my", name: "Chubb Insurance Malaysia", website: "https://www.chubb.com/my" },
      { id: "berjaya-sompo-my", name: "Berjaya Sompo Insurance", website: "https://www.berjayasompo.com.my" },
    ];
  }

  return [
    { id: "zurich", name: "Zurich Insurance", website: "https://www.zurich.com" },
    { id: "allianz", name: "Allianz Insurance", website: "https://www.allianz.com" },
    { id: "aig", name: "AIG Insurance", website: "https://www.aig.com" },
    { id: "chubb", name: "Chubb Insurance", website: "https://www.chubb.com" },
  ];
}

function normalizeCarrierEntries(value, policyType = "", regionCode = "IN") {
  const catalog = getCarriersForPolicyTypeAndRegion(policyType, regionCode);
  const fallback = catalog.map((carrier, index) => ({
    ...carrier,
    enabled: index < 3,
    isCustom: false,
  }));

  if (!Array.isArray(value) || value.length === 0) return fallback;

  return value.map((item, index) => {
    if (typeof item === "string") {
      const trimmed = item.trim();
      const catMatch = catalog.find((c) => c.id === trimmed || c.name === trimmed);
      return {
        id: catMatch?.id || trimmed,
        name: catMatch?.name || trimmed,
        enabled: index < 3,
        isCustom: !catMatch,
        website: catMatch?.website || null,
      };
    }

    if (item && typeof item === "object") {
      const catMatch = catalog.find((c) => c.id === item.id || c.name === item.name);
      return {
        id: String(item.id || catMatch?.id || item.name || `carrier-${index}`),
        name: String(item.name || catMatch?.name || item.id || `Carrier ${index + 1}`),
        enabled: item.enabled != null ? Boolean(item.enabled) : index < 3,
        isCustom: item.isCustom != null ? Boolean(item.isCustom) : !catMatch,
        website: item.website || catMatch?.website || null,
      };
    }

    return {
      id: `carrier-${index}`,
      name: `Carrier ${index + 1}`,
      enabled: index < 3,
      isCustom: true,
      website: null,
    };
  });
}

function getGenericDefaultCarriers(policyType = "", regionCode = "IN") {
  return normalizeCarrierEntries(null, policyType, regionCode);
}

function normalizeQuoteSource(source) {
  if (!source || typeof source !== "object") return {};

  const merged = {
    ...(source.setup && typeof source.setup === "object" ? source.setup : {}),
    ...(source.policy && typeof source.policy === "object" ? source.policy : {}),
    ...(source.medical && typeof source.medical === "object" ? source.medical : {}),
    ...(source.personalAccident && typeof source.personalAccident === "object" ? source.personalAccident : {}),
    ...(source.travel && typeof source.travel === "object" ? source.travel : {}),
    ...(source.lifeTerm && typeof source.lifeTerm === "object" ? source.lifeTerm : {}),
    ...source,
  };

  if (merged.quoteData && typeof merged.quoteData === "object") {
    Object.assign(merged, merged.quoteData);
  } else if (merged.data && merged.data.quoteData && typeof merged.data.quoteData === "object") {
    Object.assign(merged, merged.data.quoteData);
  }

  if ("carriers" in merged) {
    merged.carriers = normalizeCarrierEntries(merged.carriers);
    merged.setup = {
      ...(merged.setup && typeof merged.setup === "object" ? merged.setup : {}),
      carriers: merged.carriers,
    };
  } else if (merged.setup && typeof merged.setup === "object" && Array.isArray(merged.setup.carriers)) {
    merged.carriers = normalizeCarrierEntries(merged.setup.carriers);
  }

  return merged;
}

function CarrierPicker({ value, onChange, policyType = "", regionCode = "IN" }) {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const carriers = normalizeCarrierEntries(value, policyType, regionCode);
  const enabledCount = carriers.filter((carrier) => carrier.enabled).length;
  const selectAll = carriers.length > 0 && enabledCount === carriers.length;

  const commit = (next) => onChange(next);

  const toggleCarrier = (carrierId) => {
    commit(carriers.map((carrier) => (carrier.id === carrierId ? { ...carrier, enabled: !carrier.enabled } : carrier)));
  };

  const handleSelectAll = (checked) => {
    commit(carriers.map((carrier) => ({ ...carrier, enabled: checked })));
  };

  const addCustomCarrier = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const carrierId = slug || `carrier-${Date.now()}`;
    const next = [
      ...carriers,
      {
        id: carrierId,
        name: trimmed,
        website: website.trim() || null,
        enabled: true,
        isCustom: true,
      },
    ];
    commit(next);
    setName("");
    setWebsite("");
    setShowModal(false);
  };

  return (
    <>
      <div className="md:col-span-2 rounded border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-sm shrink-0 bg-primary/15">
              <Shield size={14} className="text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Select Underwriting Carriers</p>
              <p className="text-xs text-muted-foreground">{enabledCount} of {carriers.length} selected for quoting</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Select All</span>
            <button
              type="button"
              onClick={() => handleSelectAll(!selectAll)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${selectAll ? "border-primary bg-primary" : "border-muted-foreground bg-transparent"}`}
            >
              <span className={`h-3 w-3 rounded-full bg-white transition-transform ${selectAll ? "translate-x-4" : "translate-x-1"}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 p-4 md:grid-cols-2">
          {carriers.map((carrier) => (
            <div
              key={carrier.id}
              role="button"
              onClick={() => toggleCarrier(carrier.id)}
              className="flex items-center justify-between gap-2 rounded-sm border p-2.5 text-left transition-colors cursor-pointer hover:bg-muted/30"
              style={{ borderColor: carrier.enabled ? "hsl(var(--primary))" : "var(--border)", background: carrier.enabled ? "color-mix(in srgb, hsl(var(--primary)) 6%, transparent)" : "transparent" }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCarrier(carrier.id);
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${carrier.enabled ? "border-primary bg-primary" : "border-muted-foreground bg-transparent"}`}
                >
                  <span className={`h-3 w-3 rounded-full bg-white transition-transform ${carrier.enabled ? "translate-x-4" : "translate-x-1"}`} />
                </button>
                <span className="truncate text-sm font-medium text-foreground select-none">{carrier.name}</span>
              </div>
              {carrier.isCustom && (
                <span className="shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-medium" style={{ background: "color-mix(in srgb, #eab308 12%, transparent)", color: "#eab308" }}>
                  offline
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-4 pb-3 pt-2">
          <p className="text-xs text-muted-foreground">Carrier not listed? Add as custom agency carrier.</p>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-sm border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <Plus size={11} /> Add Carrier
          </button>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm overflow-hidden rounded border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-foreground">Add Custom Carrier</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Configure broker carrier portal</p>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="flex h-7 w-7 items-center justify-center rounded-sm border-none bg-transparent text-muted-foreground hover:bg-muted cursor-pointer">
                <X size={14} />
              </button>
            </div>
            <div className="flex flex-col gap-3 px-5 py-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-muted-foreground">Carrier Name *</label>
                <input
                  autoFocus
                  className="flex h-9 w-full rounded-sm border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/60 focus:ring-1 focus:ring-primary/20 hover:border-primary/40"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Zurich, Star Health"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-muted-foreground">Website / Portal URL</label>
                <input
                  className="flex h-9 w-full rounded-sm border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/60 focus:ring-1 focus:ring-primary/20 hover:border-primary/40"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://carrier-portal.com"
                />
                <p className="text-[11px] text-muted-foreground">Direct link to carrier portal</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
              <button type="button" onClick={() => setShowModal(false)} className="inline-flex h-8 items-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={addCustomCarrier} className="inline-flex h-8 items-center gap-1.5 rounded-sm border-none bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer">
                <Check size={13} /> Add Carrier
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function getClientSnapshot(client) {
  if (!client || typeof client !== "object") return {};

  return {
    clientId: client.id || "",
    clientName: client.fullName || client.businessName || client.displayName || client.name || "",
    clientPhone: client.phone || "",
    clientEmail: client.email || "",
    clientIdType: client.idType || "",
    clientIdNo: client.idNumber || client.nric || client.icNumber || "",
    clientAddress: client.riskAddress || client.address || client.fullAddress || client.addressLine1 || "",
  };
}

function StepBarLocal({ steps, stepIndex, onSelect, issues = [], isRestored = false }) {
  return (
    <div className="shrink-0 border-b border-border bg-card">
      <div className="flex items-stretch overflow-x-auto">
        {steps.map((label, i) => {
          const isActive = i === stepIndex;
          const isReview = i === steps.length - 1;
          const stepIssues = issues.filter((it) => it.step === i);
          const hasError = isReview ? issues.length > 0 : (stepIssues.length > 0 && (isRestored || i <= stepIndex));
          const isDone = isReview ? issues.length === 0 : (stepIssues.length === 0 && (isRestored || i < stepIndex));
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
            <button key={label} type="button" onClick={() => onSelect(i)} className="relative flex items-center gap-2 px-4 py-3 cursor-pointer border-none bg-transparent transition-colors hover:bg-muted/30 whitespace-nowrap shrink-0">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: circleBg, color: circleColor }}>
                {hasError && !isActive ? <Warning size={11} weight="fill" /> : isDone && !isActive ? <Check size={11} /> : i + 1}
              </div>
              <span className="text-xs font-medium" style={{ color: isActive ? "hsl(var(--primary))" : hasError ? "hsl(var(--destructive))" : isDone ? "#22c55e" : "var(--muted-foreground)" }}>{label}</span>
              {isActive && <span className="absolute bottom-0 left-0 right-0 h-0.5" style={{ background: "hsl(var(--primary))" }} />}
              {i < steps.length - 1 && <span className="ml-1 h-px w-4 shrink-0 rounded-full" style={{ background: hasError ? "hsl(var(--destructive))" : isDone ? "#22c55e" : "var(--border)" }} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepFooterLocal({ steps, stepIndex, onBack, onNext, onSave, draftSaved, hasErrors }) {
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  return (
    <div className="shrink-0 border-t border-border bg-card px-6 py-3 flex items-center justify-between gap-3">
      <button type="button" onClick={onBack}
        className="flex items-center gap-2 h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer">
        <ArrowLeft size={13} /> Back
      </button>
      <span className="text-xs text-muted-foreground">{stepIndex + 1} / {steps.length}</span>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onSave}
          className="flex items-center gap-2 h-8 px-4 rounded-sm border border-border bg-background text-sm font-medium transition-colors cursor-pointer"
          style={{ color: draftSaved ? "#22c55e" : "var(--foreground)", borderColor: draftSaved ? "#22c55e" : "var(--border)" }}>
          {draftSaved ? <><CheckCircle size={13} weight="fill" style={{ color: "#22c55e" }} /> Saved!</> : <><FloppyDisk size={13} /> Save Draft</>}
        </button>
        <button type="button" onClick={onNext} disabled={isLast && hasErrors}
          className="flex items-center gap-2 h-8 px-5 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
          style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
          {isLast ? <><CheckCircle size={13} /> Submit & Compare</> : <>Continue <ArrowRight size={13} /></>}
        </button>
      </div>
    </div>
  );
}

function SectionCardLocal({ icon, title, subtitle, children }) {
  return (
    <div className="rounded border border-border bg-card shadow-sm overflow-hidden mb-4">
      <div className="flex items-center gap-2.5 px-4 py-2.5 border-b border-border">
        <div className="flex h-7 w-7 items-center justify-center rounded-sm shrink-0" style={{ background: "color-mix(in srgb, hsl(var(--primary)) 15%, transparent)" }}>
          <span style={{ color: "hsl(var(--primary))" }}>{icon}</span>
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function ClientSidebarLocal(props) {
  return <ClientSidebarRail {...props} />;
}

// ── Main Generic Quote Wizard Component ──────────────────────────────────────

export default function GenericQuote({
  policyType,
  clientId,
  onSubmit,
  onBack,
  clientBreadcrumbSource,
  setActivePage: setActivePageProp,
}) {
  const [currentStep, setCurrentStep] = useState(1);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const normalizedPolicyType = useMemo(() => normalizeGenericPolicyType(policyType), [policyType]);
  const fields = useMemo(() => quoteFieldConfig[normalizedPolicyType] || [], [normalizedPolicyType]);
  const policyTypeKey = String(normalizedPolicyType || "").toLowerCase();
  const isMedical = policyTypeKey === "medical / health";
  const isPersonalAccident = policyTypeKey === "personal accident";
  const isTravel = policyTypeKey === "travel";
  const isLifeTerm = policyTypeKey === "life / term";

  const MED_STEPS = ["Setup", "Policy Details", "Insured Members", "Coverage & Riders", "Review"];
  const PA_STEPS = ["Setup", "Policy Details", "Occupation & Members", "4-Pillars Coverage", "Review"];
  const TRAVEL_STEPS = ["Setup", "Trip Details", "Travellers Roster", "Coverage & Limits", "Review"];
  const LIFE_STEPS = ["Setup", "Policy Details", "Underwriting Profile", "Sum Assured & Riders", "Review"];

  const settings = useSettings();
  const regionCode = settings?.regionCode || settings?.countryCode || "IN";
  const currencySymbol =
    settings?.regionPreset?.currencySymbol ||
    (settings?.currencySymbol && settings.currencySymbol !== "$" ? settings.currencySymbol : null) ||
    getCurrencySymbol(getCurrencyForRegion(regionCode), regionCode);
  const isIndia = regionCode === "IN";
  const isMalaysia = regionCode === "MY";
  const isSingapore = regionCode === "SG";
  const isUS = regionCode === "US";
  const isUK = regionCode === "UK";

  const quoteReferenceSeed = useQuoteReferenceSeed(
    settings?.documentNumbering?.quote || {},
    regionCode
  );

  const defaultMedCarriers = useMemo(() => getGenericDefaultCarriers("Medical / Health", regionCode), [regionCode]);
  const defaultPaCarriers = useMemo(() => getGenericDefaultCarriers("Personal Accident", regionCode), [regionCode]);
  const defaultTravelCarriers = useMemo(() => getGenericDefaultCarriers("Travel", regionCode), [regionCode]);
  const defaultLifeCarriers = useMemo(() => getGenericDefaultCarriers("Life / Term", regionCode), [regionCode]);

  const travelMedicalOptions = useMemo(() => [
    { value: '50000', label: `${currencySymbol}50,000 (Basic Overseas Cover)` },
    { value: '100000', label: `${currencySymbol}100,000 (Standard Overseas Cover)` },
    { value: '250000', label: `${currencySymbol}250,000 (Recommended - Meets Schengen EUR 30k Requirement)` },
    { value: '500000', label: `${currencySymbol}500,000 (Comprehensive Executive Cover)` },
    { value: '1000000', label: `${currencySymbol}1,000,000 (Platinum Global Comprehensive)` },
    { value: '2000000', label: `${currencySymbol}2,000,000 (Unlimited / Full Cost Premier)` },
  ], [currencySymbol]);

  const travelDeductibleOptions = useMemo(() => [
    { value: '0', label: `${currencySymbol}0 Zero Deductible (First Dollar Cover)` },
    { value: '50', label: `${currencySymbol}50 Standard Excess` },
    { value: '100', label: `${currencySymbol}100 Excess` },
    { value: '250', label: `${currencySymbol}250 Excess` },
  ], [currencySymbol]);

  const travelLiabilityOptions = useMemo(() => [
    { value: '250000', label: `${currencySymbol}250,000 Standard Third-Party Liability` },
    { value: '500000', label: `${currencySymbol}500,000 Executive Third-Party Liability` },
    { value: '1000000', label: `${currencySymbol}1,000,000 Comprehensive Liability` },
  ], [currencySymbol]);

  const policyDraft = useAppStore((s) => s.policyDraft);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const setActivePageStore = useAppStore((s) => s.setActivePage);
  const setActivePage = setActivePageProp ?? setActivePageStore;
  const quoteDrafts = useAppStore((s) => s.quoteDrafts ?? []);
  const client = useAppStore((s) => {
    const targetId = s.policyDraft?.clientId || s.activeClientId || clientId;
    return (targetId ? s.clients.find((c) => String(c?.id) === String(targetId)) : null)
      ?? (s.policyDraft?.clientName ? s.clients.find((c) =>
          c.name === s.policyDraft.clientName ||
          c.displayName === s.policyDraft.clientName ||
          c.businessName === s.policyDraft.clientName ||
          c.fullName === s.policyDraft.clientName
        ) : null)
      ?? null;
  });

  const handleBack = () => {
    if (typeof onBack === "function") {
      onBack();
    } else if (typeof setActivePage === "function") {
      setActivePage("Quotes");
    }
  };

  const backLabel =
    policyDraft?.sourcePage === "ClientView" ||
    policyDraft?.origin === "ClientView" ||
    policyDraft?.returnPage === "ClientView" ||
    Boolean(policyDraft?.clientId && client)
      ? "Back to Client"
      : (clientBreadcrumbSource === "Quotes" ? "Back to Quotes" : "All Clients");

  const saveQuoteDraft = useAppStore((s) => s.saveQuoteDraft);
  useQuoteDraftRestore();

  const prefInsurer = String(client?.preferredInsurer || client?.preferredCarrier || client?.insurer || "").trim();
  const initialFieldValues = useMemo(() => {
    let list = getGenericDefaultCarriers(normalizedPolicyType, regionCode);
    if (prefInsurer) {
      const lowerPref = prefInsurer.toLowerCase();
      const existingIdx = list.findIndex(
        (c) => c.name.toLowerCase() === lowerPref || c.name.toLowerCase().includes(lowerPref) || lowerPref.includes(c.name.toLowerCase())
      );
      if (existingIdx !== -1) {
        list = list.map((c, i) => i === existingIdx ? { ...c, enabled: true, isPreferred: true } : c);
      } else {
        list = [{ id: "pref_" + Date.now(), name: prefInsurer, enabled: true, isCustom: true, isPreferred: true }, ...list];
      }
    }
    return {
      ...getInitialValues(fields),
      carriers: list,
    };
  }, [fields, normalizedPolicyType, regionCode, prefInsurer]);

  const [formValues, setFormValues] = useState(initialFieldValues);
  const [prefillBannerClient, setPrefillBannerClient] = useState("");
  const [genericDraftSaved, setGenericDraftSaved] = useState(false);
  const [showTransactionTypeModal, setShowTransactionTypeModal] = useState(false);
  const [pendingTransactionType, setPendingTransactionType] = useState("Endorsement");
  const draftIdRef = useRef(null);
  const hydratedDraftIdRef = useRef(null);
  const isDirtyRef = useRef(false);

  const todayYmd = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const proposerMaxDob = useMemo(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  // Member Constructors
  const blankMember = () => ({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    fullName: "",
    dob: "",
    gender: "Male",
    relationship: "Self",
    idNo: "",
    heightCm: "",
    weightKg: "",
    pedDisclosure: "None",
    smokerStatus: "Non-Smoker",
    occupationClass: "Class 1",
    smoker: false,
    alcohol: "Non-drinker",
  });

  const blankPaMember = () => ({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    fullName: "",
    relationship: "Self",
    dob: "",
    gender: "Male",
    idNo: "",
    occupationClass: "Class 1",
    designation: "",
    annualIncome: "",
  });

  const blankNominee = (defaultShare = "100") => ({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: "",
    idNo: "",
    relationship: "Spouse",
    dob: "",
    share: defaultShare,
    appointeeName: "",
  });

  const blankTraveller = (defaultRel = "Self") => ({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    fullName: "",
    relationship: defaultRel,
    dob: "",
    gender: "Male",
    passportNo: "",
    passportExpiry: "",
    nationalId: "",
    nationality: isIndia ? "Indian" : isMalaysia ? "Malaysian" : isSingapore ? "Singaporean" : isUS ? "American" : isUK ? "British" : "Citizen",
    preExistingEmergency: false,
    preExistingDetails: "",
    preExistingMedications: "",
    preExistingStability: "Stable (> 12 Months, No Hospital Admissions)",
    preExistingPhysician: "",
  });

  // Step States
  const [medStep, setMedStep] = useState(0);
  const [medDraftSaved, setMedDraftSaved] = useState(false);
  const [medical, setMedical] = useState(() => ({
    quoteRef: quoteReferenceSeed,
    quoteRefAutoSeeded: Boolean(quoteReferenceSeed),
    newOrRenewal: "New",
    ratingLocation: "",
    internalNotes: "",
    carriers: defaultMedCarriers,
    effectiveDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    coverNoteNo: "",
    priorInsurer: "",
    priorPolicyExpiry: "",
    anyLapses: false,
    priorClaimsCount: "1",
    priorClaimsAmount: "",
    priorPolicyNumber: "",
    priorNcbBonus: "0",
    lapseReason: "None",
    priorClaimsNature: "",
    planType: "Family Floater",
    paymentFrequency: "Annual",
    proposerIncome: "",
    members: [blankMember()],
    annualLimit: isMalaysia ? "1000000" : isIndia ? "1000000" : "250000",
    roomAndBoard: isMalaysia ? "No Capping (Single Bedded Private Room)" : "No Capping (Single Private AC Room)",
    pedWaitingPeriod: isMalaysia ? "Standard (12 Months / 365 Days)" : "Standard (36 Months)",
    copaymentScheme: isMalaysia ? "Zero Deductible (100% Full Hospital Coverage)" : "Zero Deductible",
    cashlessGl: true,
    outpatientCover: false,
    dentalCover: false,
    opticalCover: false,
    maternityCover: false,
    criticalIllnessRider: false,
    dailyHospitalCash: false,
    ayushCover: true,
    restorationBenefit: true,
    deductible: "0",
    coinsurancePct: "0",
  }));

  const [paStep, setPaStep] = useState(0);
  const [paDraftSaved, setPaDraftSaved] = useState(false);
  const [personalAccident, setPersonalAccident] = useState(() => ({
    quoteRef: quoteReferenceSeed,
    quoteRefAutoSeeded: Boolean(quoteReferenceSeed),
    newOrRenewal: "New",
    internalNotes: "",
    carriers: defaultPaCarriers,
    effectiveDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    coverNoteNo: "",
    paymentFrequency: "Annual",
    priorInsurer: "",
    priorPolicyExpiry: "",
    anyPriorClaims: false,
    priorClaimsCount: "1",
    priorClaimsAmount: "",
    priorClaimsNature: "",
    priorPolicyNumber: "",
    physicalDefect: "None",
    planType: "Individual Comprehensive",
    members: [blankPaMember()],
    deathBenefit: isIndia ? "2500000" : "250000",
    permanentDisability: isIndia ? "3750000" : "375000",
    permanentPartialDisability: "Scale as per Policy Schedule (Continental)",
    dailyHospitalIncome: isIndia ? "15000" : "1000",
    medicalExpenses: isIndia ? "250000" : isMalaysia ? "15000" : "25000",
    tcmCover: true,
    tcmLimit: isIndia ? "10000" : "1000",
    doubleIndemnityPublic: true,
    doubleIndemnityOverseas: false,
    snatchTheftCover: true,
    snatchTheftAmount: isIndia ? "25000" : "1500",
    infectiousDiseaseCover: true,
    infectiousDiseaseAmount: isIndia ? "25000" : "2000",
    mobilityAidsAmbulance: true,
    childEducation: true,
    brokenBonesRider: false,
    funeralExpenses: true,
    territorialLimit: isIndia ? "24x7 Worldwide Protection" : "24 Hours Worldwide Protection",
    nomineeName: "",
    nomineeId: "",
    nomineeRel: "Spouse",
    nomineeShare: "100",
    appointeeName: "",
    nominees: [blankNominee("100")],
  }));

  const [travelStep, setTravelStep] = useState(0);
  const [travelDraftSaved, setTravelDraftSaved] = useState(false);
  const [travel, setTravel] = useState(() => ({
    quoteRef: quoteReferenceSeed,
    quoteRefAutoSeeded: Boolean(quoteReferenceSeed),
    tripType: "Single Trip",
    internalNotes: "",
    carriers: defaultTravelCarriers,
    departureDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    returnDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    destination: isMalaysia
      ? "Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)"
      : "Schengen & Europe (EUR 30,000 / €30k Consular Compliant)",
    tripPurpose: "Holiday / Tourism",
    coverNoteNo: "",
    airlineFlightNo: "",
    departureCity: isMalaysia ? "Kuala Lumpur (KUL)" : isSingapore ? "Singapore Changi (SIN)" : isIndia ? "New Delhi (DEL) / Mumbai (BOM)" : "International Airport",
    travellers: [blankTraveller("Self")],
    planType: "Comprehensive Global Shield",
    paymentFrequency: "Annual",
    medicalCover: "250000",
    deductible: "50",
    emergencyEvacuation: "1000000",
    tripCancellation: "5000",
    baggageLoss: "1500",
    baggageDelay: true,
    passportLoss: true,
    flightDelay: true,
    personalLiability: "250000",
    adventureSportsCover: false,
    covid19Extension: true,
    rentalCarExcess: false,
    cruiseCover: false,
    homeBurglaryCover: false,
  }));

  const [lifeStep, setLifeStep] = useState(0);
  const [lifeDraftSaved, setLifeDraftSaved] = useState(false);
  const [lifeTerm, setLifeTerm] = useState(() => ({
    quoteRef: quoteReferenceSeed,
    quoteRefAutoSeeded: Boolean(quoteReferenceSeed),
    newOrRenewal: "New",
    internalNotes: "",
    carriers: defaultLifeCarriers,
    effectiveDate: new Date().toISOString().slice(0, 10),
    policyTerm: "30 Years",
    premiumPayingTerm: "Regular Pay (Throughout Policy Term)",
    paymentFrequency: "Annual",
    coverNoteNo: "",
    priorInsurer: "",
    fullName: "",
    dob: "",
    gender: "Male",
    idNo: "",
    smoker: false,
    alcohol: "Non-drinker",
    occupation: "Salaried Professional",
    annualIncome: isIndia ? "1200000" : "85000",
    education: "Graduate / Post-Graduate",
    existingLifeCover: "0",
    sumAssured: isIndia ? "10000000" : "1000000",
    planType: "Pure Term Life (Protection Only)",
    criticalIllnessRider: true,
    accidentalDeathBenefit: true,
    waiverOfPremium: true,
    terminalIllnessCover: true,
    nomineeName: "",
    nomineeId: "",
    nomineeRel: "Spouse",
    nomineeDob: "",
    nomineeShare: "100",
    appointeeName: "",
    nominees: [blankNominee("100")],
  }));

  // Updaters
  const updateMedical = (patch) => {
    isDirtyRef.current = true;
    setMedical((p) => {
      const next = { ...p, ...patch };
      if (patch.effectiveDate) {
        const autoExp = addOneYear(patch.effectiveDate);
        if (autoExp) next.expiryDate = autoExp;
      }
      return next;
    });
  };
  const updatePa = (patch) => {
    isDirtyRef.current = true;
    setPersonalAccident((p) => {
      const next = { ...p, ...patch };
      if (patch.effectiveDate) {
        const autoExp = addOneYear(patch.effectiveDate);
        if (autoExp) next.expiryDate = autoExp;
      }
      return next;
    });
  };
  const updateTravel = (patch) => { isDirtyRef.current = true; setTravel((p) => ({ ...p, ...patch })); };
  const updateLifeTerm = (patch) => { isDirtyRef.current = true; setLifeTerm((p) => ({ ...p, ...patch })); };

  const addMember = () => { isDirtyRef.current = true; setMedical((p) => ({ ...p, members: [...(p.members || []), blankMember()] })); };
  const removeMember = (id) => { isDirtyRef.current = true; setMedical((p) => ({ ...p, members: (p.members || []).filter((m) => m.id !== id) })); };
  const updateMember = (id, patch) => { isDirtyRef.current = true; setMedical((p) => ({ ...p, members: (p.members || []).map((m) => (m.id === id ? { ...m, ...patch } : m)) })); };

  const addPaMember = () => { isDirtyRef.current = true; setPersonalAccident((p) => ({ ...p, members: [...(p.members || []), blankPaMember()] })); };
  const removePaMember = (id) => { isDirtyRef.current = true; setPersonalAccident((p) => ({ ...p, members: (p.members || []).filter((m) => m.id !== id) })); };
  const updatePaMember = (id, patch) => { isDirtyRef.current = true; setPersonalAccident((p) => ({ ...p, members: (p.members || []).map((m) => (m.id === id ? { ...m, ...patch } : m)) })); };

  const syncNomineesToTopLevel = (nomineesList) => {
    const primary = (nomineesList && nomineesList[0]) || {};
    return {
      nominees: nomineesList,
      nomineeName: primary.name || "",
      nomineeId: primary.idNo || "",
      nomineeRel: primary.relationship || "Spouse",
      nomineeShare: primary.share || "100",
      appointeeName: primary.appointeeName || "",
    };
  };

  const addNominee = () => {
    isDirtyRef.current = true;
    setPersonalAccident((p) => {
      const currentList = Array.isArray(p.nominees) && p.nominees.length > 0
        ? p.nominees
        : [blankNominee("100")];
      const nextList = [...currentList, blankNominee("0")];
      return { ...p, ...syncNomineesToTopLevel(nextList) };
    });
  };

  const removeNominee = (id) => {
    isDirtyRef.current = true;
    setPersonalAccident((p) => {
      const currentList = Array.isArray(p.nominees) ? p.nominees : [];
      if (currentList.length <= 1) return p;
      const nextList = currentList.filter((n) => n.id !== id);
      return { ...p, ...syncNomineesToTopLevel(nextList) };
    });
  };

  const updateNominee = (id, patch) => {
    isDirtyRef.current = true;
    setPersonalAccident((p) => {
      const currentList = Array.isArray(p.nominees) && p.nominees.length > 0
        ? p.nominees
        : [blankNominee("100")];
      const nextList = currentList.map((n) => (n.id === id ? { ...n, ...patch } : n));
      return { ...p, ...syncNomineesToTopLevel(nextList) };
    });
  };

  const splitNomineeSharesEqually = () => {
    isDirtyRef.current = true;
    setPersonalAccident((p) => {
      const currentList = Array.isArray(p.nominees) && p.nominees.length > 0
        ? p.nominees
        : [blankNominee("100")];
      const count = currentList.length;
      if (count === 0) return p;
      const baseShare = Math.floor(100 / count);
      const remainder = 100 - baseShare * count;
      const nextList = currentList.map((n, idx) => ({
        ...n,
        share: String(baseShare + (idx === 0 ? remainder : 0)),
      }));
      return { ...p, ...syncNomineesToTopLevel(nextList) };
    });
  };

  const syncLifeNomineesToTopLevel = (nomineesList) => {
    const primary = (nomineesList && nomineesList[0]) || {};
    return {
      nominees: nomineesList,
      nomineeName: primary.name || "",
      nomineeId: primary.idNo || "",
      nomineeRel: primary.relationship || "Spouse",
      nomineeDob: primary.dob || "",
      nomineeShare: primary.share || "100",
      appointeeName: primary.appointeeName || "",
    };
  };

  const addLifeNominee = () => {
    isDirtyRef.current = true;
    setLifeTerm((p) => {
      const currentList = Array.isArray(p.nominees) && p.nominees.length > 0
        ? p.nominees
        : [blankNominee("100")];
      const nextList = [...currentList, blankNominee("0")];
      return { ...p, ...syncLifeNomineesToTopLevel(nextList) };
    });
  };

  const removeLifeNominee = (id) => {
    isDirtyRef.current = true;
    setLifeTerm((p) => {
      const currentList = Array.isArray(p.nominees) ? p.nominees : [];
      if (currentList.length <= 1) return p;
      const nextList = currentList.filter((n) => n.id !== id);
      return { ...p, ...syncLifeNomineesToTopLevel(nextList) };
    });
  };

  const updateLifeNominee = (id, patch) => {
    isDirtyRef.current = true;
    setLifeTerm((p) => {
      const currentList = Array.isArray(p.nominees) && p.nominees.length > 0
        ? p.nominees
        : [blankNominee("100")];
      const nextList = currentList.map((n) => (n.id === id ? { ...n, ...patch } : n));
      return { ...p, ...syncLifeNomineesToTopLevel(nextList) };
    });
  };

  const splitLifeNomineeSharesEqually = () => {
    isDirtyRef.current = true;
    setLifeTerm((p) => {
      const currentList = Array.isArray(p.nominees) && p.nominees.length > 0
        ? p.nominees
        : [blankNominee("100")];
      const count = currentList.length;
      if (count === 0) return p;
      const baseShare = Math.floor(100 / count);
      const remainder = 100 - baseShare * count;
      const nextList = currentList.map((n, idx) => ({
        ...n,
        share: String(baseShare + (idx === 0 ? remainder : 0)),
      }));
      return { ...p, ...syncLifeNomineesToTopLevel(nextList) };
    });
  };

  const addTraveller = () => {
    isDirtyRef.current = true;
    setTravel((p) => {
      const currentList = p.travellers || [];
      const defaultRel = currentList.length === 1 ? "Spouse" : currentList.length === 2 ? "Son" : "Friend / Companion";
      return { ...p, travellers: [...currentList, blankTraveller(defaultRel)] };
    });
  };
  const removeTraveller = (id) => { isDirtyRef.current = true; setTravel((p) => ({ ...p, travellers: (p.travellers || []).filter((m) => m.id !== id) })); };
  const updateTraveller = (id, patch) => { isDirtyRef.current = true; setTravel((p) => ({ ...p, travellers: (p.travellers || []).map((m) => (m.id === id ? { ...m, ...patch } : m)) })); };

  // Auto-seed quote reference number when hook resolves (ONLY for fresh new quotes)
  useEffect(() => {
    if (!quoteReferenceSeed) return;
    if (
      policyDraft?.restoredDraftId ||
      policyDraft?.editingPolicy?.id ||
      policyDraft?.quoteRef ||
      policyDraft?.quoteData?.quoteRef ||
      policyDraft?.quoteData?.refNum ||
      policyDraft?.quoteData?.setup?.refNum
    ) {
      return;
    }

    if (isMedical) {
      setMedical((prev) => {
        if (!resolveQuoteReference(prev.quoteRef) || prev.quoteRefAutoSeeded) {
          return { ...prev, quoteRef: quoteReferenceSeed, quoteRefAutoSeeded: true };
        }
        return prev;
      });
    }
    if (isPersonalAccident) {
      setPersonalAccident((prev) => {
        if (!resolveQuoteReference(prev.quoteRef) || prev.quoteRefAutoSeeded) {
          return { ...prev, quoteRef: quoteReferenceSeed, quoteRefAutoSeeded: true };
        }
        return prev;
      });
    }
    if (isTravel) {
      setTravel((prev) => {
        if (!resolveQuoteReference(prev.quoteRef) || prev.quoteRefAutoSeeded) {
          return { ...prev, quoteRef: quoteReferenceSeed, quoteRefAutoSeeded: true };
        }
        return prev;
      });
    }
    if (isLifeTerm) {
      setLifeTerm((prev) => {
        if (!resolveQuoteReference(prev.quoteRef) || prev.quoteRefAutoSeeded) {
          return { ...prev, quoteRef: quoteReferenceSeed, quoteRefAutoSeeded: true };
        }
        return prev;
      });
    }
    setFormValues((prev) => {
      if (!resolveQuoteReference(prev.quoteRef, prev.refNum)) {
        return { ...prev, quoteRef: quoteReferenceSeed, refNum: quoteReferenceSeed };
      }
      return prev;
    });
  }, [isLifeTerm, isMedical, isPersonalAccident, isTravel, policyDraft?.editingPolicy?.id, policyDraft?.quoteData, policyDraft?.quoteRef, policyDraft?.restoredDraftId, quoteReferenceSeed]);

  // Client prefill on mount and whenever client details are updated
  const clientPrefillSigRef = useRef("");
  useEffect(() => {
    if (!client) return;
    const clientVer = client.updatedAt || client.updated_at || "";
    const sig = `${client.id || ""}:${clientVer}:${normalizedPolicyType}`;
    if (clientPrefillSigRef.current === sig) return;
    clientPrefillSigRef.current = sig;

    const latestDisplayName = getDisplayName(client);
    setPrefillBannerClient(latestDisplayName);

    if (isLifeTerm) {
      const primaryId = client.idNumber || client.nric || client.primaryId || client.nationalId || client.passportNumber || "";
      const decoded = decodeNationalId(primaryId, regionCode);
      const rawDob = client.dateOfBirth || client.dob || (decoded?.isValid && decoded?.dob ? decoded.dob : "") || "";
      const resolvedDob = normalizeDateToInput(rawDob) || (decoded?.isValid && decoded?.dob ? decoded.dob : "");
      const resolvedGender = client.gender || (decoded?.isValid && decoded?.gender ? decoded.gender : "Male") || "Male";
      const resolvedOccupation = client.occupation || client.designation || "";
      const resolvedIncome = client.annualIncome || client.income || "";

      setLifeTerm((p) => ({
        ...p,
        fullName: latestDisplayName || p.fullName,
        idNo: primaryId || p.idNo,
        dob: resolvedDob || p.dob,
        gender: resolvedGender || p.gender,
        occupation: resolvedOccupation || p.occupation,
        annualIncome: resolvedIncome ? String(resolvedIncome) : p.annualIncome,
      }));
    }
    if (isMedical && (medical.members || []).length > 0) {
      const m0 = medical.members[0];
      const primaryId = client.idNumber || client.nric || m0.idNo || "";
      const decoded = decodeNationalId(primaryId, regionCode);
      const rawDob = client.dateOfBirth || client.dob || m0.dob || (decoded?.isValid && decoded?.dob ? decoded.dob : "") || "";
      const resolvedDob = normalizeDateToInput(rawDob) || (decoded?.isValid && decoded?.dob ? decoded.dob : "");
      const resolvedGender = client.gender || m0.gender || (decoded?.isValid && decoded?.gender ? decoded.gender : "Male") || "Male";
      const resolvedIncome = client.income ?? client.annualIncome ?? "";
      if (resolvedIncome !== "") {
        setMedical((p) => ({ ...p, proposerIncome: String(resolvedIncome) || p.proposerIncome }));
      }
      updateMember(m0.id, {
        fullName: latestDisplayName || m0.fullName,
        idNo: primaryId || m0.idNo,
        dob: resolvedDob || m0.dob,
        gender: resolvedGender || m0.gender,
      });
    }
    if (isPersonalAccident && (personalAccident.members || []).length > 0) {
      const m0 = personalAccident.members[0];
      const primaryId = client.idNumber || client.nric || m0.idNo || "";
      const decoded = decodeNationalId(primaryId, regionCode);
      const rawDob = client.dateOfBirth || client.dob || m0.dob || (decoded?.isValid && decoded?.dob ? decoded.dob : "") || "";
      const resolvedDob = normalizeDateToInput(rawDob) || (decoded?.isValid && decoded?.dob ? decoded.dob : "");
      const resolvedGender = client.gender || m0.gender || (decoded?.isValid && decoded?.gender ? decoded.gender : "Male") || "Male";
      const resolvedDesignation = client.designation || client.occupation || m0.designation || "";
      const resolvedIncome = client.annualIncome || client.income || m0.annualIncome || "";

      updatePaMember(m0.id, {
        fullName: latestDisplayName || m0.fullName,
        idNo: primaryId || m0.idNo,
        dob: resolvedDob || m0.dob,
        gender: resolvedGender || m0.gender,
        designation: resolvedDesignation || m0.designation,
        annualIncome: resolvedIncome || m0.annualIncome,
      });
    }
    if (isTravel && (travel.travellers || []).length > 0) {
      const t0 = travel.travellers[0];
      const primaryId = client.idNumber || client.nric || client.aadharNumber || t0.nationalId || "";
      const decoded = decodeNationalId(primaryId, regionCode);
      const rawDob = client.dateOfBirth || client.dob || t0.dob || (decoded?.isValid && decoded?.dob ? decoded.dob : "") || "";
      const resolvedDob = normalizeDateToInput(rawDob) || (decoded?.isValid && decoded?.dob ? decoded.dob : "");
      const resolvedGender = client.gender || t0.gender || (decoded?.isValid && decoded?.gender ? decoded.gender : "Male") || "Male";
      const passportVal = client.passportNumber || client.passportNo || (String(client.idType || "").toLowerCase().includes("passport") ? client.idNumber : "") || t0.passportNo;
      updateTraveller(t0.id, {
        fullName: latestDisplayName || t0.fullName,
        dob: resolvedDob || t0.dob,
        gender: resolvedGender || t0.gender,
        nationalId: primaryId || t0.nationalId,
        passportNo: passportVal,
        nationality: client.nationality || client.country || t0.nationality,
      });
    }
  }, [client, isLifeTerm, isMedical, isPersonalAccident, isTravel, normalizedPolicyType, regionCode]);

  // Load existing policy data or quote draft when editing
  useEffect(() => {
    const editPol = policyDraft?.editingPolicy;
    const qData = policyDraft?.quoteData;
    const draftId = policyDraft?.restoredDraftId;
    if (!editPol && !qData && !draftId) return;

    if (draftId) {
      draftIdRef.current = draftId;
    }

    const sourceData = {
      ...(editPol || {}),
      ...(qData || {}),
    };

    const resolvedRef =
      sourceData.quoteRef ||
      sourceData.refNum ||
      sourceData.setup?.refNum ||
      sourceData.setup?.quoteRef ||
      sourceData.quoteNumber ||
      policyDraft?.quoteRef ||
      null;

    if (isMedical) {
      const medData = { ...(sourceData.medical || {}), ...sourceData };
      setMedical((prev) => ({
        ...prev,
        ...medData,
        quoteRef: resolvedRef || prev.quoteRef,
        quoteRefAutoSeeded: false,
        effectiveDate: medData.effectiveDate || medData.startDate || prev.effectiveDate,
        expiryDate: medData.expiryDate || prev.expiryDate,
        planType: medData.planType || medData.planName || prev.planType,
        paymentFrequency: medData.paymentFrequency || prev.paymentFrequency || "Annual",
        annualLimit: medData.annualLimit || medData.sumInsured || medData.premiumAmount || prev.annualLimit,
        roomAndBoard: medData.roomAndBoard || prev.roomAndBoard,
        cashlessGl: medData.cashlessGl !== undefined ? medData.cashlessGl : prev.cashlessGl,
        outpatientCover: medData.outpatientCover !== undefined ? medData.outpatientCover : prev.outpatientCover,
        dentalCover: medData.dentalCover !== undefined ? medData.dentalCover : prev.dentalCover,
        opticalCover: medData.opticalCover !== undefined ? medData.opticalCover : prev.opticalCover,
        maternityCover: medData.maternityCover !== undefined ? medData.maternityCover : prev.maternityCover,
        criticalIllnessRider: medData.criticalIllnessRider !== undefined ? medData.criticalIllnessRider : prev.criticalIllnessRider,
        proposerIncome: prev.proposerIncome || medData.proposerIncome || "",
        members: Array.isArray(medData.members) && medData.members.length > 0
          ? (prev.members?.length > 0 ? [{ ...medData.members[0], ...prev.members[0] }, ...medData.members.slice(1)] : medData.members)
          : prev.members,
        carriers: Array.isArray(medData.carriers) && medData.carriers.length > 0 ? medData.carriers : (medData.insurer ? [medData.insurer] : (medData.insurerName ? [medData.insurerName] : prev.carriers)),
      }));
    } else if (isPersonalAccident) {
      const paData = { ...(sourceData.personalAccident || {}), ...sourceData };
      setPersonalAccident((prev) => ({
        ...prev,
        ...paData,
        quoteRef: resolvedRef || prev.quoteRef,
        quoteRefAutoSeeded: false,
        effectiveDate: paData.effectiveDate || paData.startDate || prev.effectiveDate,
        expiryDate: paData.expiryDate || prev.expiryDate,
        deathBenefit: paData.deathBenefit || paData.sumInsured || prev.deathBenefit,
        permanentDisability: paData.permanentDisability || prev.permanentDisability,
        dailyHospitalIncome: paData.dailyHospitalIncome || prev.dailyHospitalIncome,
        medicalExpenses: paData.medicalExpenses || prev.medicalExpenses,
        territorialLimit: paData.territorialLimit || prev.territorialLimit,
        planType: paData.planType || prev.planType,
        paymentFrequency: paData.paymentFrequency || prev.paymentFrequency,
        priorInsurer: paData.priorInsurer || prev.priorInsurer,
        priorPolicyExpiry: paData.priorPolicyExpiry || prev.priorPolicyExpiry,
        anyPriorClaims: paData.anyPriorClaims !== undefined ? paData.anyPriorClaims : prev.anyPriorClaims,
        priorClaimsCount: paData.priorClaimsCount || prev.priorClaimsCount,
        priorClaimsAmount: paData.priorClaimsAmount || prev.priorClaimsAmount,
        priorClaimsNature: paData.priorClaimsNature || prev.priorClaimsNature,
        priorPolicyNumber: paData.priorPolicyNumber || prev.priorPolicyNumber,
        physicalDefect: paData.physicalDefect || prev.physicalDefect,
        nomineeName: paData.nomineeName || prev.nomineeName,
        nomineeId: paData.nomineeId || prev.nomineeId,
        nomineeRel: paData.nomineeRel || prev.nomineeRel,
        nomineeShare: paData.nomineeShare || prev.nomineeShare,
        appointeeName: paData.appointeeName || prev.appointeeName,
        nominees: Array.isArray(paData.nominees) && paData.nominees.length > 0
          ? paData.nominees
          : (paData.nomineeName
              ? [{
                  id: "nom_1",
                  name: paData.nomineeName,
                  idNo: paData.nomineeId || "",
                  relationship: paData.nomineeRel || "Spouse",
                  share: paData.nomineeShare || "100",
                  appointeeName: paData.appointeeName || "",
                }]
              : prev.nominees),
        members: Array.isArray(paData.members) && paData.members.length > 0
          ? (prev.members?.length > 0 ? [{ ...paData.members[0], ...prev.members[0] }, ...paData.members.slice(1)] : paData.members)
          : prev.members,
        carriers: Array.isArray(paData.carriers) && paData.carriers.length > 0 ? paData.carriers : (paData.insurer ? [paData.insurer] : (paData.insurerName ? [paData.insurerName] : prev.carriers)),
      }));
    } else if (isTravel) {
      const trData = { ...(sourceData.travel || {}), ...sourceData };
      setTravel((prev) => ({
        ...prev,
        ...trData,
        quoteRef: resolvedRef || prev.quoteRef,
        quoteRefAutoSeeded: false,
        departureDate: trData.departureDate || trData.startDate || prev.departureDate,
        returnDate: trData.returnDate || trData.expiryDate || prev.returnDate,
        destination: trData.destination || prev.destination,
        paymentFrequency: trData.paymentFrequency || prev.paymentFrequency || "Annual",
        tripType: trData.tripType || prev.tripType,
        tripPurpose: trData.tripPurpose || prev.tripPurpose,
        medicalCover: trData.medicalCover || prev.medicalCover,
        emergencyEvacuation: trData.emergencyEvacuation || prev.emergencyEvacuation,
        tripCancellation: trData.tripCancellation || prev.tripCancellation,
        baggageLoss: trData.baggageLoss || prev.baggageLoss,
        baggageDelay: trData.baggageDelay !== undefined ? trData.baggageDelay : prev.baggageDelay,
        flightDelay: trData.flightDelay !== undefined ? trData.flightDelay : prev.flightDelay,
        adventureSportsCover: trData.adventureSportsCover !== undefined ? trData.adventureSportsCover : prev.adventureSportsCover,
        rentalCarExcess: trData.rentalCarExcess !== undefined ? trData.rentalCarExcess : prev.rentalCarExcess,
        covid19Extension: trData.covid19Extension !== undefined ? trData.covid19Extension : prev.covid19Extension,
        travellers: Array.isArray(trData.travellers) && trData.travellers.length > 0
          ? (prev.travellers?.length > 0 ? [{ ...trData.travellers[0], ...prev.travellers[0] }, ...trData.travellers.slice(1)] : trData.travellers)
          : prev.travellers,
        carriers: Array.isArray(trData.carriers) && trData.carriers.length > 0 ? trData.carriers : (trData.insurer ? [trData.insurer] : (trData.insurerName ? [trData.insurerName] : prev.carriers)),
      }));
    } else if (isLifeTerm) {
      const lfData = { ...(sourceData.lifeTerm || {}), ...sourceData };
      setLifeTerm((prev) => ({
        ...prev,
        ...lfData,
        quoteRef: resolvedRef || prev.quoteRef,
        quoteRefAutoSeeded: false,
        effectiveDate: lfData.effectiveDate || lfData.startDate || prev.effectiveDate,
        sumAssured: lfData.sumAssured || lfData.sumInsured || prev.sumAssured,
        policyTerm: lfData.policyTerm || prev.policyTerm,
        fullName: prev.fullName || lfData.fullName || lfData.clientName,
        dob: prev.dob || lfData.dob,
        gender: prev.gender || lfData.gender,
        idNo: prev.idNo || lfData.idNo,
        occupation: prev.occupation || lfData.occupation,
        annualIncome: prev.annualIncome || lfData.annualIncome,
        smoker: lfData.smoker !== undefined ? lfData.smoker : prev.smoker,
        planType: lfData.planType || prev.planType,
        criticalIllnessRider: lfData.criticalIllnessRider !== undefined ? lfData.criticalIllnessRider : prev.criticalIllnessRider,
        accidentalDeathBenefit: lfData.accidentalDeathBenefit !== undefined ? lfData.accidentalDeathBenefit : prev.accidentalDeathBenefit,
        waiverOfPremium: lfData.waiverOfPremium !== undefined ? lfData.waiverOfPremium : prev.waiverOfPremium,
        terminalIllnessCover: lfData.terminalIllnessCover !== undefined ? lfData.terminalIllnessCover : prev.terminalIllnessCover,
        nomineeName: lfData.nomineeName || prev.nomineeName,
        nomineeId: lfData.nomineeId || prev.nomineeId,
        nomineeRel: lfData.nomineeRel || prev.nomineeRel,
        nomineeDob: lfData.nomineeDob || prev.nomineeDob,
        nomineeShare: lfData.nomineeShare || prev.nomineeShare,
        appointeeName: lfData.appointeeName || prev.appointeeName,
        nominees: Array.isArray(lfData.nominees) && lfData.nominees.length > 0
          ? lfData.nominees
          : (lfData.nomineeName
              ? [{
                  id: "nom_life_1",
                  name: lfData.nomineeName,
                  idNo: lfData.nomineeId || "",
                  relationship: lfData.nomineeRel || "Spouse",
                  dob: lfData.nomineeDob || "",
                  share: lfData.nomineeShare || "100",
                  appointeeName: lfData.appointeeName || "",
                }]
              : prev.nominees),
        carriers: Array.isArray(lfData.carriers) && lfData.carriers.length > 0 ? lfData.carriers : (lfData.insurer ? [lfData.insurer] : (lfData.insurerName ? [lfData.insurerName] : prev.carriers)),
      }));
    } else {
      setFormValues((prev) => ({
        ...prev,
        ...sourceData,
        quoteRef: resolvedRef || prev.quoteRef,
        refNum: resolvedRef || prev.refNum,
        effectiveDate: sourceData.effectiveDate || sourceData.startDate || prev.effectiveDate,
        expiryDate: sourceData.expiryDate || prev.expiryDate,
        sumInsured: sourceData.sumInsured || prev.sumInsured,
        carriers: Array.isArray(sourceData.carriers) && sourceData.carriers.length > 0 ? sourceData.carriers : (sourceData.insurer ? [sourceData.insurer] : (sourceData.insurerName ? [sourceData.insurerName] : prev.carriers)),
      }));
    }
  }, [policyDraft?.editingPolicy?.id, policyDraft?.quoteData, policyDraft?.restoredDraftId, policyDraft?.quoteRef]);

  // Validations
  const getTodayStr = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  };

  const validateMedical = () => {
    const issues = [];
    const todayStr = getTodayStr();
    if (!medical.effectiveDate) {
      issues.push({ field: "effectiveDate", message: "Effective Date is required", step: 1 });
    } else if (medical.effectiveDate < todayStr) {
      issues.push({ field: "effectiveDate", message: "Effective Date cannot be in the past. Quotes must begin today or on a future date.", step: 1 });
    }
    if (!medical.expiryDate) {
      issues.push({ field: "expiryDate", message: "Expiry Date is required", step: 1 });
    } else if (medical.effectiveDate && medical.expiryDate <= medical.effectiveDate) {
      issues.push({ field: "expiryDate", message: "Expiry Date must be after Effective Date", step: 1 });
    }
    if (!medical.planType) issues.push({ field: "planType", message: "Plan Type is required", step: 1 });
    if (!medical.annualLimit) issues.push({ field: "annualLimit", message: "Sum Insured / Annual Limit is required", step: 3 });
    if (!medical.members || medical.members.length === 0) issues.push({ field: "members", message: "At least one member is required", step: 2 });
    (medical.members || []).forEach((m, idx) => {
      if (!m.fullName) issues.push({ field: `member_${idx}_name`, message: `Member ${idx + 1}: Full Name is required`, step: 2 });
      if (!m.dob) issues.push({ field: `member_${idx}_dob`, message: `Member ${idx + 1}: Date of Birth is required`, step: 2 });
    });
    return issues;
  };

  const validatePersonalAccident = () => {
    const issues = [];
    const todayStr = getTodayStr();
    if (!personalAccident.effectiveDate) {
      issues.push({ field: "effectiveDate", message: "Effective Date is required", step: 1 });
    } else if (personalAccident.effectiveDate < todayStr) {
      issues.push({ field: "effectiveDate", message: "Effective Date cannot be in the past. Quotes must begin today or on a future date.", step: 1 });
    }
    if (!personalAccident.expiryDate) {
      issues.push({ field: "expiryDate", message: "Expiry Date is required", step: 1 });
    } else if (personalAccident.effectiveDate && personalAccident.expiryDate <= personalAccident.effectiveDate) {
      issues.push({ field: "expiryDate", message: "Expiry Date must be after Effective Date", step: 1 });
    }
    if (!personalAccident.deathBenefit) issues.push({ field: "deathBenefit", message: "Accidental Death Sum Insured is required", step: 3 });
    if (!personalAccident.members || personalAccident.members.length === 0) issues.push({ field: "members", message: "At least one member is required", step: 2 });
    (personalAccident.members || []).forEach((m, idx) => {
      if (!m.fullName) issues.push({ field: `pa_member_${idx}_name`, message: `Member ${idx + 1}: Full Name is required`, step: 2 });
      if (!m.dob) issues.push({ field: `pa_member_${idx}_dob`, message: `Member ${idx + 1}: Date of Birth is required`, step: 2 });
    });

    const activeNominees = Array.isArray(personalAccident.nominees) ? personalAccident.nominees : [];
    if (activeNominees.length > 0) {
      const anyFilled = activeNominees.some((n) => n.name || n.idNo);
      if (anyFilled) {
        let totalShare = 0;
        activeNominees.forEach((n, idx) => {
          if (!n.name && (n.idNo || activeNominees.length > 1)) {
            issues.push({ field: `nominee_${idx}_name`, message: `Nominee ${idx + 1}: Legal Name is required`, step: 2 });
          }
          totalShare += parseFloat(n.share) || 0;
        });
        if (Math.round(totalShare) !== 100) {
          issues.push({ field: "nominee_total_share", message: `Total Nominee Share allocation must equal 100% (currently ${totalShare}%)`, step: 2 });
        }
      }
    }

    return issues;
  };

  const validateTravel = () => {
    const issues = [];
    const todayStr = getTodayStr();
    if (!travel.tripType) issues.push({ field: "tripType", message: "Trip Type is required", step: 0 });
    if (!travel.departureDate) {
      issues.push({ field: "departureDate", message: "Departure Date is required", step: 1 });
    } else if (travel.departureDate < todayStr) {
      issues.push({ field: "departureDate", message: "Departure Date cannot be in the past", step: 1 });
    }
    if (!travel.returnDate) issues.push({ field: "returnDate", message: "Return Date is required", step: 1 });
    if (travel.departureDate && travel.returnDate && travel.returnDate < travel.departureDate) {
      issues.push({ field: "returnDate", message: "Return Date cannot be before Departure Date", step: 1 });
    }
    if (!travel.destination) issues.push({ field: "destination", message: "Geographical Destination Zone is required", step: 1 });
    if (!travel.medicalCover) issues.push({ field: "medicalCover", message: "Emergency Medical Cover Limit is required", step: 3 });
    if (!travel.travellers || travel.travellers.length === 0) issues.push({ field: "travellers", message: "At least one traveller is required", step: 2 });
    (travel.travellers || []).forEach((m, idx) => {
      if (!m.fullName) issues.push({ field: `traveller_${idx}_name`, message: `Traveller ${idx + 1}: Full Name as on passport is required`, step: 2 });
      if (!m.dob) issues.push({ field: `traveller_${idx}_dob`, message: `Traveller ${idx + 1}: Date of Birth is required for consular clearance`, step: 2 });
      if (m.preExistingEmergency && !String(m.preExistingDetails || "").trim()) {
        issues.push({ field: `traveller_${idx}_ped`, message: `Traveller ${idx + 1}: Please disclose pre-existing medical condition details for underwriter endorsement`, step: 2 });
      }
    });
    return issues;
  };

  const validateLifeTerm = () => {
    const issues = [];
    const todayStr = getTodayStr();
    if (!lifeTerm.effectiveDate) {
      issues.push({ field: "effectiveDate", message: "Effective Date is required", step: 1 });
    } else if (lifeTerm.effectiveDate < todayStr) {
      issues.push({ field: "effectiveDate", message: "Effective Date cannot be in the past", step: 1 });
    }
    if (!lifeTerm.policyTerm) issues.push({ field: "policyTerm", message: "Policy Term is required", step: 1 });
    if (!lifeTerm.fullName) issues.push({ field: "fullName", message: "Life Assured Name is required", step: 2 });
    if (!lifeTerm.dob) issues.push({ field: "dob", message: "Date of Birth is required", step: 2 });
    if (!lifeTerm.idNo) issues.push({ field: "idNo", message: `${getIdFieldLabel(regionCode)} is required`, step: 2 });
    if (!lifeTerm.sumAssured) issues.push({ field: "sumAssured", message: "Sum Assured is required", step: 3 });

    const activeNominees = Array.isArray(lifeTerm.nominees) ? lifeTerm.nominees : [];
    if (activeNominees.length > 0) {
      const anyFilled = activeNominees.some((n) => n.name || n.idNo);
      if (anyFilled) {
        let totalShare = 0;
        activeNominees.forEach((n, idx) => {
          if (!n.name && (n.idNo || activeNominees.length > 1)) {
            issues.push({ field: `life_nominee_${idx}_name`, message: `Nominee ${idx + 1}: Legal Name is required`, step: 3 });
          }
          totalShare += parseFloat(n.share) || 0;
        });
        if (Math.round(totalShare) !== 100) {
          issues.push({ field: "life_nominee_total_share", message: `Total Nominee Share allocation must equal 100% (currently ${totalShare}%)`, step: 3 });
        }
      }
    }

    return issues;
  };

  // Step Controllers
  const medNext = () => { if (medStep < MED_STEPS.length - 1) setMedStep((s) => s + 1); };
  const medBack = () => { if (medStep > 0) setMedStep((s) => s - 1); else handleBack(); };
  const medSaveDraft = () => { persistDraft(medical, "draft"); setMedDraftSaved(true); setTimeout(() => setMedDraftSaved(false), 1800); };
  const medSubmit = () => {
    const issues = validateMedical();
    if (issues.length > 0) { setMedStep(issues[0].step); return; }
    finalizeSubmission(medical, medStep);
  };

  const paNext = () => { if (paStep < PA_STEPS.length - 1) setPaStep((s) => s + 1); };
  const paBack = () => { if (paStep > 0) setPaStep((s) => s - 1); else handleBack(); };
  const paSaveDraft = () => { persistDraft(personalAccident, "draft"); setPaDraftSaved(true); setTimeout(() => setPaDraftSaved(false), 1800); };
  const paSubmit = () => {
    const issues = validatePersonalAccident();
    if (issues.length > 0) { setPaStep(issues[0].step); return; }
    finalizeSubmission(personalAccident, paStep);
  };

  const travelNext = () => { if (travelStep < TRAVEL_STEPS.length - 1) setTravelStep((s) => s + 1); };
  const travelBack = () => { if (travelStep > 0) setTravelStep((s) => s - 1); else handleBack(); };
  const travelSaveDraft = () => { persistDraft(travel, "draft"); setTravelDraftSaved(true); setTimeout(() => setTravelDraftSaved(false), 1800); };
  const travelSubmit = () => {
    const issues = validateTravel();
    if (issues.length > 0) { setTravelStep(issues[0].step); return; }
    finalizeSubmission(travel, travelStep);
  };

  const lifeNext = () => { if (lifeStep < LIFE_STEPS.length - 1) setLifeStep((s) => s + 1); };
  const lifeBack = () => { if (lifeStep > 0) setLifeStep((s) => s - 1); else handleBack(); };
  const lifeSaveDraft = () => { persistDraft(lifeTerm, "draft"); setLifeDraftSaved(true); setTimeout(() => setLifeDraftSaved(false), 1800); };
  const lifeSubmit = () => {
    const issues = validateLifeTerm();
    if (issues.length > 0) { setLifeStep(issues[0].step); return; }
    finalizeSubmission(lifeTerm, lifeStep);
  };

  const jumpToField = (setStep, stepIdx, fieldName) => {
    if (typeof stepIdx === "number" && stepIdx >= 0) {
      setStep(stepIdx);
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

  // Draft Persistence & Submission
  const getClientName = () => client?.fullName || client?.businessName || client?.displayName || client?.name || "";

  const persistDraft = (source, status = "draft") => {
    isDirtyRef.current = true;
    const clientSnapshot = getClientSnapshot(client);
    const normalizedSource = normalizeQuoteSource(source);
    const sourceWithClient = {
      ...normalizedSource,
      ...clientSnapshot,
    };
    const seedFlag = isMedical ? medical.quoteRefAutoSeeded : isPersonalAccident ? personalAccident.quoteRefAutoSeeded : isTravel ? travel.quoteRefAutoSeeded : isLifeTerm ? lifeTerm.quoteRefAutoSeeded : false;
    sourceWithClient.quoteRefAutoSeeded = Boolean(seedFlag);
    sourceWithClient.setup = {
      ...(sourceWithClient.setup || {}),
      refNum: sourceWithClient.refNum || sourceWithClient.quoteRef || sourceWithClient.setup?.refNum,
      quoteRefAutoSeeded: Boolean(seedFlag),
    };
    const draftId = draftIdRef.current || (draftIdRef.current = `${String(policyType || "quote").replace(/\s+/g, "_")}_${clientId || client?.id || "client"}_${Date.now()}`);
    const draft = {
      ...sourceWithClient,
      id: draftId,
      clientId: clientId || client?.id || "",
      policyType: policyType || "",
      status,
      source: sourceWithClient,
      quoteData: sourceWithClient,
      data: { quoteData: sourceWithClient },
      savedAt: new Date().toISOString(),
    };
    void saveQuoteDraft?.(draft)?.catch?.((error) => console.warn("Quote draft save failed:", error));
    return draft;
  };

  // Live in-flight debounced auto-save to SQLite quote_drafts table
  // Enterprise standard: only auto-save if user has actively modified fields
  useEffect(() => {
    if (!isDirtyRef.current) return;
    const timer = setTimeout(() => {
      const activeState = isMedical
        ? medical
        : isPersonalAccident
        ? personalAccident
        : isTravel
        ? travel
        : isLifeTerm
        ? lifeTerm
        : formValues;
      if (activeState) {
        persistDraft(activeState, "draft");
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [medical, personalAccident, travel, lifeTerm, formValues]);

  const finalizeSubmission = (source, step = currentStep, transactionType = "New Business") => {
    const clientSnapshot = getClientSnapshot(client);
    const normalizedSource = normalizeQuoteSource(source);
    const normalizedTransactionType = normalizeTransactionType(transactionType, "New Business");
    const sourceWithClient = {
      ...normalizedSource,
      ...clientSnapshot,
    };

    persistDraft(source, "submitted");

    const normalizedTypeToStore = (typeof normalizedPolicyType === "string" && normalizedPolicyType) || String(policyType || "");
    const paymentFrequency = sourceWithClient.paymentFrequency || source.paymentFrequency || "Annual";
    const paymentPlan = resolvePaymentPlanFromFrequency(paymentFrequency);

    const quoteWithPolicyType = {
      ...sourceWithClient,
      paymentFrequency,
      paymentPlan,
      policy: {
        ...(sourceWithClient.policy || {}),
        policyType: normalizedTypeToStore,
        transactionType: normalizedTransactionType,
        paymentFrequency,
        paymentPlan,
      },
      setup: {
        ...(sourceWithClient.setup || {}),
        paymentFrequency,
        paymentPlan,
      },
    };

    setPolicyDraft?.({
      ...(policyDraft || {}),
      clientId: clientId || client?.id || "",
      clientName: getClientName(),
      policyType: normalizedTypeToStore,
      sourcePage: "GenericQuote",
      transactionType: normalizedTransactionType,
      paymentFrequency,
      paymentPlan,
      quoteData: quoteWithPolicyType,
      data: { quoteData: quoteWithPolicyType },
      currentStep: step,
      editingPolicy: null,
      needsTxTypePrompt: false,
      restoredDraftId: draftIdRef.current,
    });

    if (onSubmit) onSubmit(sourceWithClient);
    setActivePage?.("QuoteResults");
  };

  // ── Render 1: Medical / Health ─────────────────────────────────────────────
  if (isMedical) {
    const medIssues = validateMedical();
    const sumInsuredPresets = isIndia
      ? ["500000", "1000000", "1500000", "2500000", "5000000", "10000000"]
      : isMalaysia
      ? ["100000", "250000", "500000", "1000000", "1500000", "2000000"]
      : ["50000", "100000", "250000", "500000", "1000000"];

    const roomAndBoardOptions = isMalaysia ? [
      { value: 'No Capping (Single Bedded Private Room)', label: 'No Capping (Single Bedded Private Room - Standard)' },
      { value: 'Room & Board RM 150 / day', label: 'Room & Board RM 150 / day' },
      { value: 'Room & Board RM 200 / day', label: 'Room & Board RM 200 / day' },
      { value: 'Room & Board RM 250 / day', label: 'Room & Board RM 250 / day' },
      { value: 'Room & Board RM 300 / day', label: 'Room & Board RM 300 / day' },
      { value: 'Room & Board RM 500 / day', label: 'Room & Board RM 500 / day (Executive / VIP)' },
      { value: 'Twin Sharing Room (RM 120 / day)', label: 'Twin Sharing Room (RM 120 / day)' },
      { value: 'Suite Room Allowed', label: 'Executive Suite Allowed' },
    ] : isSingapore ? [
      { value: 'Private Hospital (Single Bedded)', label: 'Private Hospital (Single Bedded Room)' },
      { value: 'Restructured Hospital (Ward Class A)', label: 'Restructured Hospital (Ward Class A - 1 Bed)' },
      { value: 'Restructured Hospital (Ward Class B1)', label: 'Restructured Hospital (Ward Class B1 - 4 Beds)' },
      { value: 'Restructured Hospital (Ward Class B2/C)', label: 'Restructured Hospital (Ward Class B2/C Subsidized)' },
    ] : isIndia ? [
      { value: 'No Capping (Single Private AC Room)', label: 'No Capping (Single Private AC Room)' },
      { value: '1% of Sum Insured', label: '1% of Sum Insured (Standard Room Capping)' },
      { value: '2% of Sum Insured', label: '2% of Sum Insured (Deluxe / ICU Room)' },
      { value: 'Shared / Twin Sharing Room', label: 'Shared / Twin Sharing Room' },
      { value: 'Suite Room Allowed', label: 'Suite Room Allowed' },
    ] : [
      { value: 'No Capping (Single Private Room)', label: 'No Capping (Single Private Room)' },
      { value: 'Shared / Semi-Private Room', label: 'Shared / Semi-Private Room' },
      { value: 'Suite Room Allowed', label: 'Suite Room Allowed' },
    ];

    const pedWaitingOptions = isMalaysia ? [
      { value: 'Standard (12 Months / 365 Days)', label: 'Standard (12 Months / 365 Days Pre-Existing)' },
      { value: '120-Day Specified Illness Waiting Period', label: '120-Day Specified Illness Waiting Period' },
      { value: 'Extended (24 Months)', label: 'Extended (24 Months)' },
      { value: 'Extended (36 Months)', label: 'Extended (36 Months)' },
      { value: 'Day-1 Coverage (Corporate Switch / Portability)', label: 'Day-1 Coverage (Corporate Switch / Portability)' },
    ] : isIndia ? [
      { value: 'Standard (36 Months)', label: 'Standard (36 Months)' },
      { value: 'Reduced (24 Months)', label: 'Reduced (24 Months)' },
      { value: 'Reduced (12 Months)', label: 'Reduced (12 Months)' },
      { value: 'Day-1 PED Coverage', label: 'Day-1 PED Coverage' },
    ] : [
      { value: 'Standard (12-24 Months)', label: 'Standard (12-24 Months)' },
      { value: 'Reduced (12 Months)', label: 'Reduced (12 Months)' },
      { value: 'Day-1 Coverage', label: 'Day-1 Coverage' },
    ];

    const copaymentOptions = isMalaysia ? [
      { value: 'Zero Deductible (100% Full Hospital Coverage)', label: 'Zero Deductible (100% Full Hospital Coverage)' },
      { value: 'RM 300 Per Disability', label: 'RM 300 Deductible Per Disability' },
      { value: 'RM 500 Per Disability', label: 'RM 500 Deductible Per Disability' },
      { value: 'RM 1,000 Annual Deductible', label: 'RM 1,000 Annual Deductible' },
      { value: 'RM 3,000 High Deductible', label: 'RM 3,000 Annual Deductible (Top-Up)' },
      { value: 'RM 5,000 Super Top-Up', label: 'RM 5,000 Annual Deductible (Super Top-Up)' },
      { value: '5% Co-Payment (Capped RM 3,000)', label: '5% Co-Payment / Co-Takaful (Capped at RM 3,000)' },
    ] : [
      { value: 'Zero Deductible', label: 'Zero Deductible (Full Coverage)' },
      { value: 'Low Deductible ($250 - $500)', label: 'Low Deductible ($250 - $500)' },
      { value: 'Medium Deductible ($1,000 - $2,500)', label: 'Medium Deductible ($1,000 - $2,500)' },
      { value: 'High Deductible ($5,000+)', label: 'High Deductible ($5,000+)' },
      { value: '10% Co-Insurance', label: '10% Co-Insurance' },
      { value: '20% Co-Insurance', label: '20% Co-Insurance' },
    ];

    const pedMemberOptions = [
      { value: 'None', label: 'None (Clean Medical History)' },
      { value: 'Hypertension', label: 'Hypertension (High Blood Pressure)' },
      { value: 'Hyperlipidemia', label: 'Hyperlipidemia (High Cholesterol)' },
      { value: 'Diabetes', label: 'Diabetes (Type 1 / Type 2)' },
      { value: 'Thyroid', label: 'Thyroid Disorder' },
      { value: 'Asthma', label: 'Asthma / Respiratory' },
      { value: 'Cardiac', label: 'Cardiac / Heart Ailment' },
      { value: 'Kidney', label: 'Renal / Kidney Condition' },
      { value: 'Gastric', label: 'Gastrointestinal / Liver Disorder' },
      { value: 'Cancer', label: 'History of Tumor / Cyst / Cancer' },
      { value: 'Prior Surgery', label: 'Prior Surgery in last 4 yrs' },
      { value: 'Other', label: 'Other Medical Disclosure' },
    ];

    return (
      <div className="flex h-full overflow-hidden bg-background">
        <ClientSidebarLocal client={client} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((p) => !p)} onBack={handleBack} backLabel={backLabel} />
        <div className="flex flex-1 flex-col overflow-hidden">
          <StepBarLocal steps={MED_STEPS} stepIndex={medStep} onSelect={setMedStep} issues={medIssues} isRestored={Boolean(policyDraft?.restoredDraftId || policyDraft?._restoredAt)} />

          {prefillBannerClient && (
            <div className="shrink-0 flex items-center gap-2 px-6 py-2 text-xs border-b border-border" style={{ background: "color-mix(in srgb, hsl(var(--primary)) 10%, transparent)" }}>
              <CheckCircle size={13} weight="fill" className="text-primary" />
              <span className="text-muted-foreground">Pre-filled client profile from {prefillBannerClient}. You can adjust underwriting parameters below.</span>
              <button type="button" onClick={() => setPrefillBannerClient("")} className="ml-auto flex h-6 w-6 items-center justify-center rounded-sm border-none bg-transparent text-muted-foreground hover:bg-muted"><X size={12} /></button>
            </div>
          )}

          <div className="overflow-y-auto flex-1 px-5 py-4 pb-6">
            {medStep === 0 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Setup & Underwriting Carriers" subtitle="Configure quoting reference and select active carrier portals">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField label="Quote Reference #" name="quoteRef" value={medical.quoteRef} onChange={(e) => updateMedical({ quoteRef: e.target.value, quoteRefAutoSeeded: false })} />
                  <FormField label="New / Renewal" name="newOrRenewal" type="select" value={medical.newOrRenewal} onChange={(e) => updateMedical({ newOrRenewal: e.target.value })} options={[{ value: 'New', label: 'New Policy' }, { value: 'Renewal', label: 'Policy Renewal' }]} />
                  <FormField label={getRatingLocationLabel(regionCode)} name="ratingLocation" value={medical.ratingLocation} onChange={(e) => updateMedical({ ratingLocation: e.target.value })} placeholder={isIndia ? "e.g. 110001 (Zone 1)" : isMalaysia ? "e.g. 50480 (Kuala Lumpur)" : "e.g. 90210"} />
                  <FormField label="Internal Notes & Remarks" name="internalNotes" type="textarea" value={medical.internalNotes} onChange={(e) => updateMedical({ internalNotes: e.target.value })} placeholder="Broker underwriting remarks..." />
                  <CarrierPicker value={medical.carriers} onChange={(carriers) => updateMedical({ carriers })} policyType="Medical / Health" regionCode={regionCode} />
                </div>
              </SectionCardLocal>
            )}

            {medStep === 1 && (
              <SectionCardLocal icon={<Calendar size={14} />} title="Quote Terms & Classification" subtitle="Set coverage period, prior policy history, and family plan type">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField label="Effective Date" name="effectiveDate" type="date" required value={medical.effectiveDate} onChange={(e) => updateMedical({ effectiveDate: e.target.value })} min={todayYmd} />
                  <FormField label="Expiry Date" name="expiryDate" type="date" required value={medical.expiryDate} onChange={(e) => updateMedical({ expiryDate: e.target.value })} min={medical.effectiveDate || todayYmd} />
                  <FormField label="Plan Type" name="planType" type="select" required value={medical.planType} onChange={(e) => updateMedical({ planType: e.target.value })} options={[
                    { value: 'Comprehensive Individual', label: 'Comprehensive Individual' },
                    { value: 'Family Floater', label: 'Family Floater (Self + Spouse + Children)' },
                    { value: 'Senior Citizen Care', label: 'Senior Citizen Care' },
                    { value: 'Top-Up / Super Top-Up', label: 'Top-Up / Super Top-Up' },
                    { value: 'Group Health', label: 'Group / Corporate Health (GHS)' },
                  ]} />
                  <FormField label="Payment Frequency / Billing Mode" name="paymentFrequency" type="select" value={medical.paymentFrequency || "Annual"} onChange={(e) => updateMedical({ paymentFrequency: e.target.value })} options={[
                    { value: 'Annual', label: 'Annual (100% Upfront)' },
                    { value: 'Semi-Annual', label: 'Semi-Annual Split (2-Pay)' },
                    { value: 'Quarterly', label: 'Quarterly Financing (4-Pay)' },
                    { value: 'Monthly', label: 'Monthly Financing (12-Pay)' },
                  ]} />
                  <FormField label={`Proposer Annual Income (${currencySymbol})`} name="proposerIncome" type="number" prefix={currencySymbol} value={medical.proposerIncome} onChange={(e) => updateMedical({ proposerIncome: e.target.value })} placeholder="e.g. 120000" />
                  <FormField label="Cover Note No (If issued)" name="coverNoteNo" value={medical.coverNoteNo} onChange={(e) => updateMedical({ coverNoteNo: e.target.value })} placeholder="CN-XXXX" />
                  <FormField label="Prior Insurer (Portability)" name="priorInsurer" value={medical.priorInsurer} onChange={(e) => updateMedical({ priorInsurer: e.target.value })} placeholder={isMalaysia ? "e.g. Great Eastern, AIA, Prudential, Allianz, Etiqa" : isIndia ? "e.g. Star Health, HDFC ERGO, Care Health" : "e.g. Bupa, Cigna, Aetna"} />
                  <FormField label="Prior Policy Expiry Date" name="priorPolicyExpiry" type="date" value={medical.priorPolicyExpiry} onChange={(e) => updateMedical({ priorPolicyExpiry: e.target.value })} />
                  <FormField label="Any Prior Claims / Lapses?" name="anyLapses" type="toggle" layout="row" value={medical.anyLapses} onChange={(e) => updateMedical({ anyLapses: e.target.value })} />

                  {medical.anyLapses && (
                    <div className="md:col-span-2 rounded border border-amber-500/30 bg-amber-500/5 p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
                        <span className="text-xs font-semibold text-amber-500 flex items-center gap-1.5">
                          <WarningCircle size={15} weight="bold" />
                          Prior Claims & Coverage Lapse Disclosure
                        </span>
                        <span className="text-[11px] text-muted-foreground">Required for carrier underwriting review</span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <FormField label="Prior Claims Count (Last 3 Yrs)" name="priorClaimsCount" type="select" value={medical.priorClaimsCount || "1"} onChange={(e) => updateMedical({ priorClaimsCount: e.target.value })} options={[
                          { value: '1', label: '1 Claim' },
                          { value: '2', label: '2 Claims' },
                          { value: '3', label: '3 Claims' },
                          { value: '4+', label: '4 or More Claims' },
                        ]} />
                        <FormField label={`Total Incurred Claims (${currencySymbol})`} name="priorClaimsAmount" type="number" prefix={currencySymbol} value={medical.priorClaimsAmount} onChange={(e) => updateMedical({ priorClaimsAmount: e.target.value })} placeholder="e.g. 8500" />
                        <FormField label="Prior Policy Number (Portability Ref)" name="priorPolicyNumber" value={medical.priorPolicyNumber} onChange={(e) => updateMedical({ priorPolicyNumber: e.target.value })} placeholder="e.g. POL-GE-2023-8891" />
                        <FormField label="Accrued Cumulative Bonus / NCD (%)" name="priorNcbBonus" type="select" value={medical.priorNcbBonus || "0"} onChange={(e) => updateMedical({ priorNcbBonus: e.target.value })} options={[
                          { value: '0', label: '0% (Nil / Claims Made)' },
                          { value: '10', label: '10% Bonus' },
                          { value: '20', label: '20% Bonus' },
                          { value: '30', label: '30% Bonus' },
                          { value: '40', label: '40% Bonus' },
                          { value: '50', label: '50% Bonus (Max Ported)' },
                        ]} />
                        <FormField label="Policy Lapse / Gap Reason" name="lapseReason" type="select" value={medical.lapseReason || "None"} onChange={(e) => updateMedical({ lapseReason: e.target.value })} options={[
                          { value: 'None', label: 'No Lapse (Continuous Active Policy)' },
                          { value: 'Grace Period Delay (<30 Days)', label: 'Grace Period Delay (<30 Days)' },
                          { value: 'Coverage Break (>30 Days)', label: 'Coverage Break (>30 Days)' },
                          { value: 'Employer / Corporate Cover Terminated', label: 'Employer / Corporate Cover Terminated' },
                          { value: 'Payment Failure / Bank Autopay Issue', label: 'Payment Failure / Bank Autopay Issue' },
                          { value: 'Other Underwriting Reason', label: 'Other Underwriting Reason' },
                        ]} />
                        <FormField label="Diagnosis / Nature of Prior Claims" name="priorClaimsNature" value={medical.priorClaimsNature} onChange={(e) => updateMedical({ priorClaimsNature: e.target.value })} placeholder="e.g. Dengue fever, Daycare knee arthroscopy" />
                      </div>
                    </div>
                  )}
                </div>
              </SectionCardLocal>
            )}

            {medStep === 2 && (
              <SectionCardLocal icon={<Users size={14} />} title="Insured Members & Underwriting Health Profile" subtitle="Enter biometric and health disclosure for each family member to compute BMI and medical loading">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">{medical.members?.length || 0} Member(s) Covered</p>
                  <Button size="sm" onClick={addMember} className="gap-1.5"><Plus size={13} /> Add Family Member</Button>
                </div>
                <div className="space-y-4">
                  {(medical.members || []).map((m, idx) => {
                    const bmiData = calculateBMI(m.heightCm, m.weightKg);
                    const ageVal = calculateAge(m.dob);
                    return (
                      <div key={m.id} className="rounded border border-border bg-card/60 p-3.5 space-y-3">
                        <div className="flex items-center justify-between border-b border-border pb-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 text-[11px] font-bold text-primary">{idx + 1}</span>
                            <span className="text-sm font-semibold text-foreground">{m.fullName || `Member ${idx + 1}`}</span>
                            <span className="text-xs text-muted-foreground">({m.relationship})</span>
                            {ageVal !== null && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">{ageVal} Yrs</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            {bmiData && (
                              <span className="rounded border px-2 py-0.5 text-[11px] font-semibold" style={{ background: bmiData.bg, color: bmiData.color, borderColor: bmiData.color }}>
                                BMI {bmiData.value} • {bmiData.label}
                              </span>
                            )}
                            <button type="button" onClick={() => removeMember(m.id)} disabled={(medical.members || []).length <= 1} className="text-xs text-destructive hover:underline disabled:opacity-30 disabled:no-underline cursor-pointer border-none bg-transparent">Remove</button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                          <FormField label="Full Name" required name={`member_${idx}_name`} value={m.fullName} onChange={(e) => updateMember(m.id, { fullName: e.target.value })} placeholder="Full legal name" />
                          <FormField label="Relationship" name={`m_${m.id}_rel`} type="select" value={m.relationship} onChange={(e) => updateMember(m.id, { relationship: e.target.value })} options={[{ value: 'Self', label: 'Self (Proposer)' }, { value: 'Spouse', label: 'Spouse' }, { value: 'Son', label: 'Son' }, { value: 'Daughter', label: 'Daughter' }, { value: 'Mother', label: 'Mother' }, { value: 'Father', label: 'Father' }]} />
                          <FormField label="Date of Birth" required name={`member_${idx}_dob`} type="date" value={m.dob} max={m.relationship === 'Self' ? proposerMaxDob : todayYmd} onChange={(e) => updateMember(m.id, { dob: e.target.value })} hint={m.relationship === 'Self' ? 'Proposer must be 18+' : 'Children & dependents permitted'} />
                          <FormField label="Gender" name={`m_${m.id}_gender`} type="select" value={m.gender} onChange={(e) => updateMember(m.id, { gender: e.target.value })} options={GENDER_OPTIONS} />
                          <FormField label={getIdFieldLabel(regionCode)} name={`m_${m.id}_id`} value={m.idNo} onChange={(e) => updateMember(m.id, { idNo: e.target.value })} placeholder="National ID / MyKad" />
                          <FormField label="Height (cm)" name={`m_${m.id}_height`} type="number" value={m.heightCm} onChange={(e) => updateMember(m.id, { heightCm: e.target.value })} placeholder="e.g. 175" />
                          <FormField label="Weight (kg)" name={`m_${m.id}_weight`} type="number" value={m.weightKg} onChange={(e) => updateMember(m.id, { weightKg: e.target.value })} placeholder="e.g. 72" />
                          <FormField label="Pre-Existing Disease (PED)" name={`m_${m.id}_ped`} type="select" value={m.pedDisclosure} onChange={(e) => updateMember(m.id, { pedDisclosure: e.target.value })} options={pedMemberOptions} />
                          <FormField label="Tobacco / Smoking" name={`m_${m.id}_smoker`} type="select" value={m.smokerStatus || "Non-Smoker"} onChange={(e) => updateMember(m.id, { smokerStatus: e.target.value })} options={[
                            { value: 'Non-Smoker', label: 'Non-Smoker (Clean)' },
                            { value: 'Cigarette Smoker', label: 'Cigarette Smoker' },
                            { value: 'Vape / E-Cigarette', label: 'Vape / E-Cigarette User' },
                            { value: 'Ex-Smoker', label: 'Ex-Smoker (>12 Mos Quit)' },
                          ]} />
                          <FormField label="Occupational Risk Class" name={`m_${m.id}_occClass`} type="select" value={m.occupationClass || "Class 1"} onChange={(e) => updateMember(m.id, { occupationClass: e.target.value })} options={[
                            { value: 'Class 1', label: 'Class 1: Office / Indoor / Professional' },
                            { value: 'Class 2', label: 'Class 2: Supervisory / Light Travel' },
                            { value: 'Class 3', label: 'Class 3: Skilled Manual / Machinery' },
                            { value: 'Class 4', label: 'Class 4: Heavy Manual / Hazardous' },
                          ]} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SectionCardLocal>
            )}

            {medStep === 3 && (
              <SectionCardLocal icon={<Heartbeat size={14} />} title="Coverage, Room Rent, & Comprehensive Living Riders" subtitle="Configure sum insured slabs, room rent sub-limits, co-payments, and living benefit extensions">
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Quick Select Sum Insured Slabs ({currencySymbol})</label>
                    <div className="flex flex-wrap gap-2">
                      {sumInsuredPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateMedical({ annualLimit: preset })}
                          className={`rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${medical.annualLimit === preset ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
                        >
                          {formatCurrency(preset, getCurrencyForRegion(regionCode))}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <FormField label={`Annual Limit / Sum Insured (${currencySymbol})`} name="annualLimit" type="number" prefix={currencySymbol} required value={medical.annualLimit} onChange={(e) => updateMedical({ annualLimit: e.target.value })} />
                    <FormField label="Room & Board Category" name="roomAndBoard" type="select" value={medical.roomAndBoard} onChange={(e) => updateMedical({ roomAndBoard: e.target.value })} options={roomAndBoardOptions} />
                    <FormField label="Pre-Existing Disease (PED) Waiting Period" name="pedWaitingPeriod" type="select" value={medical.pedWaitingPeriod} onChange={(e) => updateMedical({ pedWaitingPeriod: e.target.value })} options={pedWaitingOptions} />
                    <FormField label="Co-Payment / Deductible Scheme (BNM Standards)" name="copaymentScheme" type="select" value={medical.copaymentScheme || "Zero Deductible (100% Full Hospital Coverage)"} onChange={(e) => updateMedical({ copaymentScheme: e.target.value })} options={copaymentOptions} />
                    <FormField label={`Voluntary Excess (${currencySymbol})`} name="deductible" type="number" prefix={currencySymbol} value={medical.deductible} onChange={(e) => updateMedical({ deductible: e.target.value })} placeholder="0" />
                    <FormField label="Cashless Guarantee Letter (GL) at Panel Hospitals" name="cashlessGl" type="toggle" layout="row" value={medical.cashlessGl} onChange={(e) => updateMedical({ cashlessGl: e.target.value })} />
                    <FormField label="Auto-Restoration of Sum Insured (100% Unlimited)" name="restorationBenefit" type="toggle" layout="row" value={medical.restorationBenefit} onChange={(e) => updateMedical({ restorationBenefit: e.target.value })} />
                    <FormField label="Critical Illness Living Rider (36-45 Conditions)" name="criticalIllnessRider" type="toggle" layout="row" value={medical.criticalIllnessRider} onChange={(e) => updateMedical({ criticalIllnessRider: e.target.value })} />
                    <FormField label="Hospital Daily Cash Income Benefit" name="dailyHospitalCash" type="toggle" layout="row" value={medical.dailyHospitalCash} onChange={(e) => updateMedical({ dailyHospitalCash: e.target.value })} />
                    <FormField label="Maternity & Newborn Complications Cover" name="maternityCover" type="toggle" layout="row" value={medical.maternityCover} onChange={(e) => updateMedical({ maternityCover: e.target.value })} />
                    <FormField label="OPD Specialist, Dental & Optical Rider" name="outpatientCover" type="toggle" layout="row" value={medical.outpatientCover} onChange={(e) => updateMedical({ outpatientCover: e.target.value })} />
                    <FormField label={isIndia ? "AYUSH / Alternative Medicine Hospitalization" : "Traditional & Complementary Medicine (T&CM) / Chiropractic"} name="ayushCover" type="toggle" layout="row" value={medical.ayushCover} onChange={(e) => updateMedical({ ayushCover: e.target.value })} />
                  </div>
                </div>
              </SectionCardLocal>
            )}

            {medStep === 4 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Quotation Review & Underwriting Summary" subtitle="Verify quotation details and dispatch for live comparison in Quote Results">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="rounded-lg border border-border bg-card p-4 space-y-3.5 lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <p className="text-sm font-semibold text-foreground">Medical Schedule Summary</p>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border/80">
                        {medical.quoteRef || '—'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Plan Type</span>
                        <span className="font-semibold text-foreground text-xs">{medical.planType}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Billing / Payment Mode</span>
                        <span className="font-semibold text-foreground text-xs">{medical.paymentFrequency || "Annual"}</span>
                      </div>
                      <div className="bg-primary/5 p-2.5 rounded border border-primary/20">
                        <span className="text-primary text-[11px] block font-medium">Annual Limit (Sum Insured)</span>
                        <span className="font-bold text-primary text-sm">{formatCurrency(medical.annualLimit, getCurrencyForRegion(regionCode))}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Daily Room & Board</span>
                        <span className="font-semibold text-foreground text-xs">{medical.roomAndBoard || 'Standard'}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Co-Payment / Deductible</span>
                        <span className="font-semibold text-foreground text-xs">{medical.copaymentScheme || "Zero Deductible"}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">PED Waiting Period</span>
                        <span className="font-semibold text-foreground text-xs">{medical.pedWaitingPeriod || 'Standard (36 Months)'}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Cashless GL Hospitalization</span>
                        <span className={`font-semibold text-xs flex items-center gap-1.5 ${medical.cashlessGl ? "text-emerald-500" : "text-foreground"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${medical.cashlessGl ? "bg-emerald-500" : "bg-muted-foreground"}`} />
                          {medical.cashlessGl ? "Active (Panel Hospitals)" : "Reimbursement Only"}
                        </span>
                      </div>
                    </div>

                    {/* Primary Insured (Proposer) & Family Pool */}
                    <div className="p-2.5 rounded border border-border/60 bg-muted/20 text-xs flex items-center justify-between">
                      <div>
                        <span className="text-muted-foreground text-[11px] block">Primary Insured (Proposer)</span>
                        <span className="font-semibold text-foreground">{medical.members?.[0]?.fullName || '—'}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-muted-foreground text-[11px] block">Insured Pool</span>
                        <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-medium text-[11px] inline-block">
                          {(medical.members || []).length} Person(s) Covered
                        </span>
                      </div>
                    </div>

                    {/* Insured Family Members Breakdown */}
                    {Array.isArray(medical.members) && medical.members.length > 0 && (
                      <div className="pt-2 border-t border-border space-y-1.5 text-xs">
                        <span className="text-muted-foreground font-medium block">
                          Insured Family Members ({medical.members.length}):
                        </span>
                        <div className="space-y-1">
                          {medical.members.map((m, idx) => {
                            const ageVal = calculateAge(m.dob);
                            const bmiData = calculateBMI(m.heightCm, m.weightKg);
                            return (
                              <div key={m.id || idx} className="flex items-center justify-between bg-muted/40 px-2.5 py-1.5 rounded border border-border/60">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-foreground">
                                    {m.fullName || `Member ${idx + 1}`} <span className="text-muted-foreground">({m.relationship || 'Self'})</span>
                                  </span>
                                  {ageVal !== null && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-foreground border border-border/60">
                                      {ageVal} Yrs • {m.gender || 'Male'}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {bmiData && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border" style={{ background: bmiData.bg, color: bmiData.color, borderColor: bmiData.color }}>
                                      BMI {bmiData.value} • {bmiData.label.split(' ')[0]}
                                    </span>
                                  )}
                                  {m.smokerStatus && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/60">
                                      {m.smokerStatus}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Prior Claims & Underwriting Loading History */}
                    <div className="p-2.5 rounded border border-border/50 bg-background/50 text-xs flex items-center justify-between">
                      <span className="text-muted-foreground">Underwriting History / Prior Claims:</span>
                      <span className={medical.anyLapses ? "font-semibold text-amber-500" : "font-medium text-foreground"}>
                        {medical.anyLapses ? `${medical.priorClaimsCount || '1'} claim(s) disclosed` : "None (Clean Medical Record)"}
                      </span>
                    </div>

                    {/* Selected Underwriting Carriers */}
                    {(() => {
                      const activeCarriers = (medical.carriers || []).filter((c) => c.enabled);
                      return (
                        <div className="pt-2.5 border-t border-border mt-2 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                              <Shield size={13} className="text-primary" />
                              Selected Underwriting Carriers
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                              {activeCarriers.length} Carriers Active
                            </span>
                          </div>
                          {activeCarriers.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {activeCarriers.map((c) => (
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
                            <p className="text-xs text-muted-foreground italic">No carriers selected in Step 0</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="rounded-lg border border-border bg-card p-4 space-y-3 lg:col-span-5">
                    <p className="text-sm font-semibold text-foreground border-b border-border pb-1.5">Underwriting Readiness</p>
                    {medIssues.length === 0 ? (
                      <div className="flex items-center gap-2 rounded bg-emerald-500/10 p-3 text-xs text-emerald-500 font-medium border border-emerald-500/20">
                        <CheckCircle size={16} weight="fill" />
                        <span>All mandatory underwriting fields are verified. Ready to fetch live quotes.</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {medIssues.map((it, i) => (
                          <div key={i} className="flex items-center justify-between rounded bg-destructive/10 px-3 py-2 text-xs text-destructive border border-destructive/20">
                            <span>• {it.message}</span>
                            <button type="button" onClick={() => jumpToField(setMedStep, it.step, it.field)} className="font-bold underline cursor-pointer border-none bg-transparent text-primary hover:text-primary/80 shrink-0 ml-2 text-xs flex items-center gap-1">Fix this →</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </SectionCardLocal>
            )}
          </div>

          <StepFooterLocal
            steps={MED_STEPS}
            stepIndex={medStep}
            onBack={medBack}
            onNext={medStep === MED_STEPS.length - 1 ? medSubmit : medNext}
            onSave={medSaveDraft}
            draftSaved={medDraftSaved}
            hasErrors={medIssues.length > 0}
          />
        </div>
      </div>
    );
  }

  // ── Render 2: Personal Accident (PA) ───────────────────────────────────────
  if (isPersonalAccident) {
    const paIssues = validatePersonalAccident();
    const paPresets = isIndia
      ? ["1000000", "2500000", "5000000", "10000000"]
      : isMalaysia
      ? ["50000", "100000", "250000", "500000", "1000000"]
      : isSingapore
      ? ["100000", "250000", "500000", "1000000", "2000000"]
      : ["50000", "100000", "250000", "500000", "1000000"];

    const paPlanOptions = getPaPlanTypeOptions(regionCode);
    const paTerritoryOptions = getPaTerritorialOptions(regionCode);
    const paDefectOptions = getPaPhysicalDefectOptions();
    const paNomineeRelOptions = getPaBeneficiaryRelationshipOptions();
    const paMemberRelOptions = getPaMemberRelationshipOptions();

    return (
      <div className="flex h-full overflow-hidden bg-background">
        <ClientSidebarLocal client={client} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((p) => !p)} onBack={handleBack} backLabel={backLabel} />
        <div className="flex flex-1 flex-col overflow-hidden">
          <StepBarLocal steps={PA_STEPS} stepIndex={paStep} onSelect={setPaStep} issues={paIssues} isRestored={Boolean(policyDraft?.restoredDraftId || policyDraft?._restoredAt)} />

          <div className="overflow-y-auto flex-1 px-5 py-4 pb-6">
            {paStep === 0 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Setup & Carriers" subtitle="Configure PA reference and select active underwriting carriers">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField label="Quote Reference #" name="quoteRef" value={personalAccident.quoteRef} onChange={(e) => updatePa({ quoteRef: e.target.value, quoteRefAutoSeeded: false })} />
                  <FormField label="New / Renewal" name="newOrRenewal" type="select" value={personalAccident.newOrRenewal} onChange={(e) => updatePa({ newOrRenewal: e.target.value })} options={[{ value: 'New', label: 'New Policy' }, { value: 'Renewal', label: 'Policy Renewal' }]} />
                  <FormField label="Internal Notes & Remarks" name="internalNotes" type="textarea" value={personalAccident.internalNotes} onChange={(e) => updatePa({ internalNotes: e.target.value })} placeholder="Broker underwriting remarks..." />
                  <CarrierPicker value={personalAccident.carriers} onChange={(carriers) => updatePa({ carriers })} policyType="Personal Accident" regionCode={regionCode} />
                </div>
              </SectionCardLocal>
            )}

            {paStep === 1 && (
              <SectionCardLocal icon={<Calendar size={14} />} title="Quote Details & Risk History" subtitle="Set policy terms, prior claim disclosures, and physical underwriting profile">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField label="Effective Date" name="effectiveDate" type="date" required value={personalAccident.effectiveDate} onChange={(e) => updatePa({ effectiveDate: e.target.value })} min={todayYmd} />
                  <FormField label="Expiry Date" name="expiryDate" type="date" required value={personalAccident.expiryDate} onChange={(e) => updatePa({ expiryDate: e.target.value })} min={personalAccident.effectiveDate || todayYmd} />
                  <FormField label="Plan Type" name="planType" type="select" required value={personalAccident.planType} onChange={(e) => updatePa({ planType: e.target.value })} options={paPlanOptions} />
                  <FormField label="Payment Frequency / Billing Mode" name="paymentFrequency" type="select" value={personalAccident.paymentFrequency || "Annual"} onChange={(e) => updatePa({ paymentFrequency: e.target.value })} options={[
                    { value: 'Annual', label: 'Annual (Full Upfront)' },
                    { value: 'Semi-Annual', label: 'Semi-Annual (2-Pay Split)' },
                    { value: 'Quarterly', label: 'Quarterly Financing (4-Pay)' },
                    { value: 'Monthly', label: 'Monthly Financing (12-Pay)' },
                  ]} />
                  <FormField label="Cover Note No (If issued)" name="coverNoteNo" value={personalAccident.coverNoteNo} onChange={(e) => updatePa({ coverNoteNo: e.target.value })} placeholder="CN-PA-XXXX" />
                  <FormField label="Prior Insurer (Portability / Transfer)" name="priorInsurer" value={personalAccident.priorInsurer} onChange={(e) => updatePa({ priorInsurer: e.target.value })} placeholder={isMalaysia ? "e.g. Allianz, Etiqa, Kurnia, Zurich" : isSingapore ? "e.g. Income, Chubb, AIA" : "e.g. HDFC ERGO, Tata AIG, Chubb"} />
                  <FormField label="Prior Policy Expiry Date" name="priorPolicyExpiry" type="date" value={personalAccident.priorPolicyExpiry} onChange={(e) => updatePa({ priorPolicyExpiry: e.target.value })} />
                  <FormField label="Pre-Existing Physical Impairment / Defect" name="physicalDefect" type="select" value={personalAccident.physicalDefect || "None"} onChange={(e) => updatePa({ physicalDefect: e.target.value })} options={paDefectOptions} />
                  <FormField label="Any Prior Accident Claims / Lapses?" name="anyPriorClaims" type="toggle" layout="row" value={personalAccident.anyPriorClaims} onChange={(e) => updatePa({ anyPriorClaims: e.target.value })} />

                  {personalAccident.anyPriorClaims && (
                    <div className="md:col-span-2 rounded border border-amber-500/30 bg-amber-500/5 p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="flex items-center justify-between border-b border-amber-500/20 pb-2">
                        <span className="text-xs font-semibold text-amber-500 flex items-center gap-1.5">
                          <WarningCircle size={15} weight="bold" />
                          Prior Accident Claims & Disability Disclosure
                        </span>
                        <span className="text-[11px] text-muted-foreground">Required for underwriter risk rating</span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <FormField label="Claims Count (Last 3 Yrs)" name="priorClaimsCount" type="select" value={personalAccident.priorClaimsCount || "1"} onChange={(e) => updatePa({ priorClaimsCount: e.target.value })} options={[
                          { value: '1', label: '1 Claim' },
                          { value: '2', label: '2 Claims' },
                          { value: '3', label: '3 Claims' },
                          { value: '4+', label: '4 or More Claims' },
                        ]} />
                        <FormField label={`Total Claims Incurred (${currencySymbol})`} name="priorClaimsAmount" type="number" prefix={currencySymbol} value={personalAccident.priorClaimsAmount} onChange={(e) => updatePa({ priorClaimsAmount: e.target.value })} placeholder="e.g. 4500" />
                        <FormField label="Prior Policy / Claim Number" name="priorPolicyNumber" value={personalAccident.priorPolicyNumber} onChange={(e) => updatePa({ priorPolicyNumber: e.target.value })} placeholder="e.g. POL-PA-8821" />
                        <FormField label="Nature / Cause of Injuries" name="priorClaimsNature" value={personalAccident.priorClaimsNature} onChange={(e) => updatePa({ priorClaimsNature: e.target.value })} placeholder="e.g. Motor accident fracture, Ligament tear" />
                      </div>
                    </div>
                  )}
                </div>
              </SectionCardLocal>
            )}

            {paStep === 2 && (
              <SectionCardLocal icon={<Briefcase size={14} />} title="Occupation Risk Classification & Members" subtitle="Occupation risk class is the primary pricing factor in PA underwriting">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">{personalAccident.members?.length || 0} Member(s) Covered</p>
                  <Button size="sm" onClick={addPaMember} className="gap-1.5"><Plus size={13} /> Add Member</Button>
                </div>
                <div className="space-y-4">
                  {(personalAccident.members || []).map((m, idx) => {
                    const ageVal = calculateAge(m.dob);
                    return (
                      <div key={m.id} className="rounded border border-border bg-card/60 p-3.5 space-y-3">
                        <div className="flex items-center justify-between border-b border-border pb-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 text-[11px] font-bold text-primary">{idx + 1}</span>
                            <span className="text-sm font-semibold text-foreground">{m.fullName || `Member ${idx + 1}`}</span>
                            <span className="text-xs text-muted-foreground">({m.relationship || 'Self'})</span>
                            {ageVal !== null && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">{ageVal} Yrs</span>}
                          </div>
                          <button type="button" onClick={() => removePaMember(m.id)} disabled={(personalAccident.members || []).length <= 1} className="text-xs text-destructive hover:underline disabled:opacity-30 disabled:no-underline cursor-pointer border-none bg-transparent">Remove</button>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                          <FormField label="Full Name" required name={`pa_member_${idx}_name`} value={m.fullName} onChange={(e) => updatePaMember(m.id, { fullName: e.target.value })} placeholder="Full legal name" />
                          <FormField label="Relationship" name={`pa_${m.id}_rel`} type="select" value={m.relationship || "Self"} onChange={(e) => updatePaMember(m.id, { relationship: e.target.value })} options={paMemberRelOptions} />
                          <FormField label="Date of Birth" required name={`pa_member_${idx}_dob`} type="date" value={m.dob} max={m.relationship === 'Self' ? proposerMaxDob : todayYmd} onChange={(e) => updatePaMember(m.id, { dob: e.target.value })} hint={m.relationship === 'Self' ? 'Proposer must be 18+' : 'Family members permitted'} />
                          <FormField label="Gender" name={`pa_${m.id}_gender`} type="select" value={m.gender} onChange={(e) => updatePaMember(m.id, { gender: e.target.value })} options={GENDER_OPTIONS} />
                          <FormField
                            label={getIdFieldLabel(regionCode)}
                            name={`pa_${m.id}_id`}
                            value={m.idNo}
                            onChange={(e) => {
                              const val = e.target.value;
                              const patch = { idNo: val };
                              if (regionCode === "MY" && (!m.dob || !m.gender)) {
                                const dec = decodeNationalId(val, "MY");
                                if (dec?.isValid) {
                                  if (!m.dob && dec.dob) patch.dob = dec.dob;
                                  if (!m.gender && dec.gender) patch.gender = dec.gender;
                                }
                              }
                              updatePaMember(m.id, patch);
                            }}
                            placeholder={regionCode === "MY" ? "e.g. 950812-14-5231" : "National ID / Passport"}
                          />
                          <FormField label="Job Title / Designation" name={`pa_${m.id}_desig`} value={m.designation} onChange={(e) => updatePaMember(m.id, { designation: e.target.value })} placeholder="e.g. Accountant, Site Engineer" />
                          <FormField label="Occupation Risk Class" name={`pa_${m.id}_class`} type="select" value={m.occupationClass} onChange={(e) => updatePaMember(m.id, { occupationClass: e.target.value })} options={[
                            { value: 'Class 1', label: 'Class 1: Office / Indoor / Professional (Low Risk)' },
                            { value: 'Class 2', label: 'Class 2: Supervisory / Field Sales / Travel (Moderate Risk)' },
                            { value: 'Class 3', label: 'Class 3: Driver / Machine Operator / Industrial (High Risk)' },
                            { value: 'Class 4', label: 'Class 4: Construction / Hazardous / Offshore (Extreme Risk)' },
                          ]} />
                          <FormField label={`Gross Annual Income (${currencySymbol})`} name={`pa_${m.id}_income`} type="number" prefix={currencySymbol} value={m.annualIncome} onChange={(e) => updatePaMember(m.id, { annualIncome: e.target.value })} placeholder="e.g. 85000" />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Statutory Nominee / Beneficiary Card (FSA 2013 / Global Insurance Law) */}
                <div data-field="nominee_total_share" className="mt-4 rounded border border-border bg-card p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border pb-2.5 gap-2">
                    <div>
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Users size={14} className="text-primary" />
                        Statutory Nominees & Beneficiaries Designation
                      </span>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {isMalaysia
                          ? "Mandatory under Financial Services Act 2013 (Schedule 10) for Accidental Death Benefit"
                          : isSingapore
                          ? "Singapore Insurance Act (Section 49L/49M Trust / Revocable Nominee Designation)"
                          : isIndia
                          ? "Insurance Act 1938 (Section 39 Statutory Nominee Designation for Accidental Death Benefit)"
                          : "Designate primary and contingent beneficiaries with percentage share allocation"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* Live Total Share Counter */}
                      {(() => {
                        const activeList = Array.isArray(personalAccident.nominees) ? personalAccident.nominees : [];
                        const total = activeList.reduce((sum, n) => sum + (parseFloat(n.share) || 0), 0);
                        const isBalanced = Math.round(total) === 100;
                        return (
                          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded border flex items-center gap-1 ${
                            isBalanced
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                          }`}>
                            {isBalanced ? <Check size={12} weight="bold" /> : <Warning size={12} weight="bold" />}
                            Total Share: {total}% {isBalanced ? "(Balanced)" : "(Must be 100%)"}
                          </span>
                        );
                      })()}

                      {Array.isArray(personalAccident.nominees) && personalAccident.nominees.length > 1 && (
                        <button
                          type="button"
                          onClick={splitNomineeSharesEqually}
                          className="text-[11px] font-medium px-2 py-1 rounded border border-border bg-muted/60 text-foreground hover:bg-muted transition-colors cursor-pointer"
                          title="Evenly distribute 100% share allocation across all nominees"
                        >
                          Split Equally
                        </button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addNominee}
                        className="gap-1.5 cursor-pointer text-xs"
                      >
                        <Plus size={13} /> Add Nominee
                      </Button>
                    </div>
                  </div>

                  {/* Nominees List */}
                  <div className="space-y-3">
                    {(personalAccident.nominees || []).map((nom, idx) => {
                      const isChild = nom.relationship === "Son" || nom.relationship === "Daughter";
                      return (
                        <div key={nom.id} className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-3">
                          <div className="flex items-center justify-between border-b border-border/60 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 text-[11px] font-bold text-primary">
                                {idx + 1}
                              </span>
                              <span className="text-xs font-semibold text-foreground">
                                {nom.name || `Nominee ${idx + 1}`}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                ({nom.relationship || "Beneficiary"})
                              </span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                                {nom.share || 0}% Allocation
                              </span>
                            </div>

                            {personalAccident.nominees.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeNominee(nom.id)}
                                className="text-[11px] text-destructive hover:underline flex items-center gap-1 cursor-pointer border-none bg-transparent"
                              >
                                <X size={12} /> Remove
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                            <FormField
                              label="Nominee Legal Name"
                              required
                              name={`nominee_${idx}_name`}
                              value={nom.name}
                              onChange={(e) => updateNominee(nom.id, { name: e.target.value })}
                              placeholder="Full legal name as per NRIC / ID"
                            />
                            <FormField
                              label={getIdFieldLabel(regionCode)}
                              name={`pa_nominee_${nom.id}_id`}
                              value={nom.idNo}
                              onChange={(e) => updateNominee(nom.id, { idNo: e.target.value })}
                              placeholder={regionCode === "MY" ? "e.g. 981104-75-6515" : "NRIC / ID Number"}
                            />
                            <FormField
                              label="Relationship"
                              name={`pa_nominee_${nom.id}_rel`}
                              type="select"
                              value={nom.relationship || "Spouse"}
                              onChange={(e) => updateNominee(nom.id, { relationship: e.target.value })}
                              options={paNomineeRelOptions}
                            />
                            <FormField
                              label="Share Allocation (%)"
                              required
                              name={`nominee_${idx}_share`}
                              type="number"
                              suffix="%"
                              value={nom.share}
                              onChange={(e) => updateNominee(nom.id, { share: e.target.value })}
                              placeholder="100"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </SectionCardLocal>
            )}

            {paStep === 3 && (
              <SectionCardLocal icon={<FirstAid size={14} />} title="4 Statutory Pillars & High-Value Extensions" subtitle="Configure accidental death, total/partial disability, weekly income, and living benefit extensions">
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Quick Select Accidental Death Sum Insured ({currencySymbol})</label>
                    <div className="flex flex-wrap gap-2">
                      {paPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updatePa({ deathBenefit: preset, permanentDisability: String(Number(preset) * 1.5) })}
                          className={`rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${personalAccident.deathBenefit === preset ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
                        >
                          {formatCurrency(preset, getCurrencyForRegion(regionCode))}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <FormField label={`1. Accidental Death (AD) Sum Insured (${currencySymbol})`} name="deathBenefit" type="number" prefix={currencySymbol} required value={personalAccident.deathBenefit} onChange={(e) => updatePa({ deathBenefit: e.target.value })} />
                    <FormField label={`2. Permanent Total Disablement (PTD - 150% CSI) (${currencySymbol})`} name="permanentDisability" type="number" prefix={currencySymbol} value={personalAccident.permanentDisability} onChange={(e) => updatePa({ permanentDisability: e.target.value })} />
                    <FormField label={`3. Temporary Total Disablement (TTD Weekly Cash) (${currencySymbol})`} name="dailyHospitalIncome" type="number" prefix={currencySymbol} value={personalAccident.dailyHospitalIncome} onChange={(e) => updatePa({ dailyHospitalIncome: e.target.value })} placeholder="e.g. 1000/week" />
                    <FormField label={`4. Accidental Medical Expenses Reimbursement (${currencySymbol})`} name="medicalExpenses" type="number" prefix={currencySymbol} value={personalAccident.medicalExpenses} onChange={(e) => updatePa({ medicalExpenses: e.target.value })} />
                    <FormField label="Territorial Limit" name="territorialLimit" type="select" value={personalAccident.territorialLimit} onChange={(e) => updatePa({ territorialLimit: e.target.value })} options={paTerritoryOptions} />
                    <FormField label={isMalaysia || isSingapore ? "Traditional & Complementary Medicine (T&CM / Sinseh / Chiropractic)" : "Alternative Medicine & Chiropractic Care"} name="tcmCover" type="toggle" layout="row" value={personalAccident.tcmCover} onChange={(e) => updatePa({ tcmCover: e.target.value })} />
                    <FormField label="Double Indemnity on Public Conveyance / Transport & Flights" name="doubleIndemnityPublic" type="toggle" layout="row" value={personalAccident.doubleIndemnityPublic} onChange={(e) => updatePa({ doubleIndemnityPublic: e.target.value })} />
                    <FormField label="Double Indemnity on Overseas Travel" name="doubleIndemnityOverseas" type="toggle" layout="row" value={personalAccident.doubleIndemnityOverseas} onChange={(e) => updatePa({ doubleIndemnityOverseas: e.target.value })} />
                    <FormField label={isMalaysia ? "Snatch Theft & ATM Robbery Cash Relief (Ragut)" : "Snatch Theft & Robbery Cash Compensation"} name="snatchTheftCover" type="toggle" layout="row" value={personalAccident.snatchTheftCover} onChange={(e) => updatePa({ snatchTheftCover: e.target.value })} />
                    <FormField label={isMalaysia || isSingapore ? "Dengue Fever / Malaria Tropical Infectious Disease Cash" : "Infectious Disease Hospitalization Cash Benefit"} name="infectiousDiseaseCover" type="toggle" layout="row" value={personalAccident.infectiousDiseaseCover} onChange={(e) => updatePa({ infectiousDiseaseCover: e.target.value })} />
                    <FormField label="Medical Mobility Aids (Wheelchair / Crutches) & Ambulance Allowance" name="mobilityAidsAmbulance" type="toggle" layout="row" value={personalAccident.mobilityAidsAmbulance} onChange={(e) => updatePa({ mobilityAidsAmbulance: e.target.value })} />
                    <FormField label="Child Education Support Fund (Up to 2 Children)" name="childEducation" type="toggle" layout="row" value={personalAccident.childEducation} onChange={(e) => updatePa({ childEducation: e.target.value })} />
                    <FormField label="Broken Bones & Fracture Benefit Schedule" name="brokenBonesRider" type="toggle" layout="row" value={personalAccident.brokenBonesRider} onChange={(e) => updatePa({ brokenBonesRider: e.target.value })} />
                    <FormField label="Repatriation of Mortal Remains & Funeral Support" name="funeralExpenses" type="toggle" layout="row" value={personalAccident.funeralExpenses} onChange={(e) => updatePa({ funeralExpenses: e.target.value })} />
                  </div>
                </div>
              </SectionCardLocal>
            )}

            {paStep === 4 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Quotation Review & Underwriting Summary" subtitle="Verify PA cover schedule and compare carrier rates">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="rounded-lg border border-border bg-card p-4 space-y-3.5 lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <p className="text-sm font-semibold text-foreground">PA Schedule Summary</p>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border/80">
                        {personalAccident.quoteRef || '—'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Plan Type</span>
                        <span className="font-semibold text-foreground text-xs">{personalAccident.planType}</span>
                      </div>
                      <div className="bg-primary/5 p-2.5 rounded border border-primary/20">
                        <span className="text-primary text-[11px] block font-medium">1. Accidental Death (CSI)</span>
                        <span className="font-bold text-primary text-sm">{formatCurrency(personalAccident.deathBenefit, getCurrencyForRegion(regionCode))}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">2. PTD (150% CSI)</span>
                        <span className="font-semibold text-foreground text-xs">{formatCurrency(personalAccident.permanentDisability, getCurrencyForRegion(regionCode))}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">3. Weekly TTD Income</span>
                        <span className="font-semibold text-foreground text-xs">{formatCurrency(personalAccident.dailyHospitalIncome, getCurrencyForRegion(regionCode))}/week</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">4. Medical Reimbursement</span>
                        <span className="font-semibold text-foreground text-xs">{formatCurrency(personalAccident.medicalExpenses, getCurrencyForRegion(regionCode))}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Territory Protection</span>
                        <span className="font-semibold text-foreground text-xs">{personalAccident.territorialLimit}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Billing / Payment Mode</span>
                        <span className="font-semibold text-foreground text-xs">{personalAccident.paymentFrequency || "Annual"}</span>
                      </div>
                    </div>

                    {/* Insured Person & Occupation */}
                    <div className="p-2.5 rounded border border-border/60 bg-muted/20 text-xs flex items-center justify-between">
                      <div>
                        <span className="text-muted-foreground text-[11px] block">Primary Insured Person</span>
                        <span className="font-semibold text-foreground">{personalAccident.members?.[0]?.fullName || '—'}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-muted-foreground text-[11px] block">Risk Rating</span>
                        <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-medium text-[11px] inline-block">
                          {personalAccident.members?.[0]?.occupationClass || 'Class 1'}
                        </span>
                      </div>
                    </div>

                    {/* Nominees Summary */}
                    {(() => {
                      const activeNominees = (Array.isArray(personalAccident.nominees) && personalAccident.nominees.length > 0)
                        ? personalAccident.nominees.filter((n) => n.name || n.idNo)
                        : (personalAccident.nomineeName ? [{ name: personalAccident.nomineeName, relationship: personalAccident.nomineeRel || 'Spouse', share: personalAccident.nomineeShare || '100' }] : []);

                      if (activeNominees.length === 0) return null;

                      return (
                        <div className="pt-2 border-t border-border space-y-1.5 text-xs">
                          <span className="text-muted-foreground font-medium block">
                            Designated Beneficiaries / Nominees ({activeNominees.length}):
                          </span>
                          <div className="space-y-1">
                            {activeNominees.map((n, idx) => (
                              <div key={idx} className="flex items-center justify-between bg-muted/40 px-2.5 py-1.5 rounded border border-border/60">
                                <span className="font-medium text-foreground">
                                  {n.name || 'Unnamed'} <span className="text-muted-foreground">({n.relationship || 'Spouse'})</span>
                                </span>
                                <span className="font-semibold text-primary px-2 py-0.5 rounded bg-primary/10 text-[11px]">
                                  {n.share || 100}% Share
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Selected Underwriting Carriers - Dedicated Clean Section */}
                    {(() => {
                      const activeCarriers = (personalAccident.carriers || []).filter((c) => c.enabled);
                      return (
                        <div className="pt-2.5 border-t border-border mt-2 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                              <Shield size={13} className="text-primary" />
                              Selected Underwriting Carriers
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                              {activeCarriers.length} Carriers Active
                            </span>
                          </div>
                          {activeCarriers.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {activeCarriers.map((c) => (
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
                            <p className="text-xs text-muted-foreground italic">No carriers selected in Step 0</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="rounded-lg border border-border bg-card p-4 space-y-3 lg:col-span-5">
                    <p className="text-sm font-semibold text-foreground border-b border-border pb-1.5">Underwriting Checklist</p>
                    {paIssues.length === 0 ? (
                      <div className="flex items-center gap-2 rounded bg-emerald-500/10 p-3 text-xs text-emerald-500 font-medium border border-emerald-500/20">
                        <CheckCircle size={16} weight="fill" />
                        <span>All statutory PA underwriting parameters are verified. Ready to fetch live quotes.</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {paIssues.map((it, i) => (
                          <div key={i} className="flex items-center justify-between rounded bg-destructive/10 px-3 py-2 text-xs text-destructive border border-destructive/20">
                            <span>• {it.message}</span>
                            <button type="button" onClick={() => jumpToField(setPaStep, it.step, it.field)} className="font-bold underline cursor-pointer border-none bg-transparent text-primary hover:text-primary/80 shrink-0 ml-2 text-xs flex items-center gap-1">Fix this →</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </SectionCardLocal>
            )}
          </div>

          <StepFooterLocal
            steps={PA_STEPS}
            stepIndex={paStep}
            onBack={paBack}
            onNext={paStep === PA_STEPS.length - 1 ? paSubmit : paNext}
            onSave={paSaveDraft}
            draftSaved={paDraftSaved}
            hasErrors={paIssues.length > 0}
          />
        </div>
      </div>
    );
  }

  // ── Render 3: Travel Insurance ─────────────────────────────────────────────
  if (isTravel) {
    const travelIssues = validateTravel();
    const durationDays = calculateTravelDays(travel.departureDate, travel.returnDate);
    const destinationOptions = getTravelDestinationOptions(regionCode);
    const tripTypeOptions = getTravelTripTypeOptions(regionCode);
    const tripPurposeOptions = getTravelPurposeOptions();
    const relationshipOptions = getTravelRelationshipOptions();
    const isSchengen = String(travel.destination || "").toLowerCase().includes("schengen") || String(travel.destination || "").toLowerCase().includes("europe");

    return (
      <div className="flex h-full overflow-hidden bg-background">
        <ClientSidebarLocal client={client} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((p) => !p)} onBack={handleBack} backLabel={backLabel} />
        <div className="flex flex-1 flex-col overflow-hidden">
          <StepBarLocal steps={TRAVEL_STEPS} stepIndex={travelStep} onSelect={setTravelStep} issues={travelIssues} isRestored={Boolean(policyDraft?.restoredDraftId || policyDraft?._restoredAt)} />

          <div className="overflow-y-auto flex-1 px-5 py-4 pb-6">
            {travelStep === 0 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Setup & Travel Carriers" subtitle="Configure trip category and carrier integrations">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField label="Quote Reference #" name="quoteRef" value={travel.quoteRef} onChange={(e) => updateTravel({ quoteRef: e.target.value, quoteRefAutoSeeded: false })} />
                  <FormField label="Trip Type" name="tripType" type="select" required value={travel.tripType} onChange={(e) => updateTravel({ tripType: e.target.value })} options={tripTypeOptions} />
                  <FormField label="Internal Notes" name="internalNotes" type="textarea" value={travel.internalNotes} onChange={(e) => updateTravel({ internalNotes: e.target.value })} />
                  <CarrierPicker value={travel.carriers} onChange={(carriers) => updateTravel({ carriers })} policyType="Travel" regionCode={regionCode} />
                </div>
              </SectionCardLocal>
            )}

            {travelStep === 1 && (
              <SectionCardLocal icon={<AirplaneTilt size={14} />} title="Trip Matrix & Destination Zones" subtitle="Set travel dates, duration, transit details, and geographical destination">
                <div className="space-y-3">
                  {durationDays > 0 && (
                    <div className="flex items-center justify-between rounded bg-primary/10 px-3.5 py-2.5 text-xs font-semibold text-primary border border-primary/20">
                      <div className="flex items-center gap-2">
                        <AirplaneTilt size={15} />
                        <span>Total Trip Duration: <strong>{durationDays} Days</strong> ({travel.departureDate} → {travel.returnDate})</span>
                      </div>
                      {isSchengen && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-medium text-[11px] border border-emerald-500/30 flex items-center gap-1">
                          <CheckCircle size={12} weight="fill" /> EUR 30k Consular Mandatory
                        </span>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <FormField label="Departure Date" name="departureDate" type="date" required value={travel.departureDate} onChange={(e) => updateTravel({ departureDate: e.target.value })} min={todayYmd} />
                    <FormField label="Return Date" name="returnDate" type="date" required value={travel.returnDate} onChange={(e) => updateTravel({ returnDate: e.target.value })} min={travel.departureDate || todayYmd} />
                    <FormField label="Geographical Destination Zone" name="destination" type="select" required value={travel.destination} onChange={(e) => updateTravel({ destination: e.target.value })} options={destinationOptions} />
                    <FormField label="Trip Purpose / Visa Type" name="tripPurpose" type="select" value={travel.tripPurpose} onChange={(e) => updateTravel({ tripPurpose: e.target.value })} options={tripPurposeOptions} />
                    <FormField label="Departing City / Airport" name="departureCity" value={travel.departureCity} onChange={(e) => updateTravel({ departureCity: e.target.value })} placeholder="e.g. Kuala Lumpur (KUL) / Singapore (SIN)" />
                    <FormField label="Airline & Flight / Booking No" name="airlineFlightNo" value={travel.airlineFlightNo} onChange={(e) => updateTravel({ airlineFlightNo: e.target.value })} placeholder="e.g. MH 004 / SQ 318" />
                    <FormField label="Cover Note No" name="coverNoteNo" value={travel.coverNoteNo} onChange={(e) => updateTravel({ coverNoteNo: e.target.value })} placeholder="e.g. CN-TRV-2026-001" />
                    <FormField label="Payment Frequency / Billing Mode" name="paymentFrequency" type="select" value={travel.paymentFrequency || "Annual"} onChange={(e) => updateTravel({ paymentFrequency: e.target.value })} options={[
                      { value: 'Annual', label: 'Single Trip / Annual Lump Sum' },
                      { value: 'Semi-Annual', label: 'Semi-Annual Split (2-Pay)' },
                      { value: 'Quarterly', label: 'Quarterly Financing (4-Pay)' },
                      { value: 'Monthly', label: 'Monthly Financing (12-Pay)' },
                    ]} />
                  </div>
                </div>
              </SectionCardLocal>
            )}

            {travelStep === 2 && (
              <SectionCardLocal icon={<Users size={14} />} title="Travellers Roster & Passport Particulars" subtitle="Consular authorities require exact name as printed on passport for visa verification">
                <div className="mb-3 flex items-center justify-between" data-field="travellers">
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-muted-foreground">Registered Travellers:</p>
                    <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-medium text-xs">
                      {travel.travellers?.length || 0} Person(s)
                    </span>
                  </div>
                  <Button size="sm" onClick={addTraveller} className="gap-1.5 cursor-pointer">
                    <Plus size={13} /> Add Traveller
                  </Button>
                </div>
                <div className="space-y-4">
                  {(travel.travellers || []).map((m, idx) => {
                    const travAge = calculateAge(m.dob);
                    return (
                      <div key={m.id} className="rounded-lg border border-border bg-card/60 p-4 space-y-3.5 shadow-sm">
                        <div className="flex items-center justify-between border-b border-border pb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground">
                              Traveller {idx + 1}
                            </span>
                            <span className="text-sm font-semibold text-foreground">
                              {m.fullName || `Traveller ${idx + 1}`}
                            </span>
                            {travAge !== null && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                                Age: {travAge} Yrs
                              </span>
                            )}
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground">
                              {m.relationship || (idx === 0 ? "Self (Primary)" : "Companion")}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeTraveller(m.id)}
                            disabled={(travel.travellers || []).length <= 1}
                            className="text-xs text-destructive hover:underline disabled:opacity-30 cursor-pointer border-none bg-transparent"
                          >
                            Remove Traveller
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                          <FormField
                            label="Full Name (As on Passport)"
                            name={`traveller_${idx}_name`}
                            required
                            value={m.fullName}
                            onChange={(e) => updateTraveller(m.id, { fullName: e.target.value })}
                            placeholder="e.g. John Doe"
                          />
                          <FormField
                            label="Relationship"
                            name={`tr_${m.id}_rel`}
                            type="select"
                            value={m.relationship}
                            onChange={(e) => updateTraveller(m.id, { relationship: e.target.value })}
                            options={relationshipOptions}
                          />
                          <FormField
                            label="Date of Birth"
                            name={`traveller_${idx}_dob`}
                            type="date"
                            required
                            value={m.dob}
                            max={m.relationship === 'Self' ? proposerMaxDob : todayYmd}
                            onChange={(e) => updateTraveller(m.id, { dob: e.target.value })}
                            hint={m.relationship === 'Self' ? 'Primary traveller 18+' : 'Children & infants permitted'}
                          />
                          <FormField
                            label="Gender"
                            name={`tr_${m.id}_gender`}
                            type="select"
                            value={m.gender || "Male"}
                            onChange={(e) => updateTraveller(m.id, { gender: e.target.value })}
                            options={[{ value: 'Male', label: 'Male' }, { value: 'Female', label: 'Female' }]}
                          />
                          <FormField
                            label="Passport Number"
                            name={`tr_${m.id}_pass`}
                            value={m.passportNo}
                            onChange={(e) => updateTraveller(m.id, { passportNo: e.target.value })}
                            placeholder="e.g. A12345678"
                          />
                          <FormField
                            label="Passport Expiry Date"
                            name={`tr_${m.id}_pass_exp`}
                            type="date"
                            value={m.passportExpiry || ""}
                            onChange={(e) => updateTraveller(m.id, { passportExpiry: e.target.value })}
                          />
                          <FormField
                            label={getIdFieldLabel(regionCode)}
                            name={`tr_${m.id}_nat_id`}
                            value={m.nationalId || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              const patch = { nationalId: val };
                              const dec = decodeNationalId(val, regionCode);
                              if (dec?.isValid) {
                                if (!m.dob && dec.dob) patch.dob = dec.dob;
                                if (!m.gender && dec.gender) patch.gender = dec.gender;
                              }
                              updateTraveller(m.id, patch);
                            }}
                            placeholder="National ID / NRIC"
                          />
                          <FormField
                            label="Nationality"
                            name={`tr_${m.id}_nat`}
                            value={m.nationality}
                            onChange={(e) => updateTraveller(m.id, { nationality: e.target.value })}
                          />
                        </div>
                        <div className="pt-2 border-t border-border/60">
                          <FormField
                            label="Disclose Pre-Existing Medical Conditions (Requires Underwriter Endorsement)"
                            name={`tr_${m.id}_med`}
                            type="toggle"
                            layout="row"
                            value={Boolean(m.preExistingEmergency)}
                            onChange={(e) => updateTraveller(m.id, { preExistingEmergency: Boolean(e.target.value) })}
                          />

                          {Boolean(m.preExistingEmergency) && (
                            <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-3">
                              <div className="flex items-start gap-2.5 text-xs text-amber-500">
                                <WarningCircle size={17} weight="fill" className="shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-semibold block text-amber-400">Underwriter Endorsement & Medical Disclosure Required</span>
                                  <span className="text-[11px] text-muted-foreground block mt-0.5 leading-relaxed">
                                    All declared pre-existing medical conditions will be submitted to selected underwriting carriers for risk assessment. Underwriters may apply a premium loading, specialized co-payment, or endorsement slip.
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 pt-1 border-t border-amber-500/20">
                                <div className="md:col-span-2">
                                  <FormField
                                    label="Specific Diagnosis & Pre-Existing Medical Conditions"
                                    name={`traveller_${idx}_ped`}
                                    type="textarea"
                                    required
                                    value={m.preExistingDetails || ""}
                                    onChange={(e) => updateTraveller(m.id, { preExistingDetails: e.target.value })}
                                    placeholder="e.g. Hypertension (well-controlled on medication), Type 2 Diabetes, Asthma, Prior Spinal / Cardiac Surgery, etc."
                                  />
                                </div>
                                <FormField
                                  label="Current Prescribed Medications & Dosages"
                                  name={`tr_${m.id}_ped_meds`}
                                  value={m.preExistingMedications || ""}
                                  onChange={(e) => updateTraveller(m.id, { preExistingMedications: e.target.value })}
                                  placeholder="e.g. Amlodipine 5mg daily, Ventolin inhaler PRN"
                                />
                                <FormField
                                  label="Condition Stability & Inpatient History"
                                  name={`tr_${m.id}_ped_stability`}
                                  type="select"
                                  value={m.preExistingStability || "Stable (> 12 Months, No Hospital Admissions)"}
                                  onChange={(e) => updateTraveller(m.id, { preExistingStability: e.target.value })}
                                  options={[
                                    { value: "Stable (> 12 Months, No Hospital Admissions)", label: "Stable (> 12 Months, Routine Maintenance Only)" },
                                    { value: "Stable (6-12 Months)", label: "Stable (6 - 12 Months, Regular GP Follow-ups)" },
                                    { value: "Hospitalized (< 12 Months)", label: "Hospitalized / Inpatient Stay within past 12 Months" },
                                    { value: "Recent Surgery (< 24 Months)", label: "Specialist Surgical Intervention within past 24 Months" },
                                    { value: "Under Investigation", label: "Awaiting Specialist Investigation / Test Results" },
                                  ]}
                                />
                                <div className="md:col-span-2">
                                  <FormField
                                    label="Attending Physician / Hospital & Fit-to-Travel Remarks"
                                    name={`tr_${m.id}_ped_physician`}
                                    value={m.preExistingPhysician || ""}
                                    onChange={(e) => updateTraveller(m.id, { preExistingPhysician: e.target.value })}
                                    placeholder="e.g. Dr. K. Ramanathan (Sunway Medical Centre) - Declared medically fit for international commercial flights"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SectionCardLocal>
            )}

            {travelStep === 3 && (
              <SectionCardLocal icon={<FirstAid size={14} />} title="Overseas Medical & Disruption Limits" subtitle="Configure emergency evacuation, flight delay, baggage loss, and international riders">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField
                    label={`Emergency Medical Hospitalization & Evacuation (${currencySymbol})`}
                    name="medicalCover"
                    type="select"
                    required
                    value={travel.medicalCover}
                    onChange={(e) => updateTravel({ medicalCover: e.target.value })}
                    options={travelMedicalOptions}
                  />
                  <FormField
                    label={`Medical Excess / Deductible (${currencySymbol})`}
                    name="deductible"
                    type="select"
                    value={travel.deductible}
                    onChange={(e) => updateTravel({ deductible: e.target.value })}
                    options={travelDeductibleOptions}
                  />
                  <FormField
                    label={`Emergency Medical Evacuation & Repatriation (${currencySymbol})`}
                    name="emergencyEvacuation"
                    type="number"
                    prefix={currencySymbol}
                    value={travel.emergencyEvacuation || "1000000"}
                    onChange={(e) => updateTravel({ emergencyEvacuation: e.target.value })}
                  />
                  <FormField
                    label={`Trip Cancellation & Curtailment (${currencySymbol})`}
                    name="tripCancellation"
                    type="number"
                    prefix={currencySymbol}
                    value={travel.tripCancellation}
                    onChange={(e) => updateTravel({ tripCancellation: e.target.value })}
                  />
                  <FormField
                    label={`Checked Baggage & Personal Belongings Loss (${currencySymbol})`}
                    name="baggageLoss"
                    type="number"
                    prefix={currencySymbol}
                    value={travel.baggageLoss}
                    onChange={(e) => updateTravel({ baggageLoss: e.target.value })}
                  />
                  <FormField
                    label={`Personal Liability Limit (${currencySymbol})`}
                    name="personalLiability"
                    type="select"
                    value={travel.personalLiability || "250000"}
                    onChange={(e) => updateTravel({ personalLiability: e.target.value })}
                    options={travelLiabilityOptions}
                  />
                  <FormField
                    label="Baggage Delay (> 6 Hours Threshold)"
                    name="baggageDelay"
                    type="toggle"
                    layout="row"
                    value={travel.baggageDelay}
                    onChange={(e) => updateTravel({ baggageDelay: e.target.value })}
                  />
                  <FormField
                    label="Passport Loss & Document Replacement"
                    name="passportLoss"
                    type="toggle"
                    layout="row"
                    value={travel.passportLoss}
                    onChange={(e) => updateTravel({ passportLoss: e.target.value })}
                  />
                  <FormField
                    label="Flight Delay & Missed Connection (> 6 Hours)"
                    name="flightDelay"
                    type="toggle"
                    layout="row"
                    value={travel.flightDelay}
                    onChange={(e) => updateTravel({ flightDelay: e.target.value })}
                  />
                  <FormField
                    label="Adventure Sports & Winter Skiing Rider"
                    name="adventureSportsCover"
                    type="toggle"
                    layout="row"
                    value={travel.adventureSportsCover}
                    onChange={(e) => updateTravel({ adventureSportsCover: e.target.value })}
                  />
                  <FormField
                    label="COVID-19 & Infectious Disease Extension"
                    name="covid19Extension"
                    type="toggle"
                    layout="row"
                    value={travel.covid19Extension}
                    onChange={(e) => updateTravel({ covid19Extension: e.target.value })}
                  />
                  <FormField
                    label={`Rental Vehicle Excess Waiver (${currencySymbol}1,000 - ${currencySymbol}2,500)`}
                    name="rentalCarExcess"
                    type="toggle"
                    layout="row"
                    value={travel.rentalCarExcess}
                    onChange={(e) => updateTravel({ rentalCarExcess: e.target.value })}
                  />
                  <FormField
                    label="Cruise Vacation Disruption & Confinement Rider"
                    name="cruiseCover"
                    type="toggle"
                    layout="row"
                    value={travel.cruiseCover}
                    onChange={(e) => updateTravel({ cruiseCover: e.target.value })}
                  />
                  <FormField
                    label="Home Contents Burglary Protection while Travelling"
                    name="homeBurglaryCover"
                    type="toggle"
                    layout="row"
                    value={travel.homeBurglaryCover}
                    onChange={(e) => updateTravel({ homeBurglaryCover: e.target.value })}
                  />
                </div>
              </SectionCardLocal>
            )}

            {travelStep === 4 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Quotation Review" subtitle="Verify travel policy parameters, traveller particulars, and proceed to carrier rates">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Left Schedule Summary */}
                  <div className="rounded-lg border border-border bg-card p-4 space-y-3.5 lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <p className="text-sm font-semibold text-foreground">Travel Schedule Summary</p>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border/80">
                        {travel.quoteRef || '—'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Trip Type & Purpose</span>
                        <span className="font-semibold text-foreground text-xs">{travel.tripType} • {travel.tripPurpose}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Destination Zone</span>
                        <span className="font-semibold text-foreground text-xs block truncate" title={travel.destination}>{travel.destination}</span>
                        {isSchengen && (
                          <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                            <CheckCircle size={10} weight="fill" /> Schengen €30k Compliant
                          </span>
                        )}
                      </div>
                      <div className="bg-primary/5 p-2.5 rounded border border-primary/20">
                        <span className="text-primary text-[11px] block font-medium">Trip Duration & Window</span>
                        <span className="font-bold text-primary text-sm">{durationDays} Days</span>
                        <span className="text-[11px] text-muted-foreground block">{travel.departureDate} → {travel.returnDate}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Emergency Medical Cover</span>
                        <span className="font-bold text-foreground text-sm">{currencySymbol}{Number(travel.medicalCover || 250000).toLocaleString()}</span>
                        <span className="text-[11px] text-muted-foreground block">Excess: {currencySymbol}{travel.deductible || 0}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Disruption & Baggage Limits</span>
                        <span className="font-semibold text-foreground text-xs">
                          Cancel: {currencySymbol}{Number(travel.tripCancellation || 0).toLocaleString()} | Baggage: {currencySymbol}{Number(travel.baggageLoss || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Covered Travellers Pool</span>
                        <span className="font-semibold text-foreground text-xs flex items-center gap-1.5">
                          <Users size={12} className="text-primary" /> {(travel.travellers || []).length} Person(s) Covered
                        </span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Billing / Payment Mode</span>
                        <span className="font-semibold text-foreground text-xs">{travel.paymentFrequency || "Annual"}</span>
                      </div>
                    </div>

                    {/* Travellers Roster Detailed Breakdown */}
                    {(() => {
                      const activeTravellers = Array.isArray(travel.travellers) ? travel.travellers : [];
                      if (activeTravellers.length === 0) return null;

                      return (
                        <div className="pt-2 border-t border-border space-y-1.5 text-xs">
                          <span className="text-muted-foreground font-medium block">
                            Registered Travellers ({activeTravellers.length}):
                          </span>
                          <div className="space-y-1.5">
                            {activeTravellers.map((m, idx) => {
                              const age = calculateAge(m.dob);
                              return (
                                <div key={m.id || idx} className="rounded border border-border/60 bg-muted/40 p-2.5 space-y-1.5 text-xs">
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-foreground">{m.fullName || `Traveller ${idx + 1}`}</span>
                                        {age !== null && (
                                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-primary/10 text-primary font-medium">
                                            {age} Yrs
                                          </span>
                                        )}
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                                          {m.relationship || (idx === 0 ? "Self" : "Companion")}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-muted-foreground flex flex-wrap gap-3">
                                        {m.passportNo && <span>Passport: <strong className="text-foreground">{m.passportNo}</strong></span>}
                                        {m.nationalId && <span>ID: <strong className="text-foreground">{m.nationalId}</strong></span>}
                                        <span>Nationality: <strong className="text-foreground">{m.nationality || "—"}</strong></span>
                                      </div>
                                    </div>
                                    {m.preExistingEmergency ? (
                                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 font-medium text-[10px] border border-amber-500/20 shrink-0">
                                        Pre-Existing Disclosed
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 font-medium text-[10px] shrink-0">
                                        Standard
                                      </span>
                                    )}
                                  </div>

                                  {Boolean(m.preExistingEmergency && m.preExistingDetails) && (
                                    <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 p-2 rounded border border-amber-500/20 space-y-0.5">
                                      <div className="flex items-center gap-1.5 font-semibold text-amber-500">
                                        <WarningCircle size={13} className="shrink-0" />
                                        <span>Underwriter Endorsement Disclosure:</span>
                                      </div>
                                      <p className="text-[11px] text-foreground/90 pl-4 leading-relaxed">
                                        <strong>Condition:</strong> {m.preExistingDetails}
                                        {m.preExistingMedications ? <span> | <strong>Meds:</strong> {m.preExistingMedications}</span> : null}
                                        {m.preExistingStability ? <span> | <strong>Status:</strong> {m.preExistingStability}</span> : null}
                                        {m.preExistingPhysician ? <span> | <strong>Physician:</strong> {m.preExistingPhysician}</span> : null}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Active Travel Riders & Extensions */}
                    <div className="pt-2 border-t border-border space-y-1.5 text-xs">
                      <span className="text-muted-foreground font-medium block">Included Travel Protections & Riders:</span>
                      <div className="flex flex-wrap gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${travel.baggageDelay ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30" : "bg-muted/40 text-muted-foreground border-border opacity-50"}`}>
                          ✓ Baggage Delay ({">"}6h)
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${travel.flightDelay ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30" : "bg-muted/40 text-muted-foreground border-border opacity-50"}`}>
                          ✓ Flight Delay ({">"}6h)
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${travel.passportLoss ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30" : "bg-muted/40 text-muted-foreground border-border opacity-50"}`}>
                          ✓ Passport Loss
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${travel.personalLiability ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30" : "bg-muted/40 text-muted-foreground border-border opacity-50"}`}>
                          ✓ Personal Liability ({currencySymbol}{Number(travel.personalLiability || 250000).toLocaleString()})
                        </span>
                        {travel.adventureSportsCover && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium border bg-primary/10 text-primary border-primary/30">
                            ✓ Adventure Sports & Winter Skiing
                          </span>
                        )}
                        {travel.covid19Extension && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium border bg-emerald-500/10 text-emerald-500 border-emerald-500/30">
                            ✓ COVID-19 Extension
                          </span>
                        )}
                        {travel.rentalCarExcess && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium border bg-primary/10 text-primary border-primary/30">
                            ✓ Rental Car Excess
                          </span>
                        )}
                        {travel.cruiseCover && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium border bg-primary/10 text-primary border-primary/30">
                            ✓ Cruise Cover
                          </span>
                        )}
                        {travel.homeBurglaryCover && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium border bg-primary/10 text-primary border-primary/30">
                            ✓ Home Burglary Protection
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Selected Underwriting Carriers - Clean Flex Block */}
                    {(() => {
                      const activeCarriers = (travel.carriers || []).filter((c) => c.enabled);
                      return (
                        <div className="pt-2.5 border-t border-border mt-2 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                              <Shield size={13} className="text-primary" />
                              Selected Underwriting Carriers
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-primary/10 text-primary font-medium border border-primary/20">
                              {activeCarriers.length} Carriers Active
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {activeCarriers.length > 0 ? (
                              activeCarriers.map((c) => (
                                <span
                                  key={c.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-muted/60 text-foreground text-xs font-medium border border-border shadow-xs"
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  {c.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-muted-foreground italic">No carriers selected</span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Right Underwriting Checklist */}
                  <div className="rounded-lg border border-border bg-card p-4 space-y-3 lg:col-span-5 h-fit">
                    <p className="text-sm font-semibold text-foreground border-b border-border pb-1.5">
                      Consular & Visa Compliance
                    </p>
                    {travelIssues.length === 0 ? (
                      <div className="rounded-lg bg-emerald-500/10 p-3.5 text-xs text-emerald-500 font-medium border border-emerald-500/20 space-y-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle size={18} weight="fill" className="shrink-0" />
                          <span className="font-semibold text-emerald-400">All Travel Parameters Complete</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          All traveller identities, passport particulars, and international emergency medical limits meet visa consular clearance standards. Ready for carrier rate comparison.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground font-medium">Please resolve the following before comparing carrier rates:</p>
                        {travelIssues.map((it, i) => (
                          <div key={i} className="flex items-center justify-between rounded bg-destructive/10 px-3 py-2 text-xs text-destructive border border-destructive/20">
                            <span>• {it.message}</span>
                            <button
                              type="button"
                              onClick={() => jumpToField(setTravelStep, it.step, it.field)}
                              className="font-bold underline cursor-pointer border-none bg-transparent text-primary hover:text-primary/80 shrink-0 ml-2 text-xs flex items-center gap-1"
                            >
                              Fix this →
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </SectionCardLocal>
            )}
          </div>

          <StepFooterLocal
            steps={TRAVEL_STEPS}
            stepIndex={travelStep}
            onBack={travelBack}
            onNext={travelStep === TRAVEL_STEPS.length - 1 ? travelSubmit : travelNext}
            onSave={travelSaveDraft}
            draftSaved={travelDraftSaved}
            hasErrors={travelIssues.length > 0}
          />
        </div>
      </div>
    );
  }

  // ── Render 4: Life / Term Insurance ────────────────────────────────────────
  if (isLifeTerm) {
    const lifeIssues = validateLifeTerm();
    const lifePresets = isIndia
      ? ["5000000", "10000000", "20000000", "30000000", "50000000"]
      : isMalaysia
      ? ["250000", "500000", "1000000", "2000000", "3000000"]
      : ["250000", "500000", "1000000", "2000000", "5000000"];
    const assuredAge = calculateAge(lifeTerm.dob);
    const lifeNomineeRelOptions = getLifeBeneficiaryRelationshipOptions();

    return (
      <div className="flex h-full overflow-hidden bg-background">
        <ClientSidebarLocal client={client} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((p) => !p)} onBack={handleBack} backLabel={backLabel} />
        <div className="flex flex-1 flex-col overflow-hidden">
          <StepBarLocal steps={LIFE_STEPS} stepIndex={lifeStep} onSelect={setLifeStep} issues={lifeIssues} isRestored={Boolean(policyDraft?.restoredDraftId || policyDraft?._restoredAt)} />

          <div className="overflow-y-auto flex-1 px-5 py-4 pb-6">
            {lifeStep === 0 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Setup & Life Insurers" subtitle="Configure life policy quote reference and insurer panel">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField label="Quote Reference #" name="quoteRef" value={lifeTerm.quoteRef} onChange={(e) => updateLifeTerm({ quoteRef: e.target.value, quoteRefAutoSeeded: false })} />
                  <FormField label="New / Renewal" name="newOrRenewal" type="select" value={lifeTerm.newOrRenewal} onChange={(e) => updateLifeTerm({ newOrRenewal: e.target.value })} options={[{ value: 'New', label: 'New Business' }, { value: 'Renewal', label: 'Renewal' }]} />
                  <FormField label="Internal Notes" name="internalNotes" type="textarea" value={lifeTerm.internalNotes} onChange={(e) => updateLifeTerm({ internalNotes: e.target.value })} />
                  <CarrierPicker value={lifeTerm.carriers} onChange={(carriers) => updateLifeTerm({ carriers })} policyType="Life / Term" regionCode={regionCode} />
                </div>
              </SectionCardLocal>
            )}

            {lifeStep === 1 && (
              <SectionCardLocal icon={<Calendar size={14} />} title="Quote Duration & Payment Mechanics" subtitle="Configure term duration, limited payment tenure, and payment modes">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FormField label="Effective Date" name="effectiveDate" type="date" required value={lifeTerm.effectiveDate} onChange={(e) => updateLifeTerm({ effectiveDate: e.target.value })} min={todayYmd} />
                  <FormField label="Policy Term (Years)" name="policyTerm" type="select" required value={lifeTerm.policyTerm} onChange={(e) => updateLifeTerm({ policyTerm: e.target.value })} options={[{ value: '10 Years', label: '10 Years' }, { value: '15 Years', label: '15 Years' }, { value: '20 Years', label: '20 Years' }, { value: '25 Years', label: '25 Years' }, { value: '30 Years', label: '30 Years' }, { value: '35 Years', label: '35 Years' }, { value: '40 Years', label: '40 Years' }, { value: 'Cover till Age 75', label: 'Cover till Age 75' }, { value: 'Cover till Age 85', label: 'Cover till Age 85' }, { value: 'Whole Life (Age 100)', label: 'Whole Life (Age 100)' }]} />
                  <FormField label="Premium Payment Term" name="premiumPayingTerm" type="select" value={lifeTerm.premiumPayingTerm} onChange={(e) => updateLifeTerm({ premiumPayingTerm: e.target.value })} options={[{ value: 'Regular Pay (Throughout Policy Term)', label: 'Regular Pay (Throughout Term)' }, { value: 'Limited Pay: 5 Years', label: 'Limited Pay: 5 Years' }, { value: 'Limited Pay: 10 Years', label: 'Limited Pay: 10 Years' }, { value: 'Limited Pay: 12 Years', label: 'Limited Pay: 12 Years' }, { value: 'Pay till Age 60', label: 'Pay till Age 60' }, { value: 'Single Pay', label: 'Single Pay' }]} />
                  <FormField label="Premium Payment Frequency" name="paymentFrequency" type="select" value={lifeTerm.paymentFrequency} onChange={(e) => updateLifeTerm({ paymentFrequency: e.target.value })} options={[{ value: 'Annual', label: 'Annual (1 Pay/Year)' }, { value: 'Semi-Annual', label: 'Semi-Annual (2 Pays/Year)' }, { value: 'Quarterly', label: 'Quarterly (4 Pays/Year)' }, { value: 'Monthly', label: 'Monthly Auto-Debit (12 Pays/Year)' }]} />
                  <FormField label="Cover Note No" name="coverNoteNo" value={lifeTerm.coverNoteNo} onChange={(e) => updateLifeTerm({ coverNoteNo: e.target.value })} />
                  <FormField label="Prior Insurer" name="priorInsurer" value={lifeTerm.priorInsurer} onChange={(e) => updateLifeTerm({ priorInsurer: e.target.value })} />
                </div>
              </SectionCardLocal>
            )}

            {lifeStep === 2 && (
              <SectionCardLocal icon={<User size={14} />} title="Life Assured Underwriting Profile" subtitle="Tobacco consumption, annual income, and lifestyle underwriting">
                <div className="space-y-3">
                  {lifeTerm.smoker && (
                    <div className="flex items-center gap-2 rounded bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-500 border border-amber-500/20">
                      <WarningCircle size={15} /> Smoker status active: Premium will reflect statutory 40–70% tobacco underwriting surcharge.
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <FormField label="Full Name of Life Assured" name="fullName" required value={lifeTerm.fullName} onChange={(e) => updateLifeTerm({ fullName: e.target.value })} />
                    <FormField label={assuredAge !== null ? `Date of Birth (Age: ${assuredAge} Yrs)` : "Date of Birth"} name="dob" type="date" required value={lifeTerm.dob} onChange={(e) => updateLifeTerm({ dob: e.target.value })} />
                    <FormField label="Gender" name="gender" type="select" value={lifeTerm.gender} onChange={(e) => updateLifeTerm({ gender: e.target.value })} options={GENDER_OPTIONS} />
                    <FormField label={getIdFieldLabel(regionCode)} name="idNo" required value={lifeTerm.idNo} onChange={(e) => updateLifeTerm({ idNo: e.target.value })} />
                    <FormField label="Occupation / Industry" name="occupation" type="select" value={lifeTerm.occupation} onChange={(e) => updateLifeTerm({ occupation: e.target.value })} options={[{ value: 'Salaried Professional', label: 'Salaried Professional' }, { value: 'Self-Employed / Business', label: 'Self-Employed / Business' }, { value: 'Doctor / Medical Professional', label: 'Doctor / Medical Professional' }, { value: 'Armed Forces / Security', label: 'Armed Forces / Security' }]} />
                    <FormField label={`Gross Annual Income (${currencySymbol})`} name="annualIncome" type="number" prefix={currencySymbol} value={lifeTerm.annualIncome} onChange={(e) => updateLifeTerm({ annualIncome: e.target.value })} placeholder="Used for underwriting financial capacity" />
                    <FormField label="Educational Qualification" name="education" type="select" value={lifeTerm.education} onChange={(e) => updateLifeTerm({ education: e.target.value })} options={[{ value: 'Graduate / Post-Graduate', label: 'Graduate / Post-Graduate' }, { value: '12th Standard / Diploma', label: '12th Standard / Diploma' }, { value: 'Below 12th', label: 'Below 12th' }]} />
                    <FormField label="Tobacco / Nicotine in Past 36 Months" name="smoker" type="toggle" layout="row" value={lifeTerm.smoker} onChange={(e) => updateLifeTerm({ smoker: e.target.value })} />
                    <FormField label="Alcohol Consumption Frequency" name="alcohol" type="select" value={lifeTerm.alcohol} onChange={(e) => updateLifeTerm({ alcohol: e.target.value })} options={[{ value: 'Non-drinker', label: 'Non-drinker' }, { value: 'Occasional / Social', label: 'Occasional / Social' }, { value: 'Regular', label: 'Regular' }]} />
                    <FormField label={`Existing Life Cover with Other Insurers (${currencySymbol})`} name="existingLifeCover" type="number" prefix={currencySymbol} value={lifeTerm.existingLifeCover} onChange={(e) => updateLifeTerm({ existingLifeCover: e.target.value })} />
                  </div>
                </div>
              </SectionCardLocal>
            )}

            {lifeStep === 3 && (
              <SectionCardLocal icon={<Sparkle size={14} />} title="Sum Assured, Living Riders, & Nominee Roster" subtitle="Configure life sum assured, living benefit riders, and multi-nominee statutory beneficiaries">
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Quick Select Life Cover ({currencySymbol})</label>
                    <div className="flex flex-wrap gap-2">
                      {lifePresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateLifeTerm({ sumAssured: preset })}
                          className={`rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${lifeTerm.sumAssured === preset ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
                        >
                          {formatCurrency(preset, getCurrencyForRegion(regionCode))}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <FormField label={`Sum Assured / Life Cover (${currencySymbol})`} name="sumAssured" type="number" prefix={currencySymbol} required value={lifeTerm.sumAssured} onChange={(e) => updateLifeTerm({ sumAssured: e.target.value })} />
                    <FormField label="Plan Category" name="planType" type="select" value={lifeTerm.planType} onChange={(e) => updateLifeTerm({ planType: e.target.value })} options={[{ value: 'Pure Term Life (Protection Only)', label: 'Pure Term Life (Protection Only)' }, { value: 'Term with Return of Premium (TROP)', label: 'Term with Return of Premium (TROP)' }, { value: 'Whole Life Cover (to Age 99/100)', label: 'Whole Life Cover (to Age 99/100)' }, { value: 'Guaranteed Savings / Endowment', label: 'Guaranteed Savings / Endowment' }, { value: 'Unit-Linked Investment Plan (ULIP)', label: 'Unit-Linked Investment Plan (ULIP)' }]} />
                    <FormField label="Comprehensive Critical Illness Rider (64 Conditions)" name="criticalIllnessRider" type="toggle" layout="row" value={lifeTerm.criticalIllnessRider} onChange={(e) => updateLifeTerm({ criticalIllnessRider: e.target.value })} />
                    <FormField label="Accidental Death & Disability Benefit (ADDB)" name="accidentalDeathBenefit" type="toggle" layout="row" value={lifeTerm.accidentalDeathBenefit} onChange={(e) => updateLifeTerm({ accidentalDeathBenefit: e.target.value })} />
                    <FormField label="Waiver of Premium on Disability / Illness" name="waiverOfPremium" type="toggle" layout="row" value={lifeTerm.waiverOfPremium} onChange={(e) => updateLifeTerm({ waiverOfPremium: e.target.value })} />
                    <FormField label="Terminal Illness 100% Accelerated Payout" name="terminalIllnessCover" type="toggle" layout="row" value={lifeTerm.terminalIllnessCover} onChange={(e) => updateLifeTerm({ terminalIllnessCover: e.target.value })} />
                  </div>

                  {/* Multi-Nominee Beneficiary Roster */}
                  <div className="rounded-lg border border-border bg-card/60 p-4 space-y-3" data-field="life_nominee_total_share">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-2.5">
                      <div>
                        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <Users size={14} className="text-primary" />
                          Designated Statutory Nominees & Beneficiary Roster
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {isMalaysia
                            ? "Financial Services Act 2013 (Schedule 10 Trust / Non-Trust Nominee Allocation)"
                            : isSingapore
                            ? "Singapore Insurance Act (Section 49L/49M Trust / Revocable Nominee Designation)"
                            : isIndia
                            ? "Insurance Act 1938 (Section 39 Statutory Nominee Designation for Life Cover)"
                            : "Designate primary and contingent beneficiaries with percentage share allocation"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Live Total Share Counter */}
                        {(() => {
                          const activeList = Array.isArray(lifeTerm.nominees) ? lifeTerm.nominees : [];
                          const total = activeList.reduce((sum, n) => sum + (parseFloat(n.share) || 0), 0);
                          const isBalanced = Math.round(total) === 100;
                          return (
                            <span className={`text-[11px] font-semibold px-2.5 py-1 rounded border flex items-center gap-1 ${
                              isBalanced
                                ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                                : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                            }`}>
                              {isBalanced ? <Check size={12} weight="bold" /> : <Warning size={12} weight="bold" />}
                              Total Share: {total}% {isBalanced ? "(Balanced)" : "(Must be 100%)"}
                            </span>
                          );
                        })()}

                        {Array.isArray(lifeTerm.nominees) && lifeTerm.nominees.length > 1 && (
                          <button
                            type="button"
                            onClick={splitLifeNomineeSharesEqually}
                            className="text-[11px] font-medium px-2 py-1 rounded border border-border bg-muted/60 text-foreground hover:bg-muted transition-colors cursor-pointer"
                            title="Evenly distribute 100% share allocation across all nominees"
                          >
                            Split Equally
                          </button>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={addLifeNominee}
                          className="h-7 text-xs gap-1 border-primary/40 text-primary hover:bg-primary/10 cursor-pointer"
                        >
                          <Plus size={12} weight="bold" />
                          Add Nominee
                        </Button>
                      </div>
                    </div>

                    {/* Nominees List */}
                    <div className="space-y-3 pt-1">
                      {(Array.isArray(lifeTerm.nominees) && lifeTerm.nominees.length > 0 ? lifeTerm.nominees : [blankNominee("100")]).map((nom, nIdx) => {
                        const isChild = nom.relationship === "Son" || nom.relationship === "Daughter";
                        return (
                          <div key={nom.id || nIdx} className="rounded border border-border/80 bg-background/50 p-3 space-y-2.5 relative">
                            <div className="flex items-center justify-between border-b border-border/40 pb-1.5">
                              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                <span className="h-4 w-4 rounded-full bg-primary/20 text-primary text-[10px] flex items-center justify-center font-bold">
                                  {nIdx + 1}
                                </span>
                                {nIdx === 0 ? "Primary Nominee" : `Co-Nominee #${nIdx + 1}`}
                              </span>
                              {lifeTerm.nominees?.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeLifeNominee(nom.id)}
                                  className="text-[11px] text-destructive hover:underline flex items-center gap-1 cursor-pointer border-none bg-transparent"
                                >
                                  <X size={12} /> Remove
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                              <FormField
                                label="Nominee Legal Name"
                                required
                                name={`life_nominee_${nIdx}_name`}
                                value={nom.name}
                                onChange={(e) => updateLifeNominee(nom.id, { name: e.target.value })}
                                placeholder="Full legal name as per NRIC / ID"
                              />
                              <FormField
                                label={getIdFieldLabel(regionCode)}
                                name={`life_nominee_${nom.id}_id`}
                                value={nom.idNo}
                                onChange={(e) => updateLifeNominee(nom.id, { idNo: e.target.value })}
                                placeholder={regionCode === "MY" ? "e.g. 981104-75-6515" : "NRIC / ID Number"}
                              />
                              <FormField
                                label="Relationship"
                                required
                                name={`life_nominee_${nom.id}_rel`}
                                type="select"
                                value={nom.relationship || "Spouse"}
                                onChange={(e) => updateLifeNominee(nom.id, { relationship: e.target.value })}
                                options={lifeNomineeRelOptions}
                              />
                              <FormField
                                label="Share Allocation (%)"
                                required
                                name={`life_nominee_${nIdx}_share`}
                                type="number"
                                suffix="%"
                                value={nom.share}
                                onChange={(e) => updateLifeNominee(nom.id, { share: e.target.value })}
                                placeholder="100"
                              />
                              <FormField
                                label="Trustee / Appointee (If minor)"
                                name={`life_nominee_${nom.id}_appointee`}
                                value={nom.appointeeName}
                                onChange={(e) => updateLifeNominee(nom.id, { appointeeName: e.target.value })}
                                placeholder={isChild ? "Mandatory for minors under 18" : "Name of adult guardian"}
                                hint={isChild ? "Minor nominee requires adult trustee under trust law" : undefined}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </SectionCardLocal>
            )}

            {lifeStep === 4 && (
              <SectionCardLocal icon={<Shield size={14} />} title="Quotation Review & Underwriting Summary" subtitle="Verify Life Term schedule, active living riders, nominee allocations, and compare carrier rates">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="rounded-lg border border-border bg-card p-4 space-y-3.5 lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <p className="text-sm font-semibold text-foreground">Life Schedule Summary</p>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border/80">
                        {lifeTerm.quoteRef || '—'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Plan Category</span>
                        <span className="font-semibold text-foreground text-xs">{lifeTerm.planType}</span>
                      </div>
                      <div className="bg-primary/5 p-2.5 rounded border border-primary/20">
                        <span className="text-primary text-[11px] block font-medium">Sum Assured / Life Cover</span>
                        <span className="font-bold text-primary text-sm">{formatCurrency(lifeTerm.sumAssured, getCurrencyForRegion(regionCode))}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Policy Term</span>
                        <span className="font-semibold text-foreground text-xs">{lifeTerm.policyTerm}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Payment Term & Frequency</span>
                        <span className="font-semibold text-foreground text-xs">{lifeTerm.paymentFrequency} ({lifeTerm.premiumPayingTerm})</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Gross Annual Income</span>
                        <span className="font-semibold text-foreground text-xs">{formatCurrency(lifeTerm.annualIncome, getCurrencyForRegion(regionCode))}</span>
                      </div>
                      <div className="bg-muted/30 p-2.5 rounded border border-border/50">
                        <span className="text-muted-foreground text-[11px] block">Effective Start Date</span>
                        <span className="font-semibold text-foreground text-xs">{lifeTerm.effectiveDate ? formatDisplayDate(lifeTerm.effectiveDate) : '—'}</span>
                      </div>
                    </div>

                    {/* Insured Profile & Tobacco Loading */}
                    <div className="p-2.5 rounded border border-border/60 bg-muted/20 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-muted-foreground text-[11px] block">Life Assured</span>
                        <span className="font-semibold text-foreground">
                          {lifeTerm.fullName || '—'} {assuredAge !== null ? `(${assuredAge} Yrs)` : ''} • {lifeTerm.gender}
                        </span>
                        <span className="text-muted-foreground text-[11px] block mt-0.5">
                          ID: {lifeTerm.idNo || '—'} • {lifeTerm.occupation}
                        </span>
                      </div>
                      <div className="sm:text-right shrink-0">
                        <span className="text-muted-foreground text-[11px] block">Underwriting Risk Rating</span>
                        <span className={`px-2 py-0.5 rounded font-medium text-[11px] inline-block ${
                          lifeTerm.smoker ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                        }`}>
                          {lifeTerm.smoker ? "Smoker (Statutory Loading)" : "Standard Non-Smoker"}
                        </span>
                      </div>
                    </div>

                    {/* Active Living Riders & Benefits Cloud */}
                    <div className="pt-2 border-t border-border space-y-1.5">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Sparkle size={13} className="text-primary" />
                        Active Living Riders & Endorsements
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {lifeTerm.criticalIllnessRider && (
                          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium">
                            <Check size={11} weight="bold" /> Critical Illness Rider (64 Conditions)
                          </span>
                        )}
                        {lifeTerm.accidentalDeathBenefit && (
                          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium">
                            <Check size={11} weight="bold" /> Accidental Death & Disability (ADDB)
                          </span>
                        )}
                        {lifeTerm.waiverOfPremium && (
                          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium">
                            <Check size={11} weight="bold" /> Waiver of Premium on Disability
                          </span>
                        )}
                        {lifeTerm.terminalIllnessCover && (
                          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium">
                            <Check size={11} weight="bold" /> 100% Terminal Illness Accelerated Payout
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Nominees Summary */}
                    {(() => {
                      const activeNominees = (Array.isArray(lifeTerm.nominees) && lifeTerm.nominees.length > 0)
                        ? lifeTerm.nominees.filter((n) => n.name || n.idNo)
                        : (lifeTerm.nomineeName ? [{ name: lifeTerm.nomineeName, idNo: lifeTerm.nomineeId, relationship: lifeTerm.nomineeRel || 'Spouse', share: lifeTerm.nomineeShare || '100', appointeeName: lifeTerm.appointeeName }] : []);

                      if (activeNominees.length === 0) return null;

                      return (
                        <div className="pt-2 border-t border-border space-y-1.5 text-xs">
                          <span className="text-muted-foreground font-medium block">
                            Designated Beneficiaries / Nominees ({activeNominees.length}):
                          </span>
                          <div className="space-y-1">
                            {activeNominees.map((n, idx) => (
                              <div key={idx} className="flex items-center justify-between bg-muted/40 px-2.5 py-1.5 rounded border border-border/60">
                                <div>
                                  <span className="font-medium text-foreground">
                                    {n.name || 'Unnamed'} <span className="text-muted-foreground">({n.relationship || 'Spouse'})</span>
                                  </span>
                                  {n.idNo && <span className="text-[10px] text-muted-foreground block">ID: {n.idNo}</span>}
                                  {n.appointeeName && <span className="text-[10px] text-amber-500 block">Trustee: {n.appointeeName}</span>}
                                </div>
                                <span className="font-semibold text-primary px-2 py-0.5 rounded bg-primary/10 text-[11px]">
                                  {n.share || 100}% Share
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Selected Underwriting Carriers */}
                    {(() => {
                      const activeCarriers = (lifeTerm.carriers || []).filter((c) => c.enabled);
                      return (
                        <div className="pt-2.5 border-t border-border mt-2 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                              <Shield size={13} className="text-primary" />
                              Selected Underwriting Carriers
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                              {activeCarriers.length} Carriers Active
                            </span>
                          </div>
                          {activeCarriers.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {activeCarriers.map((c) => (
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
                            <p className="text-xs text-muted-foreground italic">No carriers selected in Step 0</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="rounded-lg border border-border bg-card p-4 space-y-3 lg:col-span-5">
                    <p className="text-sm font-semibold text-foreground border-b border-border pb-1.5">Underwriting Readiness</p>
                    {lifeIssues.length === 0 ? (
                      <div className="flex items-center gap-2 rounded bg-emerald-500/10 p-3 text-xs text-emerald-500 font-medium border border-emerald-500/20">
                        <CheckCircle size={16} weight="fill" />
                        <span>All statutory Life / Term underwriting parameters are verified. Ready to fetch live quotes.</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {lifeIssues.map((it, i) => (
                          <div key={i} className="flex items-center justify-between rounded bg-destructive/10 px-3 py-2 text-xs text-destructive border border-destructive/20">
                            <span>• {it.message}</span>
                            <button
                              type="button"
                              onClick={() => jumpToField(setLifeStep, it.step, it.field)}
                              className="font-bold underline cursor-pointer border-none bg-transparent text-primary hover:text-primary/80 shrink-0 ml-2 text-xs flex items-center gap-1"
                            >
                              Fix this →
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </SectionCardLocal>
            )}
          </div>

          <StepFooterLocal
            steps={LIFE_STEPS}
            stepIndex={lifeStep}
            onBack={lifeBack}
            onNext={lifeStep === LIFE_STEPS.length - 1 ? lifeSubmit : lifeNext}
            onSave={lifeSaveDraft}
            draftSaved={lifeDraftSaved}
            hasErrors={lifeIssues.length > 0}
          />
        </div>
      </div>
    );
  }

  // ── Render 5: Generic Fallback Policy Types ────────────────────────────────
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <Card>
        <CardHeader>
          <CardTitle>{policyType ? `${policyType} Quote` : "Policy Quote Wizard"}</CardTitle>
          <CardDescription>
            {prefillBannerClient ? `Client: ${prefillBannerClient}` : "Configure underwriting parameters and compare carrier rates"}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {prefillBannerClient && (
            <div className="rounded-md border border-border bg-primary/10 px-3 py-2 text-xs text-muted-foreground">
              Fields pre-filled from {prefillBannerClient}&apos;s profile. You can edit if needed.
            </div>
          )}

          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span className={currentStep >= 1 ? "text-foreground" : ""}>Step 1</span>
            <span>/</span>
            <span className={currentStep >= 2 ? "text-foreground" : ""}>Step 2</span>
            <span>/</span>
            <span className={currentStep >= 3 ? "text-foreground" : ""}>Step 3</span>
          </div>

          {currentStep === 1 && (
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-border px-4 py-3">
                <CardTitle className="text-sm font-semibold">Setup & Carriers</CardTitle>
                <CardDescription className="text-xs">
                  Select carriers before submitting so Quote Results can show live quotes.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <CarrierPicker
                  value={formValues.carriers || []}
                  onChange={(carriers) => setFormValues((prev) => ({ ...prev, carriers }))}
                  policyType={normalizedPolicyType}
                  regionCode={regionCode}
                />
              </CardContent>
            </Card>
          )}

          {currentStep === 2 && (
            <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
              Customer and risk details step.
            </div>
          )}

          {currentStep === 3 && (
            <div className="space-y-4">
              {fields.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border bg-card p-4 text-sm text-muted-foreground">
                  No field configuration found for this policy type.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {fields.map((field) => (
                    <FormField
                      key={field.name}
                      label={field.label}
                      name={field.name}
                      type={field.type}
                      required={field.required}
                      value={formValues[field.name]}
                      onChange={(e) => setFormValues((p) => ({ ...p, [field.name]: e.target.value }))}
                      prefix={field.prefix}
                      suffix={field.suffix}
                      layout={field.layout}
                      options={(field.options || []).map((option) => ({ value: option, label: option }))}
                    />
                  ))}
                  <CustomFieldsRenderer
                    section="coverage"
                    appliesTo="generic"
                    values={formValues.customFields || formValues}
                    onChange={(k, v) => setFormValues((prev) => ({
                      ...prev,
                      customFields: { ...(prev.customFields || {}), [k]: v },
                      [k]: v,
                    }))}
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="outline" onClick={() => setCurrentStep((prev) => Math.max(prev - 1, 1))} disabled={currentStep === 1}>
              Back
            </Button>
            <Button type="button" onClick={() => (currentStep < 3 ? setCurrentStep((p) => p + 1) : finalizeSubmission(formValues, currentStep))}>
              {currentStep < 3 ? "Continue" : "Submit Quote"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {showTransactionTypeModal && (
        <TransactionTypeModal
          value={pendingTransactionType}
          onConfirm={(t) => {
            setShowTransactionTypeModal(false);
            finalizeSubmission(formValues, currentStep, t);
          }}
          onClose={() => setShowTransactionTypeModal(false)}
        />
      )}
    </div>
  );
}
