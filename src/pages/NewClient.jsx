// src/pages/NewClient.jsx — PelSure
import { useEffect, useMemo, useRef, useState, Children } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Buildings,
  Car,
  CaretDown,
  CaretRight,
  Check,
  CheckCircle,
  FloppyDisk,
  House,
  IdentificationCard,
  MapPin,
  Phone,
  Trash,
  UploadSimple,
  User,
  Users,
  Sparkle,
  Star,
  ShieldCheck,
  ArrowsClockwise,
  WarningCircle,
} from "@phosphor-icons/react";
import { fetchCorporateRegistry, fetchUsCensusGeocode } from "../lib/registryConnectors/index.js";
import { showToast } from "../utils/showToast";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { dbInsertHumanCorrections } from "../db/queries";
import { REGION_PRESETS as SHARED_REGION_PRESETS } from "../config/regionPresets.js";
import { useCurrency } from "../hooks/useCurrency";
import DateField from "../components/ui/DateField";
import { validateFields, isValid, scrollToFirstError } from "../utils/validate";
import { FieldError } from "../components/FieldError";
import { QuoteTypeModal } from "../components/ui/QuoteTypeModal";
import { normalizeQuoteSeed } from "../lib/quoteSeed.js";
import FormField from "../components/shared/FormField";
import {
  getSocialFundLabel,
  getSocialFundHint,
  getSocialFundMaxLength,
  getSocialFundPlaceholder,
  getAnnualRevenueLabel,
  getJobTitleLabel,
  getPreferredInsurerPlaceholder,
  getCurrentInsurerPlaceholder,
  getReferralLabel,
  getReferralHint,
  getNationalityPlaceholder,
  getDefaultNationality,
  getNamePlaceholder,
  getStateProvinceLabel,
  getPostalCodeLabel,
  getPostalCodePlaceholder,
  getPostalCodeHint,
  getPostalCodeMaxLength,
  getAddressPlaceholder,
  getBusinessIdLabel,
  getBusinessIdPlaceholder,
  getBusinessIdHint,
  getBusinessIdMaxLength,
  getTaxRegLabel,
  getTaxRegPlaceholder,
  getTaxRegHint,
  getTaxRegMaxLength,
  getPersonalIdHint,
  getPersonalIdMaxLength,
} from "../config/quoteFieldHelper.js";
import CustomFieldsRenderer from "../components/shared/CustomFieldsRenderer";
import {
  validateIdNumber,
  validateRegionalPhone,
  validateEmailAddress,
  validatePostalCode,
  validateLegalName,
  validateNationality,
  validateOccupation,
  validateSocialFundNo,
  validateAddressLine,
  validateIncome,
  validateWebsiteUrl,
  validateDesignation,
  validateInsurerName,
  validateEmployeeCount,
  validateBusinessRegistration,
  validateTaxRegistrationNo,
  isGibberishOrMash,
  REGIONAL_PHONE_RULES
} from "../lib/validation/regionalRules.js";
import {
  extractIdentityMetadata,
  verifyIdentityCrossMatch,
  normalizeDateToYmd,
  normalizeGender
} from "../lib/validation/idExtractors.js";
import { applyInputMask, normalizePastedInput } from "../lib/validation/masks.js";
import { resolvePostalMetadata } from "../lib/validation/postalResolver.js";
import { checkDuplicateClient } from "../lib/validation/duplicateRadar.js";
import { isValidYmd, extractYmd } from "../components/ui/DateField.jsx";

// ─── Region presets ────────────────────────────────────────────────────────────
const REGION_PRESETS = Object.fromEntries(
  Object.entries(SHARED_REGION_PRESETS).map(([code, preset]) => [
    code,
    {
      ...preset,
      code,
      country: preset.name,
      businessTypes: preset.entityTypes,
      regions: preset.states,
    },
  ])
);

function resolvePreset(settings = {}) {
  const code = settings.regionCode || settings.countryCode || "GLOBAL";
  if (code && REGION_PRESETS[code]) return REGION_PRESETS[code];
  return REGION_PRESETS.GLOBAL;
}

function blankForm(preset) {
  return {
    profilePhoto: "",
    documents: [],
    fullName: "", firstName: "", lastName: "",
    dob: "", gender: "", nationality: getDefaultNationality(preset?.code || "MY"), maritalStatus: "",
    idType: preset.idTypes?.personal?.[0] || "", idNumber: "",
    cpfEpfNo: "",
    occupation: "", income: "", incomeSource: "",
    businessName: "", registeredName: "",
    businessType: preset.entityTypes?.[0] || "",
    industry: "", registrationNumber: "", incorporationDate: "",
    taxId: "", turnover: "", employees: "",
    contactPerson: "", designation: "", website: "",
    email: "", altEmail: "",
    phone: preset.phoneCode ? `${preset.phoneCode}` : "",
    altPhone: "", whatsapp: "", preferredContactMethod: "",
    countryCode: preset.code,
    country: preset.code === "GLOBAL" ? "" : preset.country,
    stateProvince: "", city: "", postalCode: "",
    addressLine1: "", addressLine2: "",
    tags: "", notes: "", insurer: "",
    preferredInsurer: "",
    currentInsurer: "",
    referredBy: "",
    sstRegNo: "",
  };
}

const MARITAL_STATUS_OPTIONS = ["Single", "Married", "Divorced", "Widowed"];
const EMIRATES_OPTIONS = ["Abu Dhabi", "Dubai", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"];
const US_LICENSE_STATES = ["Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut","Delaware","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa","Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan","Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire","New Jersey","New Mexico","New York","North Carolina","North Dakota","Ohio","Oklahoma","Oregon","Pennsylvania","Rhode Island","South Carolina","South Dakota","Tennessee","Texas","Utah","Vermont","Virginia","Washington","West Virginia","Wisconsin","Wyoming","D.C."];
const PERSONAL_ID_DUPLICATE_FIELDS = new Set([
  "nationality",
  "maritalStatus",
  "ssn",
  "driversLicense",
  "driversLicenseState",
  "nin",
  "aadhaar",
  "pan",
  "finNumber",
  "emiratesId",
  "philsysId",
  "sssNo",
]);

function getExtraFieldMeta(field, preset) {
  const code = preset?.code || preset?.countryCode || "GLOBAL";
  switch (field) {
    case "nationality": return { label: "Nationality", type: "text", placeholder: "Nationality" };
    case "maritalStatus": return { label: "Marital Status", type: "select", options: MARITAL_STATUS_OPTIONS };
    case "tinNumber":
      return {
        label: code === "IN" ? "PAN Number" : code === "PH" ? "BIR TIN" : code === "UK" ? "UTR" : code === "SG" ? "Tax Ref No" : code === "UAE" ? "TRN" : "TIN Number",
        type: "text",
      };
    case "finNumber": return { label: "FIN No", type: "text" };
    case "ssn": return { label: "SSN", type: "text" };
    case "nin": return { label: "NIN", type: "text" };
    case "aadhaar": return { label: "Aadhaar No", type: "text" };
    case "pan": return { label: "PAN", type: "text" };
    case "sssNo": return { label: "SSS No", type: "text" };
    case "philsysId": return { label: "PhilSys ID", type: "text" };
    case "emiratesId": return { label: "Emirates ID", type: "text" };
    case "visaExpiry": return { label: "Visa Expiry", type: "date" };
    case "driversLicense": return { label: "Driver License", type: "text" };
    case "driversLicenseState": return { label: "License State", type: "select", options: US_LICENSE_STATES };
    case "uen": return { label: "UEN", type: "text" };
    case "gstin": return { label: "GSTIN", type: "text" };
    case "cin": return { label: "CIN", type: "text" };
    case "llpin": return { label: "LLPIN", type: "text" };
    case "ein": return { label: "EIN", type: "text" };
    case "companyNo": return { label: "Companies House No", type: "text" };
    case "vatNo": return { label: "VAT No", type: "text" };
    case "utr": return { label: "UTR", type: "text" };
    case "tradeLicenseNo": return { label: "Trade License No", type: "text" };
    case "tradeLicenseExpiry": return { label: "Trade License Expiry", type: "date" };
    case "tradeLicenseEmirate": return { label: "Issuing Emirate", type: "select", options: EMIRATES_OPTIONS };
    case "vatRegNo": return { label: "VAT Reg No", type: "text" };
    case "sstRegNo": return { label: "SST Reg No", type: "text" };
    case "gstRegNo": return { label: "GST Reg No", type: "text" };
    case "secRegNo": return { label: "SEC Reg No", type: "text" };
    case "birTin": return { label: "BIR TIN", type: "text" };
    case "dtiRegNo": return { label: "DTI Reg No", type: "text" };
    case "beneficialOwner": return { label: "Beneficial Owner >25%", type: "text" };
    case "stateOfIncorporation": return { label: "State of Incorporation", type: "select", options: US_LICENSE_STATES };
    case "dateOfIncorporation": return { label: "Date of Incorporation", type: "date" };
    case "contactPersonId": return { label: "Contact Person ID No", type: "text" };
    case "contactPersonDesignation": return { label: "Designation", type: "text" };
    default: return { label: field, type: "text" };
  }
}

  function getIdTypePlaceholder(preset) {
    const personalTypes = Array.isArray(preset?.idTypes?.personal)
      ? preset.idTypes.personal
      : [];
    return personalTypes.length > 0 ? `e.g. ${personalTypes[0]}` : "Select ID type";
  }

// ─── FieldWrap ─────────────────────────────────────────────────────────────────
function FieldWrap({ label, required, error, className = "", children }) {
  return (
    <div className={"flex flex-col gap-1.5 " + className} data-field={label?.replace(/\s+/g, "-")?.toLowerCase()}>
      <label className="text-xs font-medium text-muted-foreground">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </label>
      {children}
      <FieldError error={error} />
    </div>
  );
}

// ─── InputField ────────────────────────────────────────────────────────────────
const FIELD_BASE_CLS =
  "w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/20";

function InputField({ label, value, onChange, placeholder, type = "text", required, error, className = "", onBlur, min, max }) {
  if (type === "date") {
    return (
      <FieldWrap label={label} required={required} error={error} className={className}>
        <DateField value={value || ""} min={min} max={max} onChange={onChange} onBlur={onBlur} invalid={Boolean(error)} />
      </FieldWrap>
    );
  }

  return (
    <FieldWrap label={label} required={required} error={error} className={className}>
      <input
        type={type}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        data-lpignore="true"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        data-field={label?.replace(/\s+/g, "-")?.toLowerCase()}
        className={`${FIELD_BASE_CLS} h-10 placeholder:text-muted-foreground ${error ? "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20" : ""}`}
      />
    </FieldWrap>
  );
}

function DialCodeInputField({ label, value, onChange, placeholder, required, error, className = "", dialCode, maxLength = 11 }) {
  const prefix = dialCode || "+60";
  const prefixDigits = String(prefix).replace(/\D/g, "") || "60";
  const displayValue = String(value || "")
    .replace(new RegExp(`^[+]?${prefixDigits}`), "")
    .replace(/\D/g, "");

  return (
    <FieldWrap label={label} required={required} error={error} className={className}>
      <div className="flex items-center overflow-hidden rounded-sm border border-border bg-input transition-colors focus-within:ring-2 focus-within:ring-primary h-10">
        <span className="shrink-0 border-r border-border px-3 h-full flex items-center justify-center text-sm font-medium text-muted-foreground select-none">
          {prefix}
        </span>
        <input
          inputMode="numeric"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-lpignore="true"
          maxLength={maxLength}
          value={displayValue}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits ? `${prefix}${digits}` : (required ? prefix : ""));
          }}
          placeholder={placeholder}
          data-field={label?.replace(/\s+/g, "-")?.toLowerCase()}
          className={`flex h-10 flex-1 border-0 bg-transparent px-3 py-0 text-center text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50 ${error ? "text-destructive" : ""}`}
        />
      </div>
    </FieldWrap>
  );
}

function normalizeDialCodeValue(value, dialCode, preserveEmpty = false) {
  const prefix = dialCode || "+60";
  const prefixDigits = String(prefix).replace(/\D/g, "") || "60";
  const digits = String(value || "")
    .replace(new RegExp(`^[+]?${prefixDigits}`), "")
    .replace(/\D/g, "");
  if (!digits && preserveEmpty) return "";
  return `${prefix}${digits}`;
}

// ─── SelectField ───────────────────────────────────────────────────────────────
function SelectField({ label, value, onChange, options, placeholder = "Select", required, error, className = "" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);
  const safeOptions = Array.isArray(options) ? options.filter((o) => o !== null && o !== undefined) : [];
  const getLabel = (v) => {
    const match = safeOptions.find((o) => (typeof o === "string" ? o : o.value) === v);
    if (!match) return null;
    return typeof match === "string" ? match : match.label;
  };
  return (
    <FieldWrap label={label} required={required} error={error} className={className}>
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          data-field={label?.replace(/\s+/g, "-")?.toLowerCase()}
          className={[
            "w-full flex h-10 items-center justify-between gap-2 cursor-pointer",
            FIELD_BASE_CLS,
            value ? "text-foreground" : "text-muted-foreground",
            error
              ? "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20"
              : open
              ? "border-primary"
              : "",
          ].join(" ")}
        >
          <span className="truncate flex-1 text-left">{value ? (getLabel(value) ?? value) : placeholder}</span>
          <CaretDown size={14} className="text-muted-foreground shrink-0 transition-transform duration-200" style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }} />
        </button>
        {open && (
          <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-50 max-h-60 overflow-auto rounded-xl border border-border bg-card p-1 shadow-lg">
            <div className="max-h-52 overflow-y-auto">
              {safeOptions.map((o, idx) => {
                const v = typeof o === "string" ? o : (o.value ?? idx);
                const l = typeof o === "string" ? o : (o.label ?? String(v));
                const isSelected = v === value;
                return (
                  <button key={`${v}-${idx}`} type="button" onClick={() => { onChange(v); setOpen(false); }}
                    className={["flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors", isSelected ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"].join(" ")}>
                    <span>{l}</span>
                    {isSelected && <Check size={13} className="text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </FieldWrap>
  );
}

// ─── TextareaField ─────────────────────────────────────────────────────────────
function TextareaField({ label, value, onChange, placeholder, className = "" }) {
  return (
    <FieldWrap label={label} className={className}>
      <textarea rows={1} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className={[FIELD_BASE_CLS, "h-10 max-h-10 min-h-10 resize-none py-2 overflow-hidden placeholder:text-muted-foreground"].join(" ")} />
    </FieldWrap>
  );
}

function ProfilePhotoField({ value, onUpload, onRemove, title }) {
  return (
    <div className="md:col-span-2 rounded-lg border border-border bg-background px-4 py-3">
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/30 bg-primary/10">
          {value ? (
            <img src={value} alt="Client" className="h-full w-full object-cover" />
          ) : (
            <User size={24} className="text-primary" weight="duotone" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Upload client profile photo for quick identification.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15">
              <UploadSimple size={12} />
              Upload Photo
              <input type="file" accept="image/*" className="hidden" onChange={onUpload} />
            </label>
            {value ? (
              <button
                type="button"
                onClick={onRemove}
                className="inline-flex items-center gap-1.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15"
              >
                <Trash size={12} />
                Remove
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentsField({ documents, onUpload, onRemove, title }) {
  return (
    <div className="md:col-span-2 rounded-lg border border-border bg-background px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Upload KYC, registration, or supporting files.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15">
          <UploadSimple size={12} />
          Upload Documents
          <input type="file" multiple className="hidden" onChange={onUpload} />
        </label>
      </div>

      {documents?.length ? (
        <div className="mt-3 flex flex-col gap-2">
          {documents.map((doc, idx) => (
            <div
              key={`${doc.name}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-foreground">{doc.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {doc.type || "Document"}{doc.size ? ` • ${(doc.size / 1024).toFixed(1)} KB` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(idx)}
                className="inline-flex items-center gap-1 rounded-md border border-destructive/35 bg-destructive/10 px-2 py-1 text-[11px] font-semibold text-destructive transition-colors hover:bg-destructive/15"
              >
                <Trash size={11} />
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ─── Section card ──────────────────────────────────────────────────────────────
function Section({ icon, title, subtitle, action, children }) {
  return (
    <div className="bg-card rounded-lg p-4 border border-border">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">{icon}</div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-1">{title}</p>
            {subtitle && <p className="mt-0 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-1" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {children}
      </div>
    </div>
  );
}

// ─── Step chip ─────────────────────────────────────────────────────────────────
function StepChip({ active, done, label }) {
  if (done) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium opacity-50"
        style={{ borderColor: "var(--border)", background: "var(--background)", color: "var(--muted-foreground)" }}>
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium"
      style={active ? { background: "hsl(var(--primary))", borderColor: "hsl(var(--primary))", color: "var(--primary-foreground)" }
               : { background: "var(--background)", borderColor: "var(--border)", color: "var(--muted-foreground)" }}>
      {label}
    </span>
  );
}

// ─── Step 0 — Type selector ────────────────────────────────────────────────────
function TypeSelector({ onSelect }) {
  const [picked, setPicked] = useState(null);
  const handlePick = (type) => { setPicked(type); setTimeout(() => onSelect(type), 180); };

  return (
    <div className="flex h-full w-full items-center justify-center bg-background">
      <div
        className="flex flex-col items-center gap-6 rounded-2xl border border-border bg-card px-12 py-10 shadow-xl"
        style={{ minWidth: 340, maxWidth: 520 }}
      >
        {/* Icon */}
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
          <Users size={24} weight="duotone" className="text-foreground" />
        </div>

        {/* Heading */}
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h2 className="text-lg font-semibold text-foreground">What type of client ?</h2>
          <p className="text-xs text-muted-foreground">
            Select the line of business before adding client details
          </p>
        </div>

        {/* Selection Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
          {[
            {
              type: "personal",
              label: "Personal Lines",
              subtitle: "Individual clients, MyKad / NRIC, Private Auto & Home",
              icon: User,
            },
            {
              type: "commercial",
              label: "Commercial Lines",
              subtitle: "Companies, SSM / UEN, Commercial Fleets & Liabilities",
              icon: Buildings,
            },
          ].map((c) => {
            const Icon = c.icon;
            const isActive = picked === c.type;
            return (
              <button
                key={c.type}
                type="button"
                onClick={() => handlePick(c.type)}
                className={`group flex flex-col items-start text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer outline-none ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-md scale-[1.02]"
                    : "bg-background border-border hover:border-primary/50 hover:bg-muted/40 hover:shadow-xs"
                }`}
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg mb-3 transition-colors ${
                  isActive
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground"
                }`}>
                  <Icon size={20} weight="bold" />
                </div>
                <span className={`text-sm font-semibold mb-1 ${isActive ? "text-primary-foreground" : "text-foreground"}`}>
                  {c.label}
                </span>
                <span className={`text-xs leading-relaxed ${isActive ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                  {c.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Client form ───────────────────────────────────────────────────────────────
function ClientForm({ lineOfBusiness, setLineOfBusiness, onBack, editData, setActivePageProp, setSelectedClient }) {
  const { settings, currencySymbol, regionPreset } = useSettings();
  const initialPreset      = resolvePreset(settings);
  const defaultPreset      = regionPreset || initialPreset;
  const currency           = settings?.customCurrency || (settings?.customCurrencySymbol === "¥" ? "CNY" : (settings?.customCurrencySymbol === "€" ? "EUR" : (settings?.customCurrencySymbol === "£" ? "GBP" : (settings?.customCurrencySymbol === "₹" ? "INR" : (defaultPreset.currency || "USD")))));
  const activeCurrencySymbol = currencySymbol || settings?.customCurrencySymbol || defaultPreset.currencySymbol || "$";
  const { fmt, symbol } = useCurrency();

  const addClient = useAppStore(s => s.addClient);
  const updateClient = useAppStore(s => s.updateClient);
  const setActivePageStore = useAppStore((s) => s.setActivePage);
  const setPolicyDraft     = useAppStore((s) => s.setPolicyDraft ?? s.setDraftContext);
  const setActiveClientId  = useAppStore((s) => s.setActiveClientId);
  const clientDraft        = useAppStore(s => s.clientDraft);
  const clearClientDraft   = useAppStore(s => s.clearClientDraft);
  const setActivePage      = setActivePageProp ?? setActivePageStore;

function cleanIsoDate(val) {
  if (!val) return "";
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const slashMatch = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (slashMatch) return `${slashMatch[3]}-${slashMatch[2].padStart(2, "0")}-${slashMatch[1].padStart(2, "0")}`;
  return s.split("T")[0];
}

function unwrapClientData(client) {
  if (!client || typeof client !== "object") return {};
  let extra = {};
  if (typeof client.data === "string" && client.data.trim()) {
    try {
      extra = JSON.parse(client.data);
    } catch {}
  } else if (typeof client.data === "object" && client.data !== null) {
    extra = client.data;
  }

  // Convert snake_case from direct SQLite row to camelCase
  const camelClient = {};
  for (const [key, value] of Object.entries(client)) {
    if (key === "data") continue;
    const camel = key.replace(/_([a-z0-9])/g, (_, g) => g.toUpperCase());
    camelClient[camel] = value;
    camelClient[key] = value;
  }

  // Merge extra and camelClient, letting updated camelClient fields (including empty strings) overwrite stale extra values
  const merged = { ...extra };
  for (const [k, v] of Object.entries(camelClient)) {
    if (v !== null && v !== undefined) {
      merged[k] = v;
    } else if (merged[k] === undefined) {
      merged[k] = v;
    }
  }

  return merged;
}

function buildInitialForm(editData, clientDraft, lineOfBusiness, initialPreset) {
  const isEdit = Boolean(editData && (editData.id || editData.name || editData.fullName));
  const raw = unwrapClientData(editData);
  const draft = isEdit ? {} : (clientDraft || {});
  const isCommFlow = lineOfBusiness === "commercial";
  const mappedFullName = !isCommFlow ? (draft.fullName || draft.name || draft.insuredName || "") : "";
  const mappedBusinessName = isCommFlow ? (draft.businessName || draft.companyName || draft.name || draft.insuredName || "") : "";

  const cleanName = raw.name || raw.fullName || raw.displayName || mappedFullName || "";
  const nameParts = cleanName.trim().split(/\s+/);
  const combinedRawFirstLast = [raw.firstName, raw.lastName].filter(Boolean).join(" ").trim();
  const rawMatchesClean = Boolean(combinedRawFirstLast && cleanName && combinedRawFirstLast.toLowerCase() === cleanName.trim().toLowerCase());
  const resolvedFirstName = rawMatchesClean ? (raw.firstName || nameParts[0] || "") : (nameParts.length > 1 ? nameParts[0] : cleanName);
  const resolvedLastName = rawMatchesClean ? (raw.lastName || nameParts.slice(1).join(" ") || "") : (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");

  return {
    ...blankForm(initialPreset),
    ...raw,
    profilePhoto: raw.profilePhoto || raw.photo || "",
    countryCode: raw.countryCode || initialPreset.code,
    country: raw.country || (initialPreset.code === "GLOBAL" ? "" : initialPreset.country),
    idType: raw.idType || initialPreset.idTypes?.personal?.[0] || "",
    businessType: raw.businessType || draft.businessType || initialPreset.entityTypes?.[0] || "",
    income: raw.income || raw.annualIncome || "",
    taxId: (isCommFlow ? (raw.registrationNumber || raw.businessRegNo || raw.ssmNo || raw.uen || raw.taxId || raw.idNumber || raw.id_number || draft.registrationNumber || draft.taxId || draft.businessRegNo || draft.ssmNo || draft.uen || draft.idNumber || draft.nricOrId) : (raw.taxId || raw.taxIdNumber || raw.registrationNumber || draft.taxId || draft.registrationNumber)) || "",
    registrationNumber: (raw.registrationNumber || raw.taxId || raw.businessRegNo || raw.ssmNo || raw.uen || (isCommFlow ? (raw.idNumber || raw.id_number || draft.idNumber || draft.nricOrId) : null) || draft.registrationNumber || draft.taxId || draft.businessRegNo || draft.ssmNo || draft.uen) || "",
    industry: raw.industry || raw.natureOfBusiness || draft.industry || draft.natureOfBusiness || "",

    fullName: cleanName,
    firstName: resolvedFirstName,
    lastName: resolvedLastName,
    nationality: raw.id ? (raw.nationality || "") : (raw.nationality || draft.nationality || getDefaultNationality(initialPreset.code)),
    businessName: (isCommFlow && cleanName) ? cleanName : (raw.businessName || raw.companyName || raw.registeredName || mappedBusinessName),
    registeredName: (isCommFlow && cleanName) ? cleanName : (raw.registeredName || ""),
    idNumber: raw.idNumber || raw.id_number || raw.nric || raw.nricOrId || draft.nricOrId || "",
    dob: cleanIsoDate(raw.dob || raw.dateOfBirth || raw.incorporationDate || draft.dob || draft.dateOfBirth || ""),
    incorporationDate: cleanIsoDate(raw.incorporationDate || raw.dob || raw.dateOfBirth || ""),
    gender: raw.gender || draft.gender || "",
    phone: (raw.phone || raw.mobile || draft.phone || "").replace(/^['"\s]+/, ""),
    email: raw.email || draft.email || "",
    altEmail: raw.altEmail || raw.alternateEmail || raw.alt_email || draft.altEmail || "",
    whatsapp: (raw.whatsapp || draft.whatsapp || "").replace(/^['"\s]+/, ""),
    altPhone: (raw.altPhone || raw.alternatePhone || raw.alt_phone || draft.altPhone || "").replace(/^['"\s]+/, ""),
    preferredContactMethod: raw.preferredContactMethod || raw.preferredContact || "",

    addressLine1: raw.addressLine1 || raw.address || draft.address || draft.fullAddress || draft.propertyAddress || "",
    addressLine2: raw.addressLine2 || "",
    city: raw.city || draft.city || "",
    stateProvince: raw.stateProvince || raw.state || draft.state || "",
    postalCode: raw.postalCode || raw.postal_code || draft.postalCode || "",

    turnover: raw.turnover || raw.annualTurnover || raw.annual_turnover || "",
    annualTurnover: raw.annualTurnover || raw.turnover || raw.annual_turnover || "",
    employees: raw.employees || raw.numEmployees || raw.num_employees || raw.employeeCount || "",
    numEmployees: raw.numEmployees || raw.employees || raw.num_employees || raw.employeeCount || "",
    incomeSource: raw.incomeSource || raw.leadSource || "",
    designation: isCommFlow ? (raw.designation || raw.occupation || "") : (raw.designation || ""),
    occupation: !isCommFlow ? (raw.occupation || raw.designation || "") : (raw.occupation || ""),
    website: raw.website || "",
    tags: raw.tags || "",
    preferredInsurer: (raw.preferredInsurer || raw.preferredCarrier || (raw.insurer && raw.insurer !== raw.latestInsurer ? raw.insurer : "") || raw.insurer || "").trim(),
    currentInsurer: (raw.currentInsurer || raw.priorInsurer || "").trim(),
    insurer: (raw.preferredInsurer || raw.preferredCarrier || (raw.insurer && raw.insurer !== raw.latestInsurer ? raw.insurer : "") || raw.insurer || "").trim(),
    notes: raw.notes || raw.internalNotes || raw.internal_notes || "",
    referredBy: raw.referredBy || "",
    sstRegNo: raw.sstRegNo || (isCommFlow && raw.taxId && raw.taxId !== raw.registrationNumber ? raw.taxId : "") || "",
    licenseNumber: raw.licenseNumber || raw.licenseNum || raw.drivingLicense || raw.driverLicenseNo || "",
    isVip: Boolean(raw.isVip ?? raw.vip ?? false),
    vip: Boolean(raw.isVip ?? raw.vip ?? false),
    status: raw.status || "Active",
    customFields: raw.customFields || {},
  };
}

  const [form, setForm] = useState(() => buildInitialForm(editData, clientDraft, lineOfBusiness, initialPreset));

  const handleCustomFieldChange = (key, value) => {
    setForm((prev) => ({
      ...prev,
      customFields: {
        ...(prev.customFields || {}),
        [key]: value,
      },
      [key]: value,
    }));
  };

  // Clear draft on unmount so we don't accidentally prefill next time
  useEffect(() => {
    return () => {
      if (clearClientDraft) clearClientDraft();
    };
  }, []);

  // NEW: Sync local form state to global draft so Proactive Watcher can analyze keystrokes
  const setClientDraftStore = useAppStore(s => s.setClientDraft);
  useEffect(() => {
    if (!editData?.id && setClientDraftStore && form) {
      // Strip heavy binary payloads (PDF base64, raw photos) before syncing to global draft
      const { documents, profilePhoto, ...cleanForm } = form;
      setClientDraftStore({
        ...cleanForm,
        documents: Array.isArray(documents)
          ? documents.map(({ data, ...docMeta }) => docMeta)
          : [],
        profilePhoto: typeof profilePhoto === "string" && profilePhoto.length < 2048 ? profilePhoto : "",
      });
    }
  }, [form, setClientDraftStore, editData?.id]);

  // Track the current draft to support continuous sync from the AI panel
  const [currentDraft, setCurrentDraft] = useState(null);
  const [draftUpdatedNotice, setDraftUpdatedNotice] = useState(false);
  const [fieldSource, setFieldSource] = useState({});
  const [editedFields, setEditedFields] = useState({});

  // ── Official US Public Registry Integrations (SEC EDGAR & US Census Bureau) ──
  const [secLookupLoading, setSecLookupLoading] = useState(false);
  const [censusLookupLoading, setCensusLookupLoading] = useState(false);
  const [registryNotice, setRegistryNotice] = useState(null);

  const handleSecLookup = async () => {
    const query = (form.businessName || form.registeredName || form.taxId || "").trim();
    if (!query) {
      setRegistryNotice("Please enter a Business Name or Federal EIN before querying SEC EDGAR.");
      return;
    }
    setSecLookupLoading(true);
    setRegistryNotice(null);
    try {
      const res = await fetchCorporateRegistry(query, "US");
      if (res && res.success) {
        setForm((prev) => {
          let matchedType = prev.businessType;
          if (res.businessType) {
            matchedType = res.businessType;
          } else if (/\b(inc|corporation|corp)\b/i.test(res.businessName || "")) {
            matchedType = "Corporation (Inc.)";
          } else if (/\bllc\b/i.test(res.businessName || "")) {
            matchedType = "LLC";
          }

          return {
            ...prev,
            businessName: res.businessName || prev.businessName,
            registeredName: res.businessName || prev.registeredName,
            businessType: matchedType || prev.businessType,
            taxId: res.ein || prev.taxId,
            stateOfIncorporation: res.stateOfIncorporation || prev.stateOfIncorporation,
            addressLine1: res.streetAddress || prev.addressLine1,
            city: res.city || prev.city,
            stateProvince: res.state || prev.stateProvince,
            postalCode: res.postalCode || prev.postalCode,
            designation: prev.designation || "Authorized Officer",
            notes: prev.notes ? prev.notes : (res.primarySicDescription ? `Industry / SIC: ${res.primarySicCode || ""} - ${res.primarySicDescription}` : ""),
          };
        });
        setRegistryNotice(
          `Verified SEC EDGAR Filer: ${res.businessName} (EIN: ${res.ein || "Recorded"}, SIC: ${res.primarySicCode || "6411"} — ${res.primarySicDescription || "Commercial Enterprise"}) • Official HQ address pre-populated for Step 2.`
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
    const rawParts = [form.addressLine1, form.city, form.stateProvince, form.postalCode].filter(Boolean);
    const query = rawParts.join(", ").trim();
    if (!query) {
      setRegistryNotice("Please enter an address or 5-digit ZIP code to standardize with US Census Bureau.");
      return;
    }
    setCensusLookupLoading(true);
    setRegistryNotice(null);
    try {
      const res = await fetchUsCensusGeocode(query);
      if (res && res.success) {
        setForm((prev) => ({
          ...prev,
          addressLine1: res.streetAddress || prev.addressLine1,
          city: res.city || prev.city,
          stateProvince: res.state || res.stateCode || prev.stateProvince,
          postalCode: res.postalCode || prev.postalCode,
        }));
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

  const getAiConfidence = (fieldName) => {
    let wasPrefilled = false;
    let prefillConf = null;
    let aiKeyMatch = null;

    if (currentDraft && currentDraft._provenance) {
      const aiKeys = {
        fullName: ["insuredName"],
        businessName: ["insuredName"],
        idNumber: ["nricOrId"],
        addressLine1: ["address", "fullAddress", "propertyAddress"],
        phone: ["phone"],
        email: ["email"]
      };
      const keysToLookup = aiKeys[fieldName] || [fieldName];
      for (const k of keysToLookup) {
        if (currentDraft._provenance[k]) {
          wasPrefilled = true;
          prefillConf = currentDraft._meta?.confidenceByField?.[k] || "HIGH";
          aiKeyMatch = k;
          break;
        }
      }
    }

    if (!wasPrefilled) return null;

    const prov = currentDraft._provenance[aiKeyMatch];
    const currentValue = String(form[fieldName] || "").trim();
    const prefillValue = String(prov.currentPrefillValue || "").trim();
    
    // Explicitly check editedFields to ensure ANY change (even clearing to "") flips the badge
    const isEditedInForm = editedFields[fieldName] || (currentValue !== prefillValue);

    if (isEditedInForm || prov.editedInReview) {
      return "EDITED";
    }

    return prefillConf;
  };

  const hasAIPrefill = Boolean(currentDraft && currentDraft._provenance && Object.keys(currentDraft._provenance).length > 0);

  const isCommercial = lineOfBusiness === "commercial";
  const isEdit       = Boolean(editData);

  const [step,   setStep]   = useState(1);
  const [errors, setErrors] = useState({});
  const [duplicateWarnings, setDuplicateWarnings] = useState({});
  const [autoExtractedInfo, setAutoExtractedInfo] = useState({});
  const [saved,  setSaved]  = useState("");
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [savedClientId, setSavedClientId] = useState(editData?.id || null);
  const [savedClientName, setSavedClientName] = useState(editData?.name || editData?.displayName || null);
  const savedClientIdRef = useRef(editData?.id || null);
  const isSavingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [touchedFields, setTouchedFields] = useState({});

  useEffect(() => {
    if (editData?.id && !isSavingRef.current && !showQuoteModal && Object.keys(editedFields).length === 0) {
      savedClientIdRef.current = editData.id;
      setSavedClientId(editData.id);
      setSavedClientName(editData.name || editData.displayName || null);
      setForm(buildInitialForm(editData, null, lineOfBusiness, initialPreset));
    }
  }, [editData]);

  const preset = useMemo(() => REGION_PRESETS[form.countryCode] ?? REGION_PRESETS.GLOBAL, [form.countryCode]);
  const minClientAge = preset?.minClientAge || 18;

  const maxDob = useMemo(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - minClientAge);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, [minClientAge]);

  const minDob = useMemo(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 120);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const regionLabel =
    form.countryCode === "US"  ? "State" :
    form.countryCode === "UAE" ? "Emirate" : "State / Province";

  const idSyncInfo = useMemo(() => {
    if (!form.idNumber || isCommercial) return null;
    const extracted = extractIdentityMetadata(form.idType, form.idNumber, preset.code);
    if (!extracted) return null;

    const normDob = normalizeDateToYmd(form.dob);
    const hasDobMismatch = Boolean(extracted.dob && normDob && normDob !== extracted.dob);
    const isDobMissing = Boolean(extracted.dob && !normDob);

    const normGender = normalizeGender(form.gender);
    const hasGenderMismatch = Boolean(
      extracted.gender &&
      normGender &&
      normGender !== "Other" &&
      normGender !== "Unspecified" &&
      normGender !== extracted.gender
    );
    const isGenderMissing = Boolean(extracted.gender && !normGender);

    return {
      extractedDob: extracted.dob,
      extractedGender: extracted.gender,
      extractedBirthYear: extracted.birthYear,
      hasDobMismatch,
      isDobMissing,
      canSyncDob: hasDobMismatch || isDobMissing,
      hasGenderMismatch,
      isGenderMissing,
      canSyncGender: hasGenderMismatch || isGenderMissing,
    };
  }, [form.idNumber, form.idType, form.dob, form.gender, preset.code, isCommercial]);

  // Real-time Single Field Validator
  const validateSingleField = (name, value, currentForm = form) => {
    let err = "";

    if (name === "fullName") {
      const res = validateLegalName(value, false);
      if (!res.valid) err = res.message;
    } else if (name === "businessName") {
      const res = validateLegalName(value, true);
      if (!res.valid) err = res.message;
    } else if (name === "contactPerson") {
      const res = validateLegalName(value, false);
      if (!res.valid) err = res.message;
    } else if (name === "businessType") {
      if (!value) err = "Business type is required";
    } else if (name === "phone") {
      if (!value || !String(value).trim()) {
        err = "Phone number is required";
      } else {
        const res = validateRegionalPhone(value, preset.code);
        if (!res.valid) err = res.message;
      }
    } else if (name === "altPhone") {
      if (value && String(value).trim()) {
        const res = validateRegionalPhone(value, preset.code);
        if (!res.valid) err = res.message;
      }
    } else if (name === "whatsapp") {
      if (value && String(value).trim()) {
        const res = validateRegionalPhone(value, preset.code);
        if (!res.valid) err = res.message;
      }
    } else if (name === "email") {
      if (!value || !String(value).trim()) {
        err = "Email address is required";
      } else {
        const res = validateEmailAddress(value);
        if (!res.valid) err = res.message;
      }
    } else if (name === "altEmail") {
      if (value && String(value).trim()) {
        const res = validateEmailAddress(value);
        if (!res.valid) err = res.message;
      }
    } else if (name === "dob") {
      if (!value || !String(value).trim()) {
        err = "Date of birth is required";
      } else {
        const ymd = extractYmd(value);
        if (!ymd || !isValidYmd(ymd)) {
          err = "Please enter a valid date (e.g. DD-MM-YYYY or YYYY-MM-DD)";
        } else {
          const [y, m, d] = ymd.split("-").map(Number);
          const birthDate = new Date(y, m - 1, d);
          const today = new Date();
          today.setHours(23, 59, 59, 999);
          if (birthDate > today) {
            err = "Date of birth cannot be in the future";
          } else {
            let age = today.getFullYear() - birthDate.getFullYear();
            const mDiff = today.getMonth() - birthDate.getMonth();
            if (mDiff < 0 || (mDiff === 0 && today.getDate() < birthDate.getDate())) {
              age--;
            }
            if (age < minClientAge) {
              err = `Primary client must be at least ${minClientAge} years old to hold an insurance policy`;
            } else if (age > 120) {
              err = "Please enter a valid date of birth (maximum 120 years)";
            } else if (!isCommercial) {
              const idNum = String(currentForm.idNumber !== undefined ? currentForm.idNumber : form.idNumber || "").trim();
              if (idNum) {
                const idTyp = currentForm.idType || form.idType;
                const curGender = currentForm.gender || form.gender;
                const crossCheck = verifyIdentityCrossMatch({
                  idType: idTyp,
                  idNumber: idNum,
                  dob: ymd,
                  gender: curGender,
                  regionCode: preset.code,
                });
                if (!crossCheck.valid && crossCheck.errors.dob) {
                  err = crossCheck.errors.dob;
                }
              }
            }
          }
        }
      }
    } else if (name === "gender") {
      if (value && !isCommercial) {
        const idNum = String(currentForm.idNumber !== undefined ? currentForm.idNumber : form.idNumber || "").trim();
        if (idNum) {
          const idTyp = currentForm.idType || form.idType;
          const curDob = currentForm.dob || form.dob;
          const crossCheck = verifyIdentityCrossMatch({
            idType: idTyp,
            idNumber: idNum,
            dob: curDob,
            gender: value,
            regionCode: preset.code,
          });
          if (!crossCheck.valid && crossCheck.errors.gender) {
            err = crossCheck.errors.gender;
          }
        }
      }
    } else if (name === "idType") {
      if (!value) err = "ID type is required";
    } else if (name === "idNumber") {
      if (!value || !String(value).trim()) {
        err = "ID number is required";
      } else {
        const res = validateIdNumber(
          currentForm.idType || form.idType,
          value,
          preset.code,
          isCommercial,
          currentForm.dob || form.dob,
          currentForm.gender || form.gender
        );
        if (!res.valid) err = res.message;
      }
    } else if (name === "addressLine1") {
      const res = validateAddressLine(value);
      if (!res.valid) err = res.message;
    } else if (name === "postalCode") {
      if (value && String(value).trim()) {
        const res = validatePostalCode(value, preset.code);
        if (!res.valid) err = res.message;
      }
    } else if (name === "cpfEpfNo") {
      if (value && String(value).trim()) {
        const res = validateSocialFundNo(value, preset.code);
        if (!res.valid) err = res.message;
      }
    } else if (name === "nationality") {
      if (value && String(value).trim()) {
        const res = validateNationality(value);
        if (!res.valid) err = res.message;
      }
    } else if (name === "occupation") {
      if (value && String(value).trim()) {
        const res = validateOccupation(value);
        if (!res.valid) err = res.message;
      }
    } else if (name === "income") {
      if (value !== "" && value != null) {
        const res = validateIncome(value);
        if (!res.valid) err = res.message;
      }
    } else if (name === "turnover") {
      if (value !== "" && value != null) {
        const res = validateIncome(value);
        if (!res.valid) err = res.message;
      }
    } else if (name === "taxId") {
      const res = validateBusinessRegistration(value, currentForm.businessType || form.businessType, preset.code);
      if (!res.valid) err = res.message;
    } else if (name === "sstRegNo") {
      const res = validateTaxRegistrationNo(value, preset.code);
      if (!res.valid) err = res.message;
    } else if (name === "website") {
      const res = validateWebsiteUrl(value);
      if (!res.valid) err = res.message;
    } else if (name === "designation") {
      const res = validateDesignation(value);
      if (!res.valid) err = res.message;
    } else if (name === "insurer") {
      const res = validateInsurerName(value);
      if (!res.valid) err = res.message;
    } else if (name === "employees") {
      const res = validateEmployeeCount(value);
      if (!res.valid) err = res.message;
    }

    setErrors((prev) => {
      const next = { ...prev, [name]: err };
      if (name === "dob") {
        if (!err || !err.includes("match")) {
          if (next.idNumber && (next.idNumber.includes("birth date") || next.idNumber.includes("Date of Birth") || next.idNumber.includes("Birth year") || next.idNumber.includes("does not match"))) {
            delete next.idNumber;
          }
        }
      } else if (name === "idNumber") {
        if (!value || !String(value).trim()) {
          if (next.dob && (next.dob.includes("does not match") || next.dob.includes("birth date") || next.dob.includes("Birth year"))) {
            delete next.dob;
          }
          if (next.gender && next.gender.includes("does not match")) {
            delete next.gender;
          }
        } else if (err && (err.includes("Date of Birth") || err.includes("birth date") || err.includes("Birth year") || err.includes("does not match"))) {
          next.dob = err;
        } else if (!err) {
          if (next.dob && (next.dob.includes("does not match") || next.dob.includes("birth date") || next.dob.includes("Birth year"))) {
            delete next.dob;
          }
        }
      }
      return next;
    });
    return !err;
  };

  const handleBlur = (name) => () => {
    setTouchedFields((prev) => ({ ...prev, [name]: true }));
    validateSingleField(name, form[name], form);
  };

  // Calculate live KYC Underwriting Readiness Score (0% - 100%)
  const kycScore = useMemo(() => {
    let score = 0;
    if (!isCommercial) {
      if (form.fullName && form.fullName.trim().length >= 3 && validateLegalName(form.fullName, false).valid) score += 20;
      if (form.dob && form.gender) score += 20;
      if (form.idNumber && validateIdNumber(form.idType, form.idNumber, preset.code, false).valid) score += 20;
      if (form.phone && validateRegionalPhone(form.phone, preset.code).valid) score += 20;
      if (form.email && validateEmailAddress(form.email).valid) score += 20;
    } else {
      if (form.businessName && form.businessName.trim().length >= 2 && validateLegalName(form.businessName, true).valid) score += 25;
      if (form.contactPerson && form.businessType) score += 25;
      if (form.phone && validateRegionalPhone(form.phone, preset.code).valid) score += 25;
      if (form.email && validateEmailAddress(form.email).valid) score += 25;
    }
    return score;
  }, [form, isCommercial, preset.code]);

  const f = (key) => (rawVal) => {
    let val = rawVal;

    // 0. ID Type Change
    if (key === "idType") {
      const nextForm = { ...form, [key]: val };
      setForm(nextForm);
      setEditedFields((prev) => ({ ...prev, [key]: true }));
      if (form.idNumber) {
        validateSingleField("idNumber", form.idNumber, nextForm);
        if (form.dob) validateSingleField("dob", form.dob, nextForm);
        if (form.gender) validateSingleField("gender", form.gender, nextForm);
      }
      validateSingleField(key, val, nextForm);
      return;
    }

    // 1. Live Masking & Identity Extraction
    if (key === "idNumber") {
      val = applyInputMask(rawVal, form.idType || "idNumber", preset.code);
      const extracted = extractIdentityMetadata(form.idType, val, preset.code);

      const nextForm = { ...form, [key]: val };

      if (extracted) {
        if (!form.dob && extracted.dob) {
          nextForm.dob = extracted.dob;
        }
        if (!form.gender && extracted.gender) {
          nextForm.gender = extracted.gender;
        }
      }

      setForm(nextForm);

      // Live Duplicate Check
      const dup = checkDuplicateClient({ idNumber: val, id: savedClientIdRef.current || editData?.id });
      setDuplicateWarnings((prev) => ({ ...prev, idNumber: dup ? dup.message : null }));

      validateSingleField(key, val, nextForm);
      if (nextForm.dob) {
        validateSingleField("dob", nextForm.dob, nextForm);
      }
      if (nextForm.gender) {
        validateSingleField("gender", nextForm.gender, nextForm);
      }

      setEditedFields((prev) => ({ ...prev, [key]: true }));
      return;
    }

    // 2. Phone Masking & Duplicate Check (Phone, WhatsApp, Alt Phone)
    if (key === "phone" || key === "altPhone" || key === "whatsapp") {
      val = applyInputMask(rawVal, "phone", preset.code);
      if (key === "phone") {
        const dup = checkDuplicateClient({ phone: val, id: savedClientIdRef.current || editData?.id });
        setDuplicateWarnings((prev) => ({ ...prev, phone: dup ? dup.message : null }));
      }
    }

    // 3. Email Duplicate Check & Length
    if (key === "email" || key === "altEmail") {
      val = String(rawVal || "").trim().slice(0, 80);
      if (key === "email") {
        const dup = checkDuplicateClient({ email: val, id: savedClientIdRef.current || editData?.id });
        setDuplicateWarnings((prev) => ({ ...prev, email: dup ? dup.message : null }));
      }
    }

    // 4. Contact Person: Letters only, strip digits, max 70
    if (key === "contactPerson") {
      val = String(rawVal || "").replace(/[0-9]/g, "").replace(/[^a-zA-Z\s.'-]/g, "").slice(0, 70);
    }

    // 5. Full Name: Letters only, strip digits, max 70
    if (key === "fullName") {
      val = String(rawVal || "").replace(/[0-9]/g, "").replace(/[^a-zA-Z\s.'-]/g, "").slice(0, 70);
    }

    // 5b. Date of Birth normalization & cross-check with ID
    if (key === "dob") {
      const ymd = extractYmd(rawVal);
      if (ymd && isValidYmd(ymd)) {
        val = ymd;
      }
      const nextForm = { ...form, [key]: val };
      setForm(nextForm);
      setEditedFields((prev) => ({ ...prev, [key]: true }));

      if (form.idNumber) {
        validateSingleField("idNumber", form.idNumber, nextForm);
      }

      validateSingleField(key, val, nextForm);
      return;
    }

    // 5c. Gender normalization & cross-check with ID
    if (key === "gender") {
      const nextForm = { ...form, [key]: val };
      setForm(nextForm);
      setEditedFields((prev) => ({ ...prev, [key]: true }));

      if (form.idNumber) {
        validateSingleField("idNumber", form.idNumber, nextForm);
      }

      validateSingleField(key, val, nextForm);
      return;
    }

    // 6. Designation: Letters only, strip digits, max 60
    if (key === "designation") {
      val = String(rawVal || "").replace(/[0-9]/g, "").replace(/[^a-zA-Z\s.'\-\/&]/g, "").slice(0, 60);
    }

    // 7. Insurer Reference: Letters only, strip digits, max 60
    if (key === "insurer" || key === "preferredInsurer" || key === "currentInsurer") {
      val = String(rawVal || "").replace(/[0-9]/g, "").replace(/[^a-zA-Z\s.'\-\/&]/g, "").slice(0, 60);
    }

    // 8. Business Reg (SSM, UEN, Trade License, CIN, EIN): Uppercase & Length bounds
    if (key === "taxId") {
      const upper = String(rawVal || "").toUpperCase();
      val = applyInputMask(upper, "businessreg", preset.code);
      const maxLen = getBusinessIdMaxLength(preset.code);
      if (val.length > maxLen) val = val.slice(0, maxLen);
    }

    // 9. Secondary Tax Reg (SST, GST, TRN, VAT): Uppercase & Length bounds
    if (key === "sstRegNo") {
      const upper = String(rawVal || "").toUpperCase();
      val = applyInputMask(upper, "sst", preset.code);
      const maxLen = getTaxRegMaxLength(preset.code);
      if (val.length > maxLen) val = val.slice(0, maxLen);
    }

    // 10. Employees: Digits only, max 6 digits
    if (key === "employees" || key === "numEmployees") {
      val = String(rawVal || "").replace(/\D/g, "").slice(0, 6);
    }

    // 11. Nationality: Allow only letters and spaces, max 50
    if (key === "nationality") {
      val = String(rawVal || "").replace(/[^a-zA-Z\s.'-]/g, "").slice(0, 50);
    }

    // 12. Occupation: Allow only letters, spaces, hyphens, and slashes, max 60
    if (key === "occupation") {
      val = String(rawVal || "").replace(/[^a-zA-Z\s.'\-\/&]/g, "").slice(0, 60);
    }

    // 13. EPF / SOCSO / SSN: Numeric only, max 12 (or masked SSN for US)
    if (key === "cpfEpfNo") {
      if (preset.code === "US") {
        val = applyInputMask(rawVal, "ssn", "US");
      } else {
        val = String(rawVal || "").replace(/\D/g, "").slice(0, 12);
      }
    }

    // 14. Income / Turnover: Positive numbers up to 14 characters
    if (key === "income" || key === "turnover" || key === "annualTurnover") {
      const numStr = String(rawVal || "").replace(/[^\d.]/g, "").slice(0, 14);
      val = numStr;
    }

    // 15. Names & Addresses & Notes Limits
    if (key === "businessName" || key === "registeredName") {
      val = String(rawVal || "").slice(0, 100);
    }
    if (key === "website") {
      val = String(rawVal || "").slice(0, 100);
    }
    if (key === "addressLine1" || key === "addressLine2") {
      val = String(rawVal || "").slice(0, 150);
    }
    if (key === "city") {
      val = String(rawVal || "").replace(/[0-9]/g, "").slice(0, 60);
    }
    if (key === "tags") {
      val = String(rawVal || "").slice(0, 100);
    }
    if (key === "notes") {
      val = String(rawVal || "").slice(0, 500);
    }
    if (key === "referredBy") {
      val = String(rawVal || "").slice(0, 70);
    }

    // 16. Postal Code Auto-Resolution
    if (key === "postalCode") {
      val = applyInputMask(rawVal, "postcode", preset.code);
      const maxPost = getPostalCodeMaxLength(preset.code);
      if (val.length > maxPost) val = val.slice(0, maxPost);
      const resolved = resolvePostalMetadata(val, preset.code);
      if (resolved && (resolved.city || resolved.state)) {
        setForm((prev) => ({
          ...prev,
          postalCode: val,
          city: (!editedFields.city || !prev.city) ? (resolved.city || prev.city) : prev.city,
          stateProvince: (!editedFields.stateProvince || !prev.stateProvince) ? (resolved.state || prev.stateProvince) : prev.stateProvince,
        }));
        setAutoExtractedInfo((prev) => ({
          ...prev,
          postalCode: `Auto-detected: ${resolved.city}, ${resolved.state}`
        }));
        setErrors((prev) => {
          const next = { ...prev };
          if (resolved.city) delete next.city;
          if (resolved.state) delete next.stateProvince;
          return next;
        });
      } else {
        setAutoExtractedInfo((prev) => ({ ...prev, postalCode: null }));
        setForm((prev) => ({ ...prev, [key]: val }));
      }
      if (touchedFields[key] || errors[key]) {
        validateSingleField(key, val, { ...form, [key]: val });
      }
      setEditedFields((prev) => ({ ...prev, [key]: true }));
      return;
    }

    setForm((prev) => ({ ...prev, [key]: val }));
    if (touchedFields[key] || errors[key]) {
      validateSingleField(key, val, { ...form, [key]: val });
    }
    setEditedFields((prev) => ({ ...prev, [key]: true }));
  };

  // Listen for continuous updates from the AI panel
  useEffect(() => {
    if (clientDraft && clientDraft._revisionId && currentDraft?._revisionId !== clientDraft._revisionId) {
      // Draft has been updated by AI Panel!
      const isCommFlow = lineOfBusiness === "commercial";
      const newFormVals = {};
      
      const updateIfUntouched = (formKey, draftKey) => {
        if (!editedFields[formKey] && clientDraft[draftKey] !== undefined && clientDraft[draftKey] !== null) {
          newFormVals[formKey] = clientDraft[draftKey];
        }
      };
      
      const draftObj = isCommFlow ? (clientDraft.commercial || clientDraft) : (clientDraft.personal || clientDraft);
      
      if (!isCommFlow) {
          const nameToUse = draftObj.fullName || clientDraft?.fullName;
          if (!editedFields.fullName && nameToUse) {
              newFormVals.fullName = nameToUse;
          }
          if (!editedFields.idNumber && draftObj.idNumber) newFormVals.idNumber = draftObj.idNumber;
      } else {
          const nameToUse = draftObj.businessName || clientDraft?.businessName;
          if (!editedFields.businessName && nameToUse) {
              newFormVals.businessName = nameToUse;
          }
          const regVal = draftObj.registrationNumber || draftObj.businessRegNo || draftObj.ssmNo || draftObj.uen || draftObj.taxId || clientDraft.registrationNumber || clientDraft.businessRegNo;
          if (!editedFields.taxId && regVal) newFormVals.taxId = regVal;
          if (!editedFields.registrationNumber && regVal) newFormVals.registrationNumber = regVal;
          const indVal = draftObj.industry || draftObj.natureOfBusiness || clientDraft.industry || clientDraft.natureOfBusiness;
          if (!editedFields.industry && indVal) newFormVals.industry = indVal;
          const revVal = draftObj.annualTurnover || draftObj.turnover || draftObj.annualRevenue || clientDraft.annualTurnover || clientDraft.turnover;
          if (!editedFields.turnover && revVal) {
            newFormVals.turnover = revVal;
            newFormVals.annualTurnover = revVal;
          }
          const empVal = draftObj.numEmployees || draftObj.employees || draftObj.employeeCount || clientDraft.numEmployees || clientDraft.employees;
          if (!editedFields.employees && empVal) {
            newFormVals.employees = empVal;
            newFormVals.numEmployees = empVal;
          }
      }
      
      if (!editedFields.addressLine1) {
        const addr = draftObj.addressLine1 || draftObj.address || draftObj.propertyAddress;
        if (addr) newFormVals.addressLine1 = addr;
      }
      
      if (!editedFields.phone && draftObj.phone) newFormVals.phone = draftObj.phone;
      if (!editedFields.email && draftObj.email) newFormVals.email = draftObj.email;
      if (!editedFields.businessType && draftObj.businessType) newFormVals.businessType = draftObj.businessType;
      
      if (Object.keys(newFormVals).length > 0) {
        setForm(prev => ({ ...prev, ...newFormVals }));
        setDraftUpdatedNotice(true);
        setTimeout(() => setDraftUpdatedNotice(false), 5000);
      }
      
      setCurrentDraft(clientDraft);
    }
  }, [clientDraft, currentDraft, editedFields, lineOfBusiness]);

  const handleProfilePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      f("profilePhoto")(String(ev.target?.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const handleProfilePhotoRemove = () => {
    f("profilePhoto")("");
  };

  const handleDocumentsUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    Promise.all(
      files.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
              resolve({
                name: file.name,
                type: file.type,
                size: file.size,
                data: String(ev.target?.result || ""),
              });
            };
            reader.readAsDataURL(file);
          })
      )
    ).then((uploadedDocs) => {
      setForm((prev) => ({
        ...prev,
        documents: [...(prev.documents || []), ...uploadedDocs],
      }));
    });

    e.target.value = "";
  };

  const handleDocumentRemove = (index) => {
    setForm((prev) => ({
      ...prev,
      documents: (prev.documents || []).filter((_, i) => i !== index),
    }));
  };

  const handlePresetChange = (code) => {
    const next = REGION_PRESETS[code] ?? REGION_PRESETS.GLOBAL;
    setForm((prev) => ({
      ...prev,
      countryCode:   next.code,
      country:       next.code === "GLOBAL" ? "" : next.country,
      stateProvince: "",
      idType:        !isCommercial ? (next.idTypes?.personal?.[0] ?? "") : prev.idType,
      businessType:   isCommercial ? (next.entityTypes?.[0] ?? "") : prev.businessType,
      phone: next.phoneCode ? `${next.phoneCode}` : "",
      nationality: (!editedFields.nationality || !prev.nationality) ? getDefaultNationality(next.code) : prev.nationality,
    }));
    setErrors({});
  };

  const validateStep1 = () => {
    const errs = {};

    if (!isCommercial) {
      // 1. Full Name
      const nameCheck = validateLegalName(form.fullName, false);
      if (!nameCheck.valid) {
        errs.fullName = nameCheck.message;
      }

      // 2. Date of Birth
      if (!form.dob || !String(form.dob).trim()) {
        errs.dob = "Date of birth is required";
      } else {
        const ymd = extractYmd(form.dob);
        if (!ymd || !isValidYmd(ymd)) {
          errs.dob = "Please enter a valid date (e.g. DD-MM-YYYY or YYYY-MM-DD)";
        } else {
          const [y, m, d] = ymd.split("-").map(Number);
          const birthDate = new Date(y, m - 1, d);
          const today = new Date();
          today.setHours(23, 59, 59, 999);
          if (birthDate > today) {
            errs.dob = "Date of birth cannot be in the future";
          } else {
            let age = today.getFullYear() - birthDate.getFullYear();
            const mDiff = today.getMonth() - birthDate.getMonth();
            if (mDiff < 0 || (mDiff === 0 && today.getDate() < birthDate.getDate())) {
              age--;
            }
            if (age < minClientAge) {
              errs.dob = `Primary client must be at least ${minClientAge} years old to hold an insurance policy`;
            } else if (age > 120) {
              errs.dob = "Please enter a valid date of birth (maximum 120 years)";
            } else if (form.dob !== ymd) {
              setForm((prev) => ({ ...prev, dob: ymd }));
            }
            if (form.idNumber && String(form.idNumber).trim()) {
              const crossCheck = verifyIdentityCrossMatch({
                idType: form.idType,
                idNumber: String(form.idNumber).trim(),
                dob: ymd,
                gender: form.gender,
                regionCode: preset.code,
              });
              if (!crossCheck.valid && crossCheck.errors.dob) {
                errs.dob = crossCheck.errors.dob;
                if (!errs.idNumber) errs.idNumber = crossCheck.errors.idNumber || crossCheck.errors.dob;
              }
            }
          }
        }
      }

      // 3. Phone Number with Regional Rules
      if (!form.phone || !form.phone.trim()) {
        errs.phone = "Phone number is required";
      } else {
        const phoneCheck = validateRegionalPhone(form.phone, preset.code);
        if (!phoneCheck.valid) {
          errs.phone = phoneCheck.message;
        }
      }

      // 4. Email with RFC Validation
      if (!form.email || !form.email.trim()) {
        errs.email = "Email address is required";
      } else {
        const emailCheck = validateEmailAddress(form.email);
        if (!emailCheck.valid) {
          errs.email = emailCheck.message;
        }
      }

      // 5. ID Type & Mathematical Checksum / Format Check
      if (!form.idType) {
        errs.idType = "ID type is required";
      }
      if (!form.idNumber || !form.idNumber.trim()) {
        errs.idNumber = "ID number is required";
      } else {
        const idCheck = validateIdNumber(form.idType, form.idNumber, preset.code, false, form.dob, form.gender);
        if (!idCheck.valid) {
          errs.idNumber = idCheck.message;
          if (idCheck.message.includes("Date of Birth") || idCheck.message.includes("birth date") || idCheck.message.includes("Birth year") || idCheck.message.includes("born in") || idCheck.message.includes("NRIC")) {
            errs.dob = idCheck.message;
          }
          if (idCheck.message.toLowerCase().includes("gender")) {
            errs.gender = idCheck.message;
          }
        }
      }

      // 6. Optional EPF / SOCSO / SSN
      if (form.cpfEpfNo && form.cpfEpfNo.trim()) {
        const socsoCheck = validateSocialFundNo(form.cpfEpfNo, preset.code);
        if (!socsoCheck.valid) {
          errs.cpfEpfNo = socsoCheck.message;
        }
      }

      // 7. Optional Nationality
      if (form.nationality && form.nationality.trim()) {
        const natCheck = validateNationality(form.nationality);
        if (!natCheck.valid) {
          errs.nationality = natCheck.message;
        }
      }

      // 8. Optional Occupation
      if (form.occupation && form.occupation.trim()) {
        const occCheck = validateOccupation(form.occupation);
        if (!occCheck.valid) {
          errs.occupation = occCheck.message;
        }
      }

      // 9. Optional Income
      if (form.income !== "" && form.income != null) {
        const incCheck = validateIncome(form.income);
        if (!incCheck.valid) {
          errs.income = incCheck.message;
        }
      }
    } else {
      // Commercial Validation
      const bizCheck = validateLegalName(form.businessName, true);
      if (!bizCheck.valid) {
        errs.businessName = bizCheck.message;
      }

      if (!form.businessType) {
        errs.businessType = "Business type is required";
      }

      const contactCheck = validateLegalName(form.contactPerson, false);
      if (!contactCheck.valid) {
        errs.contactPerson = contactCheck.message;
      }

      // Phone
      if (!form.phone || !form.phone.trim()) {
        errs.phone = "Phone number is required";
      } else {
        const phoneCheck = validateRegionalPhone(form.phone, preset.code);
        if (!phoneCheck.valid) {
          errs.phone = phoneCheck.message;
        }
      }

      // Email
      if (!form.email || !form.email.trim()) {
        errs.email = "Email address is required";
      } else {
        const emailCheck = validateEmailAddress(form.email);
        if (!emailCheck.valid) {
          errs.email = emailCheck.message;
        }
      }

      // Turnover
      if (form.turnover !== "" && form.turnover != null) {
        const incCheck = validateIncome(form.turnover);
        if (!incCheck.valid) {
          errs.turnover = incCheck.message;
        }
      }

      // Primary Corporate Registration (SSM / UEN / EIN / CRN / Trade License)
      const regCheck = validateBusinessRegistration(form.taxId, form.businessType, preset.code);
      if (!regCheck.valid) {
        errs.taxId = regCheck.message;
      }

      // Secondary Tax / SST / GST / VAT Registration
      if (form.sstRegNo && form.sstRegNo.trim()) {
        const sstCheck = validateTaxRegistrationNo(form.sstRegNo, preset.code);
        if (!sstCheck.valid) {
          errs.sstRegNo = sstCheck.message;
        }
      }

      // Website
      if (form.website && form.website.trim()) {
        const webCheck = validateWebsiteUrl(form.website);
        if (!webCheck.valid) {
          errs.website = webCheck.message;
        }
      }

      // Designation
      if (form.designation && form.designation.trim()) {
        const desCheck = validateDesignation(form.designation);
        if (!desCheck.valid) {
          errs.designation = desCheck.message;
        }
      }

      // Insurer
      if (form.insurer && form.insurer.trim()) {
        const insCheck = validateInsurerName(form.insurer);
        if (!insCheck.valid) {
          errs.insurer = insCheck.message;
        }
      }

      // Employees
      if (form.employees !== "" && form.employees != null) {
        const empCheck = validateEmployeeCount(form.employees);
        if (!empCheck.valid) {
          errs.employees = empCheck.message;
        }
      }
    }

    setErrors(errs);

    if (!isValid(errs)) {
      const firstErrorField = Object.keys(errs)[0];
      scrollToFirstError(firstErrorField);
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    const errs = {};

    // Primary Email (if edited on Step 2)
    if (!form.email || !form.email.trim()) {
      errs.email = "Email address is required";
    } else {
      const emailCheck = validateEmailAddress(form.email);
      if (!emailCheck.valid) {
        errs.email = emailCheck.message;
      }
    }

    // Alternate Email
    if (form.altEmail && form.altEmail.trim()) {
      const altEmailCheck = validateEmailAddress(form.altEmail);
      if (!altEmailCheck.valid) {
        errs.altEmail = altEmailCheck.message;
      }
    }

    // Alternate Phone
    if (form.altPhone && form.altPhone.trim()) {
      const altPhoneCheck = validateRegionalPhone(form.altPhone, preset.code);
      if (!altPhoneCheck.valid) {
        errs.altPhone = altPhoneCheck.message;
      }
    }

    // WhatsApp
    if (form.whatsapp && form.whatsapp.trim()) {
      const waCheck = validateRegionalPhone(form.whatsapp, preset.code);
      if (!waCheck.valid) {
        errs.whatsapp = waCheck.message;
      }
    }

    // Street Address Line 1 (Required)
    const addrCheck = validateAddressLine(form.addressLine1);
    if (!addrCheck.valid) {
      errs.addressLine1 = addrCheck.message;
    }

    // City (Required)
    if (!form.city || !form.city.trim()) {
      errs.city = "City is required";
    }

    // Country (Required)
    if (!form.country || !form.country.trim()) {
      errs.country = "Country is required";
    }

    // State / Province (Required if region has states)
    if (preset.states?.length > 0 && (!form.stateProvince || !form.stateProvince.trim())) {
      errs.stateProvince = `${regionLabel} is required`;
    }

    // Postcode / ZIP Validation
    if (form.postalCode && form.postalCode.trim()) {
      const postCheck = validatePostalCode(form.postalCode, preset.code);
      if (!postCheck.valid) {
        errs.postalCode = postCheck.message;
      }
    }

    setErrors(errs);

    if (!isValid(errs)) {
      const firstErrorField = Object.keys(errs)[0];
      scrollToFirstError(firstErrorField);
      return false;
    }
    return true;
  };

  const buildPayload = () => {
  const now = new Date().toISOString();

  const displayName = (isCommercial ? form.businessName : form.fullName) ||
    `${form.firstName || ""} ${form.lastName || ""}`.trim() ||
    form.contactPerson ||
    "Unknown";

  const name = String(displayName || "Unknown").trim();

  const toNumberOrNull = (value) => {
    if (value === "" || value == null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const effectiveId = savedClientIdRef.current || savedClientId || editData?.id;

  return {
    ...form,

    // Canonical identity
    id: effectiveId || undefined,
    name,
    displayName: name,
    fullName: form.fullName || (!isCommercial ? name : ""),
    firstName: !isCommercial
      ? ((form.fullName || name || "").trim().split(/\s+/)[0] || "")
      : ((form.firstName && form.firstName.trim()) || (form.fullName || name || "").trim().split(/\s+/)[0] || ""),
    lastName: !isCommercial
      ? ((form.fullName || name || "").trim().split(/\s+/).slice(1).join(" ") || "")
      : ((form.lastName && form.lastName.trim()) || (form.fullName || name || "").trim().split(/\s+/).slice(1).join(" ") || ""),
    businessName: isCommercial ? (form.businessName || name || "") : (form.businessName || ""),
    contactPerson: form.contactPerson || "",
    clientType: isCommercial ? "Commercial" : "Personal",
    status: editData?.status || form.status || "Active",
    vehicleData: editData?.vehicleData || form.vehicleData || null,
    originLeadId: editData?.originLeadId || form.originLeadId || null,
    originLeadNumber: editData?.originLeadNumber || form.originLeadNumber || null,

    // Contact
    email: form.email || "",
    phone: normalizeDialCodeValue(form.phone, preset.phoneCode),
    altEmail: form.altEmail || "",
    altPhone: normalizeDialCodeValue(form.altPhone, preset.phoneCode, true),
    whatsapp: normalizeDialCodeValue(form.whatsapp, preset.phoneCode, true),
    preferredContactMethod: form.preferredContactMethod || "",
    alternateEmail: form.altEmail || null,
    alternatePhone: normalizeDialCodeValue(form.altPhone, preset.phoneCode, true),
    preferredContact: form.preferredContactMethod || null,

    // Personal
    dob: form.dob || null,
    dateOfBirth: form.dob || null,
    gender: form.gender || null,
    maritalStatus: form.maritalStatus || null,
    nationality: form.nationality || null,
    cpfEpfNo: form.cpfEpfNo || null,
    idType: form.idType || null,
    idNumber: form.idNumber || null,
    licenseNumber: form.licenseNumber || form.licenseNum || form.driversLicense || editData?.licenseNumber || editData?.licenseNum || editData?.drivingLicense || null,
    licenseNum: form.licenseNumber || form.licenseNum || form.driversLicense || editData?.licenseNumber || editData?.licenseNum || editData?.drivingLicense || null,
    occupation: !isCommercial ? (form.occupation || null) : (form.designation || form.occupation || null),
    income: toNumberOrNull(form.income),
    incomeSource: form.incomeSource || null,

    // Commercial
    businessType: form.businessType || null,
    registrationNumber: isCommercial ? (form.taxId || form.registrationNumber || null) : (form.registrationNumber || null),
    sstRegNo: form.sstRegNo || null,
    taxId: isCommercial ? (form.sstRegNo || form.taxId || null) : (form.taxId || null),
    turnover: toNumberOrNull(form.turnover),
    annualTurnover: toNumberOrNull(form.turnover),
    employees: toNumberOrNull(form.employees),
    numEmployees: toNumberOrNull(form.employees),
    registeredName: isCommercial ? (form.registeredName || form.businessName || name || null) : (form.registeredName || null),
    incorporationDate: form.incorporationDate || null,
    designation: isCommercial ? (form.designation || null) : (form.occupation || form.designation || null),
    website: form.website || null,
    industry: form.industry || null,

    // Address
    address: form.addressLine1 || null,
    addressLine1: form.addressLine1 || null,
    addressLine2: form.addressLine2 || null,
    city: form.city || null,
    state: form.stateProvince || form.state || null,
    stateProvince: form.stateProvince || null,
    postalCode: form.postalCode || null,
    country: form.country || null,
    tags: typeof form.tags === "string" ? form.tags : "",
    referredBy: form.referredBy || null,
    preferredInsurer: (form.preferredInsurer || "").trim() || null,
    currentInsurer: (form.currentInsurer || "").trim() || null,
    internalNotes: form.notes || null,
    underwritingNotes: form.notes || null,

    // Region and misc
    regulator: preset.regulator || null,
    regulatorId: (isCommercial ? (form.taxId || form.registrationNumber) : form.idNumber) || null,
    premium: toNumberOrNull(form.premium),
    notes: form.notes || "",
    insurer: (form.preferredInsurer || "").trim() || null,
    documents: form.documents || [],

    // UI helpers
    photo: form.profilePhoto || form.photo || "",
    isVip: Boolean(form.isVip),
    vip: Boolean(form.isVip),
    lineOfBusiness: isCommercial ? "Commercial" : "Personal",
    currency,
    taxLabel:   preset.taxLabel,
    taxRate:    preset.taxRate,
    phoneCode:  preset.phoneCode,
    dateFormat: preset.dateFormat,

    // End-to-end AI audit payload (for feedback loop & rules tuning)
    ...(currentDraft?._meta ? {
      _aiAudit: {
        sourceDocumentId: currentDraft.sourceDocumentId || null,
        clientType: isCommercial ? "commercial" : "personal",
        originalDraft: currentDraft,
        confidenceByField: currentDraft._meta.confidenceByField || {},
        finalFormState: { ...form },
        humanEditedFields: Object.keys(editedFields)
      }
    } : {}),

    createdAt:  editData?.createdAt ?? now,
    updatedAt:  now,
    customFields: { ...(form.customFields || {}) },
    ...(form.customFields || {}),
  };
};

  // ── handleSave ────────────────────────────────────────────────────────────
   // mode: "save" | "auto" | "commercial" | "dwelling" | "quote"
  const handleSave = async (mode = "save") => {
    // Prevent duplicate triggers if save is already in flight
    if (isSavingRef.current) return;

    // Validate step 2 before saving
    if (!validateStep2()) return;

    isSavingRef.current = true;
    setIsSaving(true);

    const payload = buildPayload();

    try {
      const rawEffectiveId = savedClientIdRef.current || savedClientId || editData?.id || payload.id;
      let matchedExistingId = null;
      if (!rawEffectiveId) {
        const allStoreClients = useAppStore.getState().clients || [];
        const normIdNum = String(payload.idNumber || "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
        const normRegNo = String(payload.registrationNumber || payload.taxId || "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
        const foundExisting = allStoreClients.find((c) => {
          const cId = String(c.idNumber || "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
          const cReg = String(c.registrationNumber || c.taxId || "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
          return (normIdNum && cId && cId === normIdNum) || (normRegNo && cReg && cReg === normRegNo);
        });
        if (foundExisting?.id) matchedExistingId = foundExisting.id;
      }

      const effectiveId = rawEffectiveId || matchedExistingId;
      const isAlreadyPersisted = Boolean(effectiveId);

      let savedClient = payload;

      if (isAlreadyPersisted && typeof updateClient === "function") {
        savedClient = await updateClient(effectiveId, { ...payload, id: effectiveId });
      } else if (typeof addClient === "function") {
        savedClient = await addClient(payload);
      }

      const confirmedId = savedClient?.id || effectiveId || payload.id;
      const confirmedName = savedClient?.displayName || payload.displayName || savedClientName;

      if (confirmedId) {
        savedClientIdRef.current = confirmedId;
        setSavedClientId(confirmedId);
      }
      if (confirmedName) {
        setSavedClientName(confirmedName);
      }
      if (typeof setSelectedClient === "function") {
        setSelectedClient(savedClient || { ...payload, id: confirmedId });
      }

      // Record human corrections if this came from an AI draft
      if (currentDraft && currentDraft._provenance) {
        try {
          const aiKeys = {
            fullName: ["insuredName"],
            businessName: ["insuredName"],
            idNumber: ["nricOrId"],
            addressLine1: ["address", "fullAddress", "propertyAddress"],
            phone: ["phone"],
            email: ["email"],
          };

          const correctionsToInsert = [];

          for (const formKey of Object.keys(editedFields)) {
            const keysToLookup = aiKeys[formKey] || [formKey];
            let matchedProvKey = null;
            let provData = null;

            for (const k of keysToLookup) {
              if (currentDraft._provenance[k]) {
                matchedProvKey = k;
                provData = currentDraft._provenance[k];
                break;
              }
            }

            if (provData) {
              const finalValue = String(payload[formKey] || "").trim();
              const originalAiValue = String(provData.originalAiValue || "").trim();

              if (finalValue !== originalAiValue) {
                correctionsToInsert.push({
                  documentId: currentDraft.sourceDocumentId,
                  parserRunId: null, // Ideally we track this if we had it in _meta
                  fieldKey: matchedProvKey,
                  originalValue: originalAiValue,
                  correctedValue: finalValue,
                });
              }
            }
          }

          if (correctionsToInsert.length > 0) {
            dbInsertHumanCorrections(correctionsToInsert).catch((err) => {
              console.error("Failed to insert human corrections", err);
            });
          }
        } catch (err) {
          console.error("Error calculating human corrections", err);
        }
      }

      // For quote mode, store the client info and open modal
      if (mode === "quote") {
        setShowQuoteModal(true);
        return;
      }

      // routing logic stays the same
      if (mode === "commercial") {
        const cId = confirmedId;
        const cName = confirmedName;
        if (typeof setActiveClientId === "function") setActiveClientId(cId);
        useAppStore.setState({ activeClientId: cId });
        if (typeof setPolicyDraft === "function") {
          setPolicyDraft({
            clientId: cId,
            clientName: cName,
            policyType: "commercial",
            targetPage: "CommercialLines",
            sourcePage: "CommercialLines",
            editingPolicy: null,
            forceNewDraftId: true,
            currentStep: 0,
            savedAt: new Date().toISOString(),
          });
        }
      }

      const destinations = {
        auto:       "AutoQuote",
        dwelling:   "AutoQuote",
        commercial: "CommercialLines",
        save:       "Clients",
      };
      const dest = destinations[mode] ?? "Clients";
      showToast("Client saved successfully", "success");
      if (typeof setActivePage === "function") setActivePage(dest);
      else if (mode === "save") onBack?.();

      setSaved(mode);
      setTimeout(() => setSaved(""), 1600);
    } catch (err) {
      showToast("Save failed: " + (err?.message || String(err)), "error");
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  // ── handleQuoteTypeSelect ──────────────────────────────────────────────────
  const handleQuoteTypeSelect = (selection) => {
    setShowQuoteModal(false);

    const policyType = typeof selection === "string" ? selection : selection?.policyType;
    const targetPage = typeof selection === "string" ? "AutoQuote" : selection?.targetPage || "AutoQuote";

    const effectiveClientId = savedClientIdRef.current || savedClientId || editData?.id;
    const effectiveClientName = savedClientName || form.fullName || form.name || editData?.name || "";

    // Lookup lead or client vehicleData to prefill quote
    const allLeads = useAppStore.getState().leads || [];
    const matchedLead = allLeads.find((l) =>
      (effectiveClientId && l.matchedClientId === effectiveClientId) ||
      (editData?.originLeadId && l.id === editData.originLeadId) ||
      (editData?.id && l.matchedClientId === editData.id)
    );

    let vData = editData?.vehicleData || form.vehicleData;
    if (!vData && editData?.data) {
      try {
        const parsed = typeof editData.data === "string" ? JSON.parse(editData.data) : editData.data;
        vData = parsed?.vehicleData;
      } catch {}
    }
    let leadParsed = {};
    if (matchedLead) {
      try {
        leadParsed = typeof matchedLead.data === "string" ? JSON.parse(matchedLead.data) : (matchedLead.data || {});
      } catch {}
    }
    if (!vData && matchedLead) {
      vData = {
        vehiclePlate: matchedLead.vehiclePlate || leadParsed.vehiclePlate,
        vehicleMake: matchedLead.vehicleMake || leadParsed.vehicleMake,
        vehicleModel: matchedLead.vehicleModel || matchedLead.riskSummary || leadParsed.vehicleModel,
        vehicleYear: matchedLead.vehicleYear || leadParsed.vehicleYear,
        engineNo: matchedLead.engineNo || leadParsed.engineNo,
        chassisNo: matchedLead.chassisNo || leadParsed.chassisNo,
        sumInsured: matchedLead.sumInsured || leadParsed.sumInsured,
        ncd: matchedLead.ncd || leadParsed.ncd,
        coverageType: matchedLead.coverageType || leadParsed.coverageType,
        windscreen: matchedLead.windscreen || leadParsed.windscreen,
        specialPerils: matchedLead.specialPerils || leadParsed.specialPerils,
        llop: matchedLead.llop || leadParsed.llop,
        effectiveDate: matchedLead.effectiveDate || leadParsed.effectiveDate,
        expiryDate: matchedLead.expiryDate || leadParsed.expiryDate,
        cubicCapacity: matchedLead.cubicCapacity || leadParsed.cubicCapacity,
      };
    }

    const resolvedName = (form.fullName || form.businessName || form.name || savedClientName || "").trim();
    const nameParts = resolvedName.split(/\s+/);
    const fName = nameParts[0] || (form.firstName && form.firstName.trim()) || "";
    const lName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : ((form.lastName && form.lastName.trim()) || "");
    const idNum = form.idNumber || editData?.idNumber || matchedLead?.icNumber || "";

    const rawWs = vData?.windscreen || matchedLead?.windscreen || "";
    const wsNum = parseFloat(String(rawWs).replace(/,/g, ""));
    const hasPerils = Boolean(vData?.specialPerils || matchedLead?.specialPerils);
    const hasLlop = Boolean(vData?.llop || matchedLead?.llop);
    const covType = vData?.coverageType || matchedLead?.coverageType || "Comprehensive";
    const cleanNcd = String(vData?.ncd || matchedLead?.ncd || "0").replace("%", "").trim();

    const hasVehicle = Boolean(vData?.vehiclePlate || vData?.vehicleMake || vData?.vehicleModel || matchedLead?.vehiclePlate);
    const prefilledVehicle = hasVehicle ? {
      id: crypto.randomUUID(),
      vehicleRegNo: (vData?.vehiclePlate || matchedLead?.vehiclePlate || "").toUpperCase().trim(),
      make: vData?.vehicleMake || matchedLead?.vehicleMake || "",
      model: vData?.vehicleModel || matchedLead?.vehicleModel || matchedLead?.riskSummary || "",
      year: vData?.vehicleYear || matchedLead?.vehicleYear || "",
      ncd: cleanNcd,
      engineNo: vData?.engineNo || matchedLead?.engineNo || "",
      chassisNo: vData?.chassisNo || matchedLead?.chassisNo || "",
      cubicCapacity: vData?.cubicCapacity || matchedLead?.cubicCapacity || "",
      marketValue: String(vData?.sumInsured || matchedLead?.sumInsured || ""),
      ownership: "Owned",
      primaryUse: "Personal",
      use: "Private Car",
      coverType: covType,
    } : null;

    const initialQuoteSeed = normalizeQuoteSeed({
      setup: {
        policyType,
        refNum: "",
        effectiveDate: vData?.effectiveDate || matchedLead?.effectiveDate || "",
        expiryDate: vData?.expiryDate || matchedLead?.expiryDate || "",
      },
      policy: {
        policyType,
        insured_name: resolvedName,
        insured_phone: form.phone || editData?.phone || matchedLead?.phone || "",
        insured_email: form.email || editData?.email || matchedLead?.email || "",
        insured_ic: idNum,
        insured_address: form.addressLine1 || editData?.address || matchedLead?.address || "",
        insured_city: form.city || editData?.city || matchedLead?.city || "",
        insured_state: form.stateProvince || editData?.state || matchedLead?.state || "",
        insured_postcode: form.postalCode || editData?.postalCode || matchedLead?.postalCode || "",
        effectiveDate: vData?.effectiveDate || matchedLead?.effectiveDate || "",
        expiryDate: vData?.expiryDate || matchedLead?.expiryDate || "",
        ncd: cleanNcd,
      },
      drivers: {
        drivers: [
          {
            id: crypto.randomUUID(),
            firstName: fName,
            lastName: lName,
            dob: form.dob || editData?.dob || matchedLead?.dob || "",
            gender: form.gender || editData?.gender || matchedLead?.gender || "Male",
            maritalStatus: form.maritalStatus || editData?.maritalStatus || "Single",
            occupation: form.occupation || editData?.occupation || "",
            driverIcNo: idNum,
            icNumber: idNum,
            relationship: "Named Insured",
            yearsLicensed: "",
            licenseNumber: form.licenseNumber || form.licenseNum || form.driversLicense || editData?.licenseNumber || editData?.licenseNum || editData?.drivingLicense || editData?.driverLicenseNo || matchedLead?.licenseNumber || matchedLead?.licenseNum || leadParsed?.licenseNumber || (form.idType === "Driver License" ? idNum : "") || "",
            licenseNum: form.licenseNumber || form.licenseNum || form.driversLicense || editData?.licenseNumber || editData?.licenseNum || editData?.drivingLicense || editData?.driverLicenseNo || matchedLead?.licenseNumber || matchedLead?.licenseNum || leadParsed?.licenseNumber || (form.idType === "Driver License" ? idNum : "") || "",
          }
        ],
        vehicles: prefilledVehicle ? [prefilledVehicle] : [],
      },
      incidents: {},
      coverage: {
        comprehensive: "500",
        coverType: covType,
        windscreen: Number.isFinite(wsNum) && wsNum > 0 ? String(wsNum) : "",
        specialPerils: hasPerils,
        llop: hasLlop,
      },
      business: {
        businessName: form.businessName || resolvedName,
        registrationNumber: form.taxId || form.registrationNumber || editData?.registrationNumber || "",
        taxId: form.sstRegNo || form.taxId || editData?.taxId || "",
        sstRegNo: form.sstRegNo || editData?.sstRegNo || "",
        businessType: form.businessType || editData?.businessType || "",
        industry: form.industry || editData?.industry || "",
        annualTurnover: form.turnover || form.annualTurnover || editData?.annualTurnover || "",
        numEmployees: form.employees || form.numEmployees || editData?.numEmployees || "",
        contactPerson: form.contactPerson || editData?.contactPerson || "",
        designation: form.designation || editData?.designation || "",
        website: form.website || editData?.website || "",
        incorporationDate: form.incorporationDate || editData?.incorporationDate || "",
      },
      assets: {},
      liability: {},
    });

    const latestStoreClients = useAppStore.getState().clients || [];
    const latestSavedClient = (effectiveClientId && latestStoreClients.find((c) => String(c.id) === String(effectiveClientId))) || null;
    if (latestSavedClient && typeof setSelectedClient === "function") {
      setSelectedClient(latestSavedClient);
    }

    if (typeof setPolicyDraft === "function") {
      setPolicyDraft({
        clientId: effectiveClientId,
        clientName: effectiveClientName,
        policyType,
        targetPage,
        sourcePage: targetPage,
        editingPolicy: null,
        needsTxTypePrompt: false,
        forceNewDraftId: true,
        quoteData: initialQuoteSeed,
        currentStep: 0,
        savedAt: new Date().toISOString(),
      });
    }
    if (typeof setActiveClientId === "function") {
      setActiveClientId(effectiveClientId);
    }
    useAppStore.setState({ activeClientId: effectiveClientId });

    if (typeof setActivePage === "function") {
      setActivePage(targetPage);
    }
  };

  const lineBadgeStyle = isCommercial
    ? { background: "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)", color: "hsl(var(--primary))" }
    : { background: "color-mix(in srgb, #22c55e 12%, transparent)",             color: "#22c55e" };

  return (
    <div className="flex h-full flex-col bg-background">

      {/* ── Top Header Bar ── */}
      <div className="shrink-0 border-b border-border bg-card/90 backdrop-blur-xs px-6 py-3.5">
        <div className="flex flex-col gap-3.5">
          {/* Top Row: Navigation + Title + Line Switcher + Regulatory Badges */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            
            {/* Left: Back Button + Breadcrumbs & Title */}
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => (step === 1 ? onBack?.() : setStep(1))}
                title={step === 1 ? "Cancel and return" : "Back to Step 1"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-all cursor-pointer shadow-2xs"
              >
                <ArrowLeft size={16} weight="bold" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <span>Clients</span>
                  <CaretRight size={10} className="text-muted-foreground/50 shrink-0" />
                  <span className="text-foreground/80">{isEdit ? "Edit Client" : "Onboarding"}</span>
                </div>
                <h1 className="text-base font-bold text-foreground leading-tight truncate">
                  {isEdit ? (form.fullName || form.businessName || "Edit Client Profile") : (isCommercial ? "New Commercial Client" : "New Personal Client")}
                </h1>
              </div>
            </div>

            {/* Center / Right: Line of Business Switcher + Jurisdiction Context */}
            <div className="flex items-center gap-3">
              {/* Line of Business Segmented Switcher */}
              {!isEdit && setLineOfBusiness ? (
                <div className="flex items-center rounded-lg bg-background p-1 border border-border shadow-2xs">
                  <button
                    type="button"
                    onClick={() => {
                      if (isCommercial) {
                        setForm((prev) => ({
                          ...prev,
                          fullName: prev.fullName || prev.businessName || "",
                        }));
                        setLineOfBusiness("personal");
                      }
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      !isCommercial
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <User size={13} weight={!isCommercial ? "bold" : "regular"} />
                    <span>Personal Lines</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!isCommercial) {
                        setForm((prev) => ({
                          ...prev,
                          businessName: prev.businessName || prev.fullName || "",
                        }));
                        setLineOfBusiness("commercial");
                      }
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      isCommercial
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Buildings size={13} weight={isCommercial ? "bold" : "regular"} />
                    <span>Commercial Lines</span>
                  </button>
                </div>
              ) : isEdit ? (
                <span className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold border border-border" style={lineBadgeStyle}>
                  {isCommercial ? <Buildings size={13} weight="bold" /> : <User size={13} weight="bold" />}
                  {isCommercial ? "Commercial Lines" : "Personal Lines"}
                </span>
              ) : null}

              {/* KYC Underwriting Readiness Score */}
              <div className="hidden sm:flex items-center">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  kycScore === 100
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                    : kycScore >= 60
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                    : "bg-background/80 border-border text-muted-foreground"
                }`}>
                  <Sparkle size={12} weight={kycScore === 100 ? "fill" : "bold"} />
                  <span>KYC {kycScore}%</span>
                </span>
              </div>

              {/* Regional Context Badges (Formatted correctly, e.g. SST 8%) */}
              <div className="hidden sm:flex items-center gap-1.5">
                {preset.regulator && (
                  <span className="rounded-md border border-border bg-background/80 px-2 py-1 text-[11px] font-medium text-muted-foreground shadow-2xs">
                    {preset.regulator}
                  </span>
                )}
                {preset.taxLabel && (
                  <span className="rounded-md border border-border bg-background/80 px-2 py-1 text-[11px] font-medium text-muted-foreground shadow-2xs">
                    {preset.taxLabel} {preset.taxRate >= 1 ? `${preset.taxRate}%` : `${(preset.taxRate * 100).toFixed(0)}%`}
                  </span>
                )}
                <span className="rounded-md border border-border bg-background/80 px-2 py-1 text-[11px] font-medium text-muted-foreground shadow-2xs">
                  {activeCurrencySymbol} ({currency})
                </span>
              </div>
            </div>

          </div>

          {/* Bottom Row: Modern Sleek 2-Step Stepper Bar */}
          <div className="flex items-center gap-2 pt-1 border-t border-border/50">
            {/* Step 1 Pill/Tab */}
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                step === 1
                  ? "bg-primary/10 text-primary border border-primary/30 shadow-2xs"
                  : step > 1
                  ? "bg-background text-foreground border border-border hover:bg-muted/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                step === 1
                  ? "bg-primary text-primary-foreground"
                  : step > 1
                  ? "bg-emerald-500 text-white"
                  : "bg-muted text-muted-foreground"
              }`}>
                {step > 1 ? <Check size={11} weight="bold" /> : "1"}
              </span>
              <span>{isCommercial ? "Business Identity & KYC" : "Personal Identity & KYC"}</span>
            </button>

            {/* High-Contrast Bold Chevron Divider */}
            <CaretRight size={13} weight="bold" className="text-muted-foreground shrink-0 mx-1" />

            {/* Step 2 Pill/Tab */}
            <button
              type="button"
              onClick={() => {
                if (step === 1) {
                  if (validateStep1()) setStep(2);
                } else {
                  setStep(2);
                }
              }}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                step === 2
                  ? "bg-primary/10 text-primary border border-primary/30 shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                step === 2
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}>
                2
              </span>
              <span>Address, Contact Channels & Notes</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Form body ── */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="flex flex-col gap-5 w-full">
        
          {registryNotice && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-400 font-medium">
              <div className="flex items-center gap-2">
                <CheckCircle size={16} weight="fill" className="shrink-0" />
                <span>{registryNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setRegistryNotice(null)}
                className="text-emerald-400/70 hover:text-emerald-300 font-bold ml-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {draftUpdatedNotice && (
            <div className="flex items-center gap-2 rounded-md border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-700 dark:text-green-400 font-medium">
              <Sparkle size={16} weight="fill" />
              <span>AI draft updated. Unedited fields were refreshed.</span>
            </div>
          )}

          {!draftUpdatedNotice && hasAIPrefill && (
            <div className="flex items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-foreground">
              <Sparkle size={16} className="text-primary" weight="fill" />
              <span>Fields marked <strong>AI</strong> were prefilled from uploaded documents. Review before saving.</span>
            </div>
          )}

          {/* STEP 1 — Personal */}
          {step === 1 && !isCommercial && (
            <>
              <Section icon={<User size={18} />} title="Personal details" subtitle={
                `ID types for this region: ${(
                  Array.isArray(preset.idTypes)
                    ? preset.idTypes
                    : (preset.idTypes?.personal || preset.idTypes?.commercial || [])
                ).join(", ")}`
              }>
                <ProfilePhotoField
                  value={form.profilePhoto}
                  onUpload={handleProfilePhotoUpload}
                  onRemove={handleProfilePhotoRemove}
                  title="Client Photo"
                />
                <FormField label="Full Name" name="fullName" type="text" value={form.fullName} onChange={(e) => f("fullName")(e.target.value)} onBlur={handleBlur("fullName")} required placeholder={getNamePlaceholder(preset.code)} error={errors.fullName} aiConfidence={getAiConfidence("fullName")} maxLength={70} hint={fieldSource.fullName === 'fallback' ? 'Auto-filled from extracted name, please verify' : "Letters only (Full legal name as in ID/Passport, max 70 chars)"} />
                <FormField
                  label="Date of Birth"
                  name="dob"
                  type="date"
                  value={form.dob}
                  min={minDob}
                  max={maxDob}
                  onChange={(e) => f("dob")(e.target.value)}
                  onBlur={handleBlur("dob")}
                  required
                  error={errors.dob}
                  hint={`Must be at least ${minClientAge} years old`}
                  action={
                    idSyncInfo?.canSyncDob ? (
                      <button
                        type="button"
                        onClick={() => f("dob")(idSyncInfo.extractedDob)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 border border-amber-500/30 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                        title={`Sync with ${form.idType || "ID"}: ${idSyncInfo.extractedDob}`}
                      >
                        <ArrowsClockwise size={11} weight="bold" />
                        <span>Sync ID ({idSyncInfo.extractedDob})</span>
                      </button>
                    ) : null
                  }
                />
                <FormField
                  label="Gender"
                  name="gender"
                  type="select"
                  value={form.gender}
                  onChange={(e) => f("gender")(e.target.value)}
                  onBlur={handleBlur("gender")}
                  options={[
                    { value: "Male", label: "Male" },
                    { value: "Female", label: "Female" },
                    { value: "Other", label: "Other" },
                  ]}
                  placeholder="Select Gender"
                  error={errors.gender}
                  action={
                    idSyncInfo?.canSyncGender ? (
                      <button
                        type="button"
                        onClick={() => f("gender")(idSyncInfo.extractedGender)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 border border-amber-500/30 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                        title={`Sync with ${form.idType || "ID"}: ${idSyncInfo.extractedGender}`}
                      >
                        <ArrowsClockwise size={11} weight="bold" />
                        <span>Sync ID ({idSyncInfo.extractedGender})</span>
                      </button>
                    ) : null
                  }
                />
                <FormField label="Phone Number" name="phone" type="phone" value={form.phone} onChange={(e) => f("phone")(e.target.value)} onBlur={handleBlur("phone")} required placeholder={REGIONAL_PHONE_RULES[preset.code]?.placeholder || "11-1234 5678"} error={errors.phone} prefix={preset.phoneCode} duplicateWarning={duplicateWarnings.phone} aiConfidence={getAiConfidence("phone")} maxLength={REGIONAL_PHONE_RULES[preset.code]?.maxLength ? REGIONAL_PHONE_RULES[preset.code].maxLength + 4 : 15} hint={REGIONAL_PHONE_RULES[preset.code]?.formatHint || "Numbers only"} />
                <FormField label="Email" name="email" type="email" value={form.email} onChange={(e) => f("email")(e.target.value)} onBlur={handleBlur("email")} required placeholder="name@example.com" error={errors.email} duplicateWarning={duplicateWarnings.email} aiConfidence={getAiConfidence("email")} maxLength={80} hint="Primary contact email (max 80 chars)" />
                <FormField label="ID Type" name="idType" type="select" value={form.idType} onChange={(e) => f("idType")(e.target.value)} onBlur={handleBlur("idType")} required options={
                  (preset.idTypes?.personal || []).map(opt => ({ value: opt, label: opt }))
                } placeholder={getIdTypePlaceholder(preset)} error={errors.idType} />
                <FormField
                  label={form.idType || "ID Number"}
                  name="idNumber"
                  type="text"
                  value={form.idNumber}
                  onChange={(e) => f("idNumber")(e.target.value)}
                  onBlur={handleBlur("idNumber")}
                  required
                  placeholder={
                    form.idType === "MyKad" ? "e.g. 950812-14-5231" :
                    form.idType === "Emirates ID" ? "e.g. 784-1995-1234567-1" :
                    form.idType === "SSN" ? "e.g. 123-45-6789" :
                    (form.idType === "Driver License" && preset.code === "US") ? "e.g. D1234567" :
                    "Document number"
                  }
                  error={errors.idNumber}
                  duplicateWarning={duplicateWarnings.idNumber}
                  autoDetectedBadge={
                    (!idSyncInfo?.hasDobMismatch && !idSyncInfo?.hasGenderMismatch) ? (
                      idSyncInfo?.extractedDob
                        ? (idSyncInfo.extractedGender ? `Auto-detected: DOB ${idSyncInfo.extractedDob} • ${idSyncInfo.extractedGender}` : `Auto-detected: DOB ${idSyncInfo.extractedDob}`)
                        : (idSyncInfo?.extractedBirthYear ? `Auto-detected: Birth Year ${idSyncInfo.extractedBirthYear}` : null)
                    ) : null
                  }
                  aiConfidence={getAiConfidence("idNumber")}
                  maxLength={getPersonalIdMaxLength(form.idType, preset.code)}
                  hint={getPersonalIdHint(form.idType, preset.code)}
                />
                {!(preset.code === "US" && form.idType === "SSN") && (
                  <FormField
                    label={getSocialFundLabel(preset.code)}
                    name="cpfEpfNo"
                    type="text"
                    value={form.cpfEpfNo}
                    onChange={(e) => f("cpfEpfNo")(e.target.value)}
                    onBlur={handleBlur("cpfEpfNo")}
                    placeholder={getSocialFundPlaceholder(preset.code)}
                    error={errors.cpfEpfNo}
                    maxLength={getSocialFundMaxLength(preset.code)}
                    hint={getSocialFundHint(preset.code)}
                  />
                )}
                <FormField label="Nationality" name="nationality" type="text" value={form.nationality} onChange={(e) => f("nationality")(e.target.value)} onBlur={handleBlur("nationality")} placeholder={getNationalityPlaceholder(preset.code)} error={errors.nationality} maxLength={50} hint="Letters only (Citizenship, max 50 chars)" />
                <FormField label="Occupation" name="occupation" type="text" value={form.occupation} onChange={(e) => f("occupation")(e.target.value)} onBlur={handleBlur("occupation")} placeholder="e.g. Engineer, Teacher" error={errors.occupation} maxLength={60} hint="Letters only (Job title, max 60 chars)" />
                <FormField label="Annual Income" name="income" type="decimal" value={form.income} onChange={(e) => f("income")(e.target.value)} onBlur={handleBlur("income")} placeholder="0" prefix={activeCurrencySymbol} error={errors.income} maxLength={14} hint={`Numbers only (Annual income in ${activeCurrencySymbol}, max 999,999,999)`} />
                <CustomFieldsRenderer section="personal" appliesTo={isCommercial ? ["client", "commercial"] : ["client", "personal"]} values={form.customFields} onChange={handleCustomFieldChange} errors={errors} />
              </Section>

              <Section icon={<IdentificationCard size={18} />} title="Documents" subtitle="Upload KYC and supporting documents">
                <DocumentsField
                  documents={form.documents}
                  onUpload={handleDocumentsUpload}
                  onRemove={handleDocumentRemove}
                  title="Client Documents"
                />
              </Section>
            </>
          )}

          {/* STEP 1 — Commercial */}
          {step === 1 && isCommercial && (
            <>
              <Section
                icon={<Buildings size={18} />}
                title="Business identity"
                subtitle={`Business types for this region: ${(preset.businessTypes || []).join(", ")}`}
              >
                <div className="col-span-2 w-full">
                  <ProfilePhotoField
                    value={form.profilePhoto}
                    onUpload={handleProfilePhotoUpload}
                    onRemove={handleProfilePhotoRemove}
                    title="Business Logo / Photo"
                  />
                </div>

                <FormField
                  label="Business Name"
                  name="businessName"
                  type="text"
                  required
                  value={form.businessName}
                  onChange={(e) => f("businessName")(e.target?.value)}
                  onBlur={handleBlur("businessName")}
                  placeholder="e.g. Apple Inc. or ACME Trading"
                  error={errors.businessName}
                  aiConfidence={getAiConfidence("businessName")}
                  maxLength={100}
                  hint={fieldSource.businessName === 'fallback' ? 'Auto-filled from extracted name, please verify' : "Operating trading name (max 100 chars)"}
                  action={
                    preset.code === "US" ? (
                      <button
                        type="button"
                        onClick={handleSecLookup}
                        disabled={secLookupLoading}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
                        title="Query official SEC EDGAR registry for legal corporate name, EIN, and official address"
                      >
                        <ShieldCheck size={14} weight="bold" />
                        <span>{secLookupLoading ? "Querying SEC..." : "SEC / IRS Lookup"}</span>
                      </button>
                    ) : null
                  }
                />
                <FormField label="Registered Name" name="registeredName" type="text" value={form.registeredName} onChange={(e) => f("registeredName")(e.target?.value)} onBlur={handleBlur("registeredName")} placeholder="Legal entity name" maxLength={100} hint="Official registered legal entity name (max 100 chars)" />

                <FormField label="Business Type" name="businessType" type="select" required value={form.businessType} onChange={(e) => f("businessType")(e.target?.value)} onBlur={handleBlur("businessType")} options={(preset.businessTypes || []).map((b) => ({ value: b, label: b }))} placeholder="Select Type" error={errors.businessType} hint={`Entity types for ${preset.country}: ${(preset.businessTypes || []).join(", ")}`} />
                <FormField label="Industry / Nature of Business" name="industry" type="text" value={form.industry || ""} onChange={(e) => f("industry")(e.target?.value)} onBlur={handleBlur("industry")} placeholder="e.g. Logistics & Warehousing, Technology, Retail" maxLength={100} hint="Industry sector or trade activity (max 100 chars)" />
                <FormField label="Contact Person" name="contactPerson" type="text" required value={form.contactPerson} onChange={(e) => f("contactPerson")(e.target?.value)} onBlur={handleBlur("contactPerson")} placeholder="Primary representative name" error={errors.contactPerson} maxLength={70} hint="Letters only (Authorized corporate representative, max 70 chars)" />

                <FormField label="Phone Number" name="phone" type="phone" required value={form.phone} onChange={(e) => f("phone")(e.target?.value)} onBlur={handleBlur("phone")} placeholder={REGIONAL_PHONE_RULES[preset.code]?.placeholder || "11-1234 5678"} error={errors.phone} prefix={preset.phoneCode} duplicateWarning={duplicateWarnings.phone} aiConfidence={getAiConfidence("phone")} maxLength={REGIONAL_PHONE_RULES[preset.code]?.maxLength ? REGIONAL_PHONE_RULES[preset.code].maxLength + 4 : 15} hint={REGIONAL_PHONE_RULES[preset.code]?.formatHint || "Numbers only"} />
                <FormField label="Email" name="email" type="email" required value={form.email} onChange={(e) => f("email")(e.target?.value)} onBlur={handleBlur("email")} placeholder="name@example.com" error={errors.email} duplicateWarning={duplicateWarnings.email} aiConfidence={getAiConfidence("email")} maxLength={80} hint="Official company email address (max 80 chars)" />

                <FormField 
                  label={getBusinessIdLabel(preset.code)} 
                  name="taxId" 
                  type="text" 
                  required={/sdn\s*bhd|bhd|llc|ltd|inc|pte|corp|corporation|public\s*limited|private\s*limited|llp/i.test(form.businessType)} 
                  value={form.taxId} 
                  onChange={(e) => f("taxId")(e.target?.value)} 
                  onBlur={handleBlur("taxId")} 
                  placeholder={getBusinessIdPlaceholder(preset.code)} 
                  error={errors.taxId} 
                  maxLength={getBusinessIdMaxLength(preset.code)}
                  hint={errors.taxId ? undefined : (/sdn\s*bhd|bhd|llc|ltd|inc|pte|corp|corporation|public\s*limited|private\s*limited|llp/i.test(form.businessType) ? `Required • ${getBusinessIdHint(preset.code)}` : getBusinessIdHint(preset.code))}
                />
                <FormField 
                  label={getTaxRegLabel(preset.code)} 
                  name="sstRegNo" 
                  type="text" 
                  value={form.sstRegNo} 
                  onChange={(e) => f("sstRegNo")(e.target?.value)} 
                  onBlur={handleBlur("sstRegNo")} 
                  placeholder={getTaxRegPlaceholder(preset.code)} 
                  error={errors.sstRegNo} 
                  maxLength={getTaxRegMaxLength(preset.code)}
                  hint={getTaxRegHint(preset.code)}
                />
                <FormField label={getAnnualRevenueLabel(preset.code)} name="turnover" type="decimal" value={form.turnover} onChange={(e) => f("turnover")(e.target?.value)} onBlur={handleBlur("turnover")} placeholder="0" prefix={activeCurrencySymbol} error={errors.turnover} maxLength={14} hint={`Numbers only (Annual gross revenue in ${activeCurrencySymbol}, max 999,999,999)`} />

                <FormField label="No. of Employees" name="employees" type="number" value={form.employees} onChange={(e) => f("employees")(e.target?.value)} onBlur={handleBlur("employees")} placeholder="0" error={errors.employees} maxLength={6} max={250000} hint="Numbers only (Total headcount, max 250,000)" />
                <FormField label="Current Insurer" name="currentInsurer" type="text" value={form.currentInsurer || ""} onChange={(e) => f("currentInsurer")(e.target?.value)} onBlur={handleBlur("currentInsurer")} placeholder={getCurrentInsurerPlaceholder(preset.code)} error={errors.currentInsurer} maxLength={60} hint="Letters only (Previous/existing insurer reference note)" />

                <FormField label={getJobTitleLabel(preset.code)} name="designation" type="text" value={form.designation} onChange={(e) => f("designation")(e.target?.value)} onBlur={handleBlur("designation")} placeholder="e.g. CEO, Managing Director, CFO" error={errors.designation} maxLength={60} hint="Letters only (Job title, e.g. CEO, President, Director, Partner)" />
                <FormField label="Website" name="website" type="text" value={form.website} onChange={(e) => f("website")(e.target?.value)} onBlur={handleBlur("website")} placeholder="https://example.com" error={errors.website} maxLength={100} hint="Company website URL (max 100 chars)" />
                <CustomFieldsRenderer section="business" appliesTo={isCommercial ? ["client", "commercial"] : ["client", "personal"]} values={form.customFields} onChange={handleCustomFieldChange} errors={errors} />
              </Section>

              <Section icon={<IdentificationCard size={18} />} title="Documents" subtitle="Upload registration and supporting documents">
                <DocumentsField
                  documents={form.documents}
                  onUpload={handleDocumentsUpload}
                  onRemove={handleDocumentRemove}
                  title="Business Documents"
                />
              </Section>
            </>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <>
              <Section icon={<Phone size={18} />} title="Contact details" subtitle="Primary and alternate contact information">
                <FormField label="Email" name="email" type="email" required value={form.email} onChange={(e) => f("email")(e.target.value)} onBlur={handleBlur("email")} placeholder="name@example.com" error={errors.email} duplicateWarning={duplicateWarnings.email} aiConfidence={getAiConfidence("email")} maxLength={80} hint="Primary contact email (max 80 chars)" />
                <FormField label="Alternate Email" name="altEmail" type="email" value={form.altEmail} onChange={(e) => f("altEmail")(e.target.value)} onBlur={handleBlur("altEmail")} placeholder="Optional" error={errors.altEmail} maxLength={80} hint="Alternate contact email (optional, max 80 chars)" />
                <FormField label="WhatsApp" name="whatsapp" type="phone" value={form.whatsapp} onChange={(e) => f("whatsapp")(e.target.value)} onBlur={handleBlur("whatsapp")} placeholder="If different from phone" prefix={preset.phoneCode} error={errors.whatsapp} maxLength={REGIONAL_PHONE_RULES[preset.code]?.maxLength ? REGIONAL_PHONE_RULES[preset.code].maxLength + 4 : 15} hint="WhatsApp contact number (numbers only)" />
                <FormField label="Alternate Phone" name="altPhone" type="phone" value={form.altPhone} onChange={(e) => f("altPhone")(e.target.value)} onBlur={handleBlur("altPhone")} placeholder="Optional" prefix={preset.phoneCode} error={errors.altPhone} maxLength={REGIONAL_PHONE_RULES[preset.code]?.maxLength ? REGIONAL_PHONE_RULES[preset.code].maxLength + 4 : 15} hint="Secondary telephone number (numbers only)" />
                <FormField label="Preferred Contact Method" name="preferredContactMethod" type="select" value={form.preferredContactMethod} onChange={(e) => f("preferredContactMethod")(e.target.value)} onBlur={handleBlur("preferredContactMethod")} options={[{ value: "Phone", label: "Phone" }, { value: "WhatsApp", label: "WhatsApp" }, { value: "Email", label: "Email" }]} placeholder="Select Method" />
              </Section>

              <Section
                icon={<MapPin size={18} />}
                title="Address"
                subtitle="Country is always editable — clients may be expats, cross-border, or foreign workers"
              >
                <FormField label="Country" name="countryCode" type="select" value={form.countryCode} onChange={(e) => { handlePresetChange(e.target.value); f("countryCode")(e.target.value); }} onBlur={handleBlur("countryCode")} options={Object.keys(REGION_PRESETS).map((code) => ({ value: code, label: REGION_PRESETS[code].country }))} placeholder="Select Country" />
                {form.countryCode === "GLOBAL" && (
                  <FormField label="Country Name" name="country" type="text" required value={form.country} onChange={(e) => f("country")(e.target.value)} onBlur={handleBlur("country")} placeholder="Country name" error={errors.country} maxLength={60} hint="Country of domicile / incorporation" />
                )}
                <FormField
                  label="Address"
                  name="addressLine1"
                  type="textarea"
                  required
                  value={form.addressLine1}
                  onChange={(e) => f("addressLine1")(e.target.value)}
                  onBlur={handleBlur("addressLine1")}
                  placeholder={getAddressPlaceholder(preset.code)}
                  error={errors.addressLine1}
                  aiConfidence={getAiConfidence("addressLine1")}
                  maxLength={150}
                  hint="Street address line 1 (max 150 chars)"
                  action={
                    preset.code === "US" ? (
                      <button
                        type="button"
                        onClick={handleCensusLookup}
                        disabled={censusLookupLoading}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer disabled:opacity-50 shadow-xs"
                        title="Standardize USPS address and verify FIPS & Elevation with US Census Bureau"
                      >
                        <ShieldCheck size={14} weight="bold" />
                        <span>{censusLookupLoading ? "Standardizing..." : "US Census Standardize"}</span>
                      </button>
                    ) : null
                  }
                />
                <FormField label="Address Line 2" name="addressLine2" type="textarea" value={form.addressLine2} onChange={(e) => f("addressLine2")(e.target.value)} onBlur={handleBlur("addressLine2")} placeholder="Apartment, floor, area" maxLength={150} hint="Apartment, suite, unit, floor (max 150 chars)" />
                <FormField label={getPostalCodeLabel(preset.code)} name="postalCode" type="text" value={form.postalCode} onChange={(e) => f("postalCode")(e.target.value)} onBlur={handleBlur("postalCode")} placeholder={getPostalCodePlaceholder(preset.code)} autoDetectedBadge={autoExtractedInfo.postalCode} error={errors.postalCode} maxLength={getPostalCodeMaxLength(preset.code)} hint={getPostalCodeHint(preset.code)} />
                <FormField label="City" name="city" type="text" required value={form.city} onChange={(e) => f("city")(e.target.value)} onBlur={handleBlur("city")} placeholder="City" error={errors.city} maxLength={60} hint="City / Municipality (max 60 chars)" />
                {preset.states?.length > 0 ? (
                  <FormField label={getStateProvinceLabel(preset.code)} name="stateProvince" type="select" value={form.stateProvince} onChange={(e) => f("stateProvince")(e.target.value)} onBlur={handleBlur("stateProvince")} options={preset.states.map(opt => ({ value: opt, label: opt }))} placeholder={`Select ${regionLabel}`} error={errors.stateProvince} />
                ) : (
                  <FormField label={getStateProvinceLabel(preset.code)} name="stateProvince" type="text" value={form.stateProvince} onChange={(e) => f("stateProvince")(e.target.value)} onBlur={handleBlur("stateProvince")} placeholder={`Enter ${regionLabel}`} error={errors.stateProvince} maxLength={60} hint={`${regionLabel} name (max 60 chars)`} />
                )}
                <CustomFieldsRenderer section="address" appliesTo={isCommercial ? ["client", "commercial"] : ["client", "personal"]} values={form.customFields} onChange={handleCustomFieldChange} errors={errors} />
              </Section>

              <Section icon={<IdentificationCard size={18} />} title="Notes and tags" subtitle="Internal notes and client classification">
                <FormField label="Tags" name="tags" type="text" value={form.tags} onChange={(e) => f("tags")(e.target.value)} placeholder="Comma separated — e.g. SME, motor, renewal-due" maxLength={100} hint="Comma separated labels (max 100 chars)" />
                <FormField label="Preferred Insurer" name="preferredInsurer" type="text" value={form.preferredInsurer || form.insurer || ""} onChange={(e) => { const v = e.target.value; f("preferredInsurer")(v); f("insurer")(v); }} placeholder={getPreferredInsurerPlaceholder(preset.code)} maxLength={60} hint="Preferred insurer client expects at policy bind (max 60 chars)" />
                <FormField label="Internal Notes" name="notes" type="textarea" value={form.notes} onChange={(e) => f("notes")(e.target.value)} placeholder="Any internal notes about this client..." maxLength={500} hint="Internal broker notes (max 500 chars)" />
                <FormField label={getReferralLabel(preset.code, isCommercial)} name="referredBy" type="text" value={form.referredBy} onChange={(e) => f("referredBy")(e.target.value)} placeholder="Name or source" maxLength={70} hint={getReferralHint(preset.code)} />
                <CustomFieldsRenderer section="notes" appliesTo={isCommercial ? ["client", "commercial"] : ["client", "personal"]} values={form.customFields} onChange={handleCustomFieldChange} errors={errors} />
              </Section>
            </>
          )}

        </div>
      </div>

      {/* ── Footer ── */}
      <div className="flex items-center justify-between mt-6 sticky bottom-0 bg-background/95 backdrop-blur-sm border-t border-border px-6 py-3.5 z-10 shadow-md">
        {/* Left: Back / Cancel Button */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => (step === 1 ? onBack?.() : setStep(1))}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span className="ml-1.5">{step === 1 ? "Cancel" : "Back to Step 1"}</span>
          </button>
        </div>

        {/* Right: VIP Toggle Switch + Primary Actions */}
        <div className="flex items-center gap-3">
          {/* Compact Sleek VIP Toggle Button */}
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, isVip: !prev.isVip }))}
            className={`inline-flex h-9 items-center justify-center gap-2.5 px-3.5 rounded-lg border transition-all cursor-pointer select-none ${
              form.isVip
                ? "bg-amber-500/10 border-amber-500/40 text-amber-600 dark:text-amber-400 shadow-2xs"
                : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
            title="Toggle VIP Priority Client Status"
          >
            <Star
              size={15}
              weight={form.isVip ? "fill" : "bold"}
              className={form.isVip ? "text-amber-500" : "text-muted-foreground"}
            />
            <span className="text-xs font-semibold">VIP Account</span>
            <div
              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out ${
                form.isVip ? "bg-amber-500" : "bg-muted-foreground/30"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  form.isVip ? "translate-x-3.5" : "translate-x-0.5"
                }`}
              />
            </div>
          </button>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {step === 1 && (
              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
              >
                <span>Continue</span>
                <ArrowRight size={14} />
              </button>
            )}

            {step === 2 && !isCommercial && (
              <>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave("save")}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saved === "save" ? <CheckCircle size={14} weight="fill" className="text-emerald-500" /> : <FloppyDisk size={14} weight="fill" />}
                  <span>{isSaving && saved === "save" ? "Saving..." : "Save Client"}</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave("quote")}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saved === "quote" ? <CheckCircle size={14} weight="fill" /> : <Car size={14} weight="fill" />}
                  <span>{isSaving && saved === "quote" ? "Saving..." : "Save & Start Quote"}</span>
                </button>
              </>
            )}

            {step === 2 && isCommercial && (
              <>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave("save")}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saved === "save" ? <CheckCircle size={14} weight="fill" className="text-emerald-500" /> : <FloppyDisk size={14} weight="fill" />}
                  <span>{isSaving && saved === "save" ? "Saving..." : "Save Client"}</span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave("commercial")}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saved === "commercial" ? <CheckCircle size={14} weight="fill" /> : <Buildings size={14} weight="fill" />}
                  <span>{isSaving && saved === "commercial" ? "Saving..." : "Save & Commercial Quote"}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Quote Type Modal ── */}
      <QuoteTypeModal
        isOpen={showQuoteModal}
        clientName={savedClientName}
        onClose={() => setShowQuoteModal(false)}
        onSelect={handleQuoteTypeSelect}
      />
    </div>
  );
}

// ─── Root export ───────────────────────────────────────────────────────────────
export default function NewClient({ onBack, editData = null, setActivePage: setActivePageProp, setSelectedClient }) {
  const clientDraft = useAppStore(s => s.clientDraft);
  const storeClients = useAppStore(s => s.clients);

  const effectiveEditData = useMemo(() => {
    if (!editData) return null;
    const targetId = editData.id || (typeof editData === "string" ? editData : null);
    if (!targetId) return editData;
    const fromStore = Array.isArray(storeClients)
      ? storeClients.find((c) => c && String(c.id) === String(targetId))
      : null;
    return fromStore || editData;
  }, [editData, storeClients]);

  const resolveLineFromEntity = (entity) => {
    if (!entity) return null;
    const lobStr = String(entity.lineOfBusiness ?? entity.policyType ?? "").toLowerCase();
    const typeStr = String(entity.clientType ?? entity.type ?? "").toLowerCase();

    // Check generic/personal lines and auto first
    const isGenericOrPersonal = lobStr.includes("health") || lobStr.includes("medical") || lobStr.includes("travel") || lobStr.includes("pa") || lobStr.includes("accident") || lobStr.includes("life") || lobStr.includes("term") || lobStr.includes("auto") || lobStr.includes("motor") || lobStr.includes("bike") || typeStr.includes("personal") || typeStr.includes("individual");
    if (isGenericOrPersonal && !typeStr.includes("corporate") && !typeStr.includes("commercial")) {
      return "personal";
    }

    const isComm = typeStr.includes("commercial") || typeStr.includes("corporate") || typeStr.includes("business") || lobStr.includes("commercial") || lobStr.includes("dwelling") || lobStr.includes("fire") || lobStr.includes("home") || Boolean(entity.businessName || entity.registrationNumber);
    return isComm ? "commercial" : "personal";
  };

  const [selectedLine, setSelectedLine] = useState(() => {
    if (effectiveEditData) {
      return resolveLineFromEntity(effectiveEditData);
    }
    if (clientDraft && (clientDraft.clientType || clientDraft.fullName || clientDraft.name || clientDraft.businessName)) {
      return resolveLineFromEntity(clientDraft);
    }
    return null;
  });

  useEffect(() => {
    if (effectiveEditData) {
      setSelectedLine(resolveLineFromEntity(effectiveEditData));
    } else if (clientDraft && !selectedLine) {
      setSelectedLine(resolveLineFromEntity(clientDraft));
    }
  }, [effectiveEditData, clientDraft]);

  if (!selectedLine) return <TypeSelector onSelect={setSelectedLine} />;

  const formKey = effectiveEditData?.id
    ? `edit-client-${effectiveEditData.id}`
    : "new-client-form";

  return (
    <ClientForm
      key={formKey}
      lineOfBusiness={selectedLine}
      setLineOfBusiness={setSelectedLine}
      onBack={onBack}
      editData={effectiveEditData}
      setActivePageProp={setActivePageProp}
      setSelectedClient={setSelectedClient}
    />
  );
}
