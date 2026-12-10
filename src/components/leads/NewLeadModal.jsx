// src/components/leads/NewLeadModal.jsx — Multi-LOB Risk Intake & Regional Verification
import { useState, useEffect, useRef } from "react";
import {
  X,
  Plus,
  Car,
  Buildings,
  Heartbeat,
  House,
  Heart,
  Airplane,
  ShieldCheck,
  CaretDown,
  Check,
  WarningCircle,
  User,
  IdentificationBadge,
  Sparkle,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../context/SettingsContext.jsx";
import { sanitizeLeadText, getRegionalUnderwritingConfig } from "../../utils/leadParser.js";
import {
  validateLegalName,
  validateRegionalPhone,
  validateEmailAddress,
  validateIdNumber,
  validateAddressLine,
  validateBusinessRegistration,
  validateIncome,
  validateEmployeeCount,
  isGibberishOrMash,
  isTextMashOrRepetitive,
} from "../../lib/validation/regionalRules.js";
import { applyInputMask } from "../../lib/validation/masks.js";
import { REGION_PRESETS } from "../../config/regionPresets.js";

const LOB_OPTIONS = [
  { value: "Auto", label: "Auto / Motor", shortLabel: "Auto / Motor", icon: Car },
  { value: "Commercial", label: "Commercial Lines", shortLabel: "Commercial", icon: Buildings },
  { value: "Health", label: "Health / Medical", shortLabel: "Health", icon: Heartbeat },
  { value: "Home", label: "Home / Dwelling", shortLabel: "Home", icon: House },
  { value: "Life", label: "Life & Protection", shortLabel: "Life", icon: Heart },
  { value: "Travel", label: "Travel Insurance", shortLabel: "Travel", icon: Airplane },
];

const SOURCE_OPTIONS = [
  { value: "Manual", label: "Walk-in / Direct Call" },
  { value: "Referral", label: "Referral / Word of mouth" },
  { value: "WebForm", label: "Website Contact Form" },
  { value: "WhatsApp", label: "WhatsApp Message" },
  { value: "Email", label: "Inbound Email" },
];

const PRIORITY_OPTIONS = [
  { value: "Urgent", label: "Urgent", dotClass: "bg-rose-500" },
  { value: "High", label: "High Priority", dotClass: "bg-amber-500" },
  { value: "Medium", label: "Medium", dotClass: "bg-blue-500" },
  { value: "Low", label: "Low", dotClass: "bg-slate-400" },
];

function CustomSelectMenu({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selected = safeOptions.find((o) => o?.value === value) || safeOptions[0];

  return (
    <div className="flex flex-col gap-1.5" ref={ref}>
      {label && <label className="text-xs font-medium text-muted-foreground">{label}</label>}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-border bg-card text-foreground text-xs font-medium hover:border-primary/50 transition-colors cursor-pointer text-left shadow-xs"
        >
          <span className="truncate flex items-center gap-2">
            {selected?.dotClass && <span className={`w-2 h-2 rounded-full shrink-0 ${selected.dotClass}`} />}
            <span>{selected?.label || value}</span>
          </span>
          <CaretDown size={12} className={`text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div
            className="absolute left-0 right-0 top-full mt-1 z-[130] rounded-lg border border-border bg-card shadow-2xl p-1 max-h-56 overflow-y-auto"
            style={{ backgroundColor: "hsl(var(--card))" }}
          >
            {safeOptions.map((opt, idx) => {
              const isSel = opt.value === value;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium text-left transition-colors cursor-pointer ${
                    isSel
                      ? "bg-primary text-primary-foreground font-semibold"
                      : "text-foreground hover:bg-muted"
                  }`}
                >
                  <span className="truncate flex items-center gap-2">
                    {opt.dotClass && <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`} />}
                    <span>{opt.label}</span>
                  </span>
                  {isSel && <Check size={13} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function CoverageToggle({ label, checked, onChange, note }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`flex items-center justify-between p-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer text-left ${
        checked
          ? "border-primary/50 bg-primary/10 text-primary font-semibold shadow-2xs"
          : "border-border/80 bg-background text-muted-foreground hover:bg-muted/40"
      }`}
    >
      <div className="flex flex-col min-w-0 pr-2">
        <span className="truncate">{label}</span>
        {note && <span className="text-[10px] text-muted-foreground/80 font-normal truncate">{note}</span>}
      </div>
      <div
        className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border transition-colors ${
          checked ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 bg-card"
        }`}
      >
        {checked && <Check size={11} weight="bold" />}
      </div>
    </button>
  );
}

export default function NewLeadModal({ isOpen, onClose = () => {} }) {
  const addLead = useAppStore((s) => s.addLead);
  const loadLeads = useAppStore((s) => s.loadLeads);
  const loadLeadsPaged = useAppStore((s) => s.loadLeadsPaged);
  const showNotification = useAppStore((s) => s.showNotification);
  const { symbol } = useCurrency();
  const { settings, regionCode } = useSettings();
  const activeRegion = regionCode || settings?.regionCode || settings?.countryCode || "MY";
  const regConfig = getRegionalUnderwritingConfig(activeRegion);
  const preset = REGION_PRESETS[activeRegion] || REGION_PRESETS.GLOBAL;

  const [form, setForm] = useState({
    lineOfBusiness: "Auto",
    name: "",
    companyName: "",
    idType: "",
    icNumber: "",
    businessRegNo: "",
    phone: "",
    email: "",
    riskSummary: "",
    estimatedPremium: "",
    source: "Manual",
    priority: "Medium",
    notes: "",
    riskAddress: "",
    sumInsured: "",

    // ── Auto / Motor Fields ──
    vehiclePlate: "",
    vehicleMake: "",
    vehicleModel: "",
    vehicleYear: "",
    ncd: "0",
    coverageType: "Comprehensive",
    windscreen: "",
    specialPerils: false,
    llop: false,
    roadsideAssistance: true,
    zeroDep: false,
    ncdProtection: false,

    // ── Commercial Lines Fields ──
    natureOfBusiness: "",
    annualTurnover: "",
    employeeCount: "",
    commercialCoverage: "Commercial Package",
    firePerils: true,
    businessInterruption: false,
    publicLiability: true,
    workmenComp: false,
    burglary: false,
    machineryBreakdown: false,

    // ── Health / Medical Fields ──
    headcount: "1",
    healthPlanType: "Family Floater",
    planTier: "Comprehensive",
    medicalLimit: "",
    inpatientCover: true,
    outpatientCover: false,
    dentalCover: false,
    maternityCover: false,
    criticalIllnessCover: false,
    cashlessGl: true,

    // ── Home / Dwelling Fields ──
    buildingType: "Terrace",
    homeCoverType: "Houseowner + Householder",
    contentsSumInsured: "",
    floodPerils: true,
    subsidenceCover: false,
    waterDamageCover: true,
    lossOfRent: false,
    homeownerLiability: true,

    // ── Life & Protection Fields ──
    lifePlanType: "Pure Term Life (Protection Only)",
    policyTerm: "20 Years",
    smokerStatus: "Non-Smoker",
    annualIncome: "",
    occupation: "Salaried Professional",
    criticalIllnessRider: true,
    accidentalDeathRider: true,
    waiverOfPremium: true,
    terminalIllness: true,

    // ── Travel Insurance Fields ──
    tripType: "Single Trip",
    travelDestination: "Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)",
    departureDate: "",
    returnDate: "",
    travelersCount: "1",
    tripPurpose: "Holiday / Tourism",
    emergencyEvacuation: true,
    tripCancellation: true,
    baggageCover: true,
    flightDelayCover: true,
    schengenCompliant: true,
    adventureSports: false,
    rentalCarExcess: false,
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Region and LOB idType options
  const isCommercial = form.lineOfBusiness === "Commercial";
  const availableIdTypes = isCommercial
    ? (preset.idTypes?.commercial || ["Business Reg No", "Passport"])
    : (preset.idTypes?.personal || ["National ID", "Passport", "Driver License"]);

  // Ensure idType matches active context
  useEffect(() => {
    if (!form.idType || !availableIdTypes.includes(form.idType)) {
      setForm((prev) => ({ ...prev, idType: availableIdTypes[0] || "" }));
    }
  }, [activeRegion, form.lineOfBusiness]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Region-Aware Identity Placeholders
  const getIdPlaceholder = () => {
    const t = String(form.idType || "").toLowerCase();
    if (t.includes("mykad")) return "e.g. 920815-14-5231";
    if (t.includes("ssm")) return "e.g. 202101002233 (12 digits)";
    if (t.includes("nric") || t.includes("fin")) return "e.g. S1234567A";
    if (t.includes("uen")) return "e.g. 201812345M";
    if (t.includes("ssn")) return "e.g. 123-45-6789";
    if (t.includes("ein")) return "e.g. 12-3456789";
    if (t.includes("pan")) return "e.g. ABCDE1234F";
    if (t.includes("aadhaar")) return "e.g. 9876 5432 1098";
    if (t.includes("emirates")) return "e.g. 784-1990-1234567-1";
    if (t.includes("nin")) return "e.g. QQ 12 34 56 A";
    if (t.includes("passport")) return "e.g. A12345678";
    return "e.g. Official Identification Number";
  };

  const getAddressPlaceholder = () => {
    switch (activeRegion) {
      case "US":
        return "e.g. 742 Evergreen Terrace, Springfield, OR 97477";
      case "UK":
        return "e.g. 10 Downing St, Westminster, London SW1A 2AA";
      case "SG":
        return "e.g. 1 Raffles Place, Singapore 048616";
      case "IN":
        return "e.g. 12 Connaught Place, New Delhi 110001";
      case "AU":
        return "e.g. 120 Collins St, Melbourne VIC 3000";
      default:
        return "e.g. 15 Jalan Ampang, 50450 Kuala Lumpur";
    }
  };

  // ── Validation Engine ────────────────────────────────────────────────────────
  const validateField = (key, val, currentForm = form) => {
    let err = "";
    const lob = currentForm.lineOfBusiness;
    const isComm = lob === "Commercial";

    if (key === "companyName") {
      if (isComm) {
        if (!val || !String(val).trim()) err = "Registered business / entity name is required";
        else {
          const res = validateLegalName(val, true);
          if (!res.valid) err = res.message;
          else if (isTextMashOrRepetitive(val)) err = "Business name appears to be repetitive keyboard input";
        }
      } else if (val && String(val).trim()) {
        const res = validateLegalName(val, true);
        if (!res.valid) err = res.message;
        else if (isTextMashOrRepetitive(val)) err = "Company name appears to be repetitive keyboard input";
      }
    } else if (key === "name") {
      if (isComm) {
        if (!val || !String(val).trim()) err = "Authorized contact person name is required";
        else {
          const res = validateLegalName(val, false);
          if (!res.valid) err = res.message;
          else if (isGibberishOrMash(val)) err = "Contact person name contains invalid keyboard mash";
        }
      } else {
        if (!val || !String(val).trim()) err = "Prospect full name is required";
        else {
          const res = validateLegalName(val, false);
          if (!res.valid) err = res.message;
          else if (isGibberishOrMash(val)) err = "Prospect name contains invalid keyboard mash or pattern";
        }
      }
    } else if (key === "businessRegNo") {
      if (isComm) {
        if (!val || !String(val).trim()) err = `${regConfig.commercialIdLabel || "Company registration number"} is required`;
        else {
          const res = validateBusinessRegistration(val, "", activeRegion);
          if (!res.valid) err = res.message;
          else if (isTextMashOrRepetitive(val)) err = "Registration number appears invalid";
        }
      }
    } else if (key === "phone") {
      if (val && String(val).trim()) {
        const res = validateRegionalPhone(val, activeRegion);
        if (!res.valid) err = res.message;
        else {
          const digits = String(val).replace(/\D/g, "");
          if (isTextMashOrRepetitive(digits)) err = "Phone number cannot be repetitive or keyboard mash";
        }
      }
    } else if (key === "email") {
      if (val && String(val).trim()) {
        const res = validateEmailAddress(val);
        if (!res.valid) err = res.message;
        else {
          const localPart = String(val).split("@")[0];
          if (isTextMashOrRepetitive(localPart)) err = "Email username appears to be keyboard mash or invalid";
        }
      }
    } else if (key === "icNumber") {
      if (val && String(val).trim()) {
        const res = validateIdNumber(currentForm.idType || "idnumber", val, activeRegion, isComm);
        if (!res.valid) err = res.message;
        else if (isTextMashOrRepetitive(val)) err = "ID number appears to be repetitive keyboard pattern";
      }
    } else if (key === "estimatedPremium") {
      if (val !== "" && val != null) {
        const num = parseFloat(String(val).replace(/,/g, ""));
        if (isNaN(num) || num < 0) err = "Estimated premium must be a positive number";
        else if (num > 50000000) err = "Estimated premium cannot exceed 50,000,000";
      }
    } else if (key === "vehiclePlate") {
      if (lob === "Auto") {
        if (!val || !String(val).trim()) err = "Vehicle registration plate is required";
        else if (String(val).trim().length < 2) err = "Vehicle plate must be at least 2 characters";
        else if (String(val).trim().length > 10) err = "Vehicle plate cannot exceed 10 characters";
        else if (isTextMashOrRepetitive(val)) err = "Vehicle plate appears to be invalid keyboard pattern";
      }
    } else if (key === "vehicleMake") {
      if (val && String(val).trim() && isTextMashOrRepetitive(val)) {
        err = "Vehicle make appears to be invalid keyboard pattern";
      }
    } else if (key === "vehicleModel") {
      if (val && String(val).trim() && isTextMashOrRepetitive(val)) {
        err = "Vehicle model appears to be invalid keyboard pattern";
      }
    } else if (key === "vehicleYear") {
      if (val && String(val).trim()) {
        const y = parseInt(val, 10);
        const currentYear = new Date().getFullYear();
        if (String(val).trim().length !== 4 || isNaN(y) || y < 1950 || y > currentYear + 1) {
          err = `Year must be 4 digits between 1950 and ${currentYear + 1}`;
        }
      }
    } else if (key === "ncd") {
      if (val !== "" && val != null) {
        const num = parseFloat(val);
        if (isNaN(num) || num < 0 || num > 100) err = "NCD discount must be between 0% and 100%";
      }
    } else if (key === "sumInsured") {
      if (val !== "" && val != null) {
        const num = parseFloat(String(val).replace(/,/g, ""));
        if (isNaN(num) || num < 1000) err = "Sum insured must be at least 1,000";
        else if (num > 500000000) err = "Sum insured cannot exceed 500,000,000";
      }
    } else if (key === "contentsSumInsured") {
      if (val !== "" && val != null) {
        const num = parseFloat(String(val).replace(/,/g, ""));
        if (isNaN(num) || num < 0) err = "Contents sum insured must be a positive number";
        else if (num > 100000000) err = "Contents sum insured cannot exceed 100,000,000";
      }
    } else if (key === "natureOfBusiness") {
      if (val && String(val).trim() && isTextMashOrRepetitive(val)) {
        err = "Nature of business appears invalid";
      }
    } else if (key === "annualTurnover") {
      if (val !== "" && val != null) {
        const res = validateIncome(val);
        if (!res.valid) err = res.message;
      }
    } else if (key === "employeeCount") {
      if (val !== "" && val != null) {
        const res = validateEmployeeCount(val);
        if (!res.valid) err = res.message;
      }
    } else if (key === "riskAddress") {
      if (val && String(val).trim()) {
        const res = validateAddressLine(val);
        if (!res.valid) err = res.message;
        else if (isTextMashOrRepetitive(val)) err = "Address appears to be repetitive keyboard pattern";
      }
    } else if (key === "headcount") {
      if (val !== "" && val != null) {
        const n = parseInt(val, 10);
        if (isNaN(n) || n < 1 || n > 50000) err = "Headcount must be between 1 and 50,000";
      }
    } else if (key === "medicalLimit") {
      if (val !== "" && val != null) {
        const num = parseFloat(String(val).replace(/,/g, ""));
        if (isNaN(num) || num < 1000) err = "Medical limit must be at least 1,000";
      }
    } else if (key === "planTier") {
      if (val && String(val).trim() && isTextMashOrRepetitive(val)) {
        err = "Plan tier description appears invalid";
      }
    } else if (key === "annualIncome") {
      if (val !== "" && val != null) {
        const res = validateIncome(val);
        if (!res.valid) err = res.message;
      }
    } else if (key === "occupation") {
      if (val && String(val).trim() && isTextMashOrRepetitive(val)) {
        err = "Occupation appears invalid";
      }
    } else if (key === "travelersCount") {
      if (val !== "" && val != null) {
        const n = parseInt(val, 10);
        if (isNaN(n) || n < 1 || n > 500) err = "Travellers count must be between 1 and 500";
      }
    } else if (key === "departureDate" || key === "returnDate") {
      const dep = key === "departureDate" ? val : currentForm.departureDate;
      const ret = key === "returnDate" ? val : currentForm.returnDate;
      if (dep && ret && ret < dep) {
        err = "Return date cannot be before departure date";
      }
    } else if (key === "riskSummary") {
      if (val && isTextMashOrRepetitive(val)) err = "Risk summary contains repetitive or mash characters";
    } else if (key === "notes") {
      if (val && isTextMashOrRepetitive(val)) err = "Notes contain repetitive or mash characters";
    }

    return err;
  };

  // ── Keystroke Masking & Bounds Sanitizer ──────────────────────────────────────
  const handleFieldChange = (key, rawVal) => {
    let val = rawVal;

    if (key === "name") {
      val = String(rawVal || "").replace(/[0-9]/g, "").replace(/[^a-zA-Z\s.'-]/g, "").slice(0, 70);
    } else if (key === "icNumber") {
      val = applyInputMask(rawVal, form.idType || "idnumber", activeRegion);
    } else if (key === "phone") {
      val = applyInputMask(rawVal, "phone", activeRegion);
    } else if (key === "email") {
      val = String(rawVal || "").trim().slice(0, 80);
    } else if (key === "companyName") {
      val = String(rawVal || "").slice(0, 100);
    } else if (key === "estimatedPremium") {
      val = String(rawVal || "").replace(/[^0-9.]/g, "").slice(0, 10);
    } else if (key === "vehiclePlate") {
      val = String(rawVal || "").replace(/[^a-zA-Z0-9\s-]/g, "").toUpperCase().slice(0, 10);
    } else if (key === "vehicleMake") {
      val = String(rawVal || "").replace(/[^a-zA-Z\s-]/g, "").slice(0, 30);
    } else if (key === "vehicleModel") {
      val = String(rawVal || "").slice(0, 35);
    } else if (key === "vehicleYear") {
      val = String(rawVal || "").replace(/\D/g, "").slice(0, 4);
    } else if (key === "ncd") {
      val = String(rawVal || "").replace(/[^0-9.]/g, "").slice(0, 5);
    } else if (
      key === "sumInsured" ||
      key === "contentsSumInsured" ||
      key === "medicalLimit" ||
      key === "annualIncome" ||
      key === "annualTurnover"
    ) {
      val = String(rawVal || "").replace(/\D/g, "").slice(0, 11);
    } else if (key === "businessRegNo") {
      val = applyInputMask(String(rawVal || "").toUpperCase(), "businessreg", activeRegion).slice(0, 25);
    } else if (key === "employeeCount" || key === "headcount") {
      val = String(rawVal || "").replace(/\D/g, "").slice(0, 5);
    } else if (key === "travelersCount") {
      val = String(rawVal || "").replace(/\D/g, "").slice(0, 3);
    } else if (key === "occupation") {
      val = String(rawVal || "").replace(/[^a-zA-Z\s-]/g, "").slice(0, 50);
    } else if (key === "riskAddress") {
      val = String(rawVal || "").slice(0, 120);
    }

    const nextForm = { ...form, [key]: val };
    setForm(nextForm);

    if (touched[key]) {
      const err = validateField(key, val, nextForm);
      setErrors((prev) => ({ ...prev, [key]: err }));
    }
  };

  const handleBlur = (key) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const err = validateField(key, form[key], form);
    setErrors((prev) => ({ ...prev, [key]: err }));
  };

  const handleLobChange = (newLOB) => {
    const isNowCommercial = newLOB === "Commercial";
    const available = isNowCommercial
      ? (preset.idTypes?.commercial || ["Business Reg No", "Passport"])
      : (preset.idTypes?.personal || ["National ID", "Passport", "Driver License"]);

    setForm((prev) => ({
      ...prev,
      lineOfBusiness: newLOB,
      idType: available.includes(prev.idType) ? prev.idType : available[0] || "",
    }));

    // Clear unrelated LOB errors
    setErrors((prev) => {
      const next = { ...prev };
      const autoFields = ["vehiclePlate", "vehicleMake", "vehicleModel", "vehicleYear", "ncd", "sumInsured"];
      const commFields = ["businessRegNo", "natureOfBusiness", "annualTurnover", "employeeCount", "companyName"];
      const healthFields = ["headcount", "medicalLimit", "planTier"];
      const travelFields = ["travelersCount", "departureDate", "returnDate"];
      const lifeFields = ["annualIncome", "occupation"];

      const toRemove = [];
      if (newLOB !== "Auto") toRemove.push(...autoFields);
      if (newLOB !== "Commercial") toRemove.push(...commFields);
      if (newLOB !== "Health") toRemove.push(...healthFields);
      if (newLOB !== "Travel") toRemove.push(...travelFields);
      if (newLOB !== "Life") toRemove.push(...lifeFields);

      toRemove.forEach((f) => delete next[f]);
      return next;
    });
  };

  const validateAll = (currentForm = form) => {
    const newErrors = {};
    const fieldsToValidate = [
      "name",
      "companyName",
      "phone",
      "email",
      "icNumber",
      "estimatedPremium",
      "riskSummary",
      "notes",
    ];

    if (currentForm.lineOfBusiness === "Auto") {
      fieldsToValidate.push("vehiclePlate", "vehicleMake", "vehicleModel", "vehicleYear", "ncd", "sumInsured", "riskAddress");
    } else if (currentForm.lineOfBusiness === "Commercial") {
      fieldsToValidate.push("businessRegNo", "natureOfBusiness", "annualTurnover", "employeeCount", "riskAddress", "sumInsured");
    } else if (currentForm.lineOfBusiness === "Health") {
      fieldsToValidate.push("headcount", "medicalLimit", "planTier");
    } else if (currentForm.lineOfBusiness === "Home") {
      fieldsToValidate.push("riskAddress", "sumInsured", "contentsSumInsured");
    } else if (currentForm.lineOfBusiness === "Life") {
      fieldsToValidate.push("sumInsured", "annualIncome", "occupation");
    } else if (currentForm.lineOfBusiness === "Travel") {
      fieldsToValidate.push("travelersCount", "departureDate", "returnDate", "sumInsured");
    }

    for (const field of fieldsToValidate) {
      const err = validateField(field, currentForm[field], currentForm);
      if (err) {
        newErrors[field] = err;
      }
    }

    return newErrors;
  };

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    const allErrors = validateAll(form);
    const allTouched = {};
    Object.keys(form).forEach((k) => {
      allTouched[k] = true;
    });
    setTouched(allTouched);
    setErrors(allErrors);

    const errorKeys = Object.keys(allErrors);
    if (errorKeys.length > 0) {
      const firstErr = allErrors[errorKeys[0]];
      showNotification(firstErr, "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const clientDisplayName = isCommercial
        ? form.companyName.trim()
        : form.name.trim();

      // Formulate detailed, line-aware underwriting schedule summary
      const autoRiskSummary =
        form.lineOfBusiness === "Auto" && form.vehiclePlate
          ? `${form.vehicleYear ? form.vehicleYear + " " : ""}${form.vehicleMake} ${form.vehicleModel} (${form.vehiclePlate})${form.ncd ? ` - ${form.ncd}% NCD` : ""} • ${form.coverageType || "Comprehensive"}${form.sumInsured ? ` • SI: ${symbol}${Number(form.sumInsured).toLocaleString()}` : ""}`
          : form.lineOfBusiness === "Commercial" && (form.companyName || form.businessRegNo)
          ? `${form.companyName} (Reg: ${form.businessRegNo || "N/A"}) - ${form.natureOfBusiness || "Commercial Risk"}${form.annualTurnover ? ` • Turnover: ${symbol}${Number(form.annualTurnover).toLocaleString()}` : ""}${form.sumInsured ? ` • SI: ${symbol}${Number(form.sumInsured).toLocaleString()}` : ""}`
          : form.lineOfBusiness === "Health" && (form.headcount || form.planTier)
          ? `${form.healthPlanType || "Health"} (${form.headcount || 1} Members) - Tier: ${form.planTier || "Comprehensive"}${form.medicalLimit ? ` • Medical Limit: ${symbol}${Number(form.medicalLimit).toLocaleString()}` : ""}`
          : form.lineOfBusiness === "Home" && (form.riskAddress || form.buildingType)
          ? `${form.buildingType || "Property"} at ${form.riskAddress || "Location"} • Cover: ${form.homeCoverType || "Combined"}${form.sumInsured ? ` • Building SI: ${symbol}${Number(form.sumInsured).toLocaleString()}` : ""}`
          : form.lineOfBusiness === "Life" && (form.lifePlanType || form.sumInsured)
          ? `${form.lifePlanType || "Life"} - ${symbol}${Number(form.sumInsured || 0).toLocaleString()} Cover (${form.policyTerm || "20 Years"}, ${form.smokerStatus || "Non-Smoker"})`
          : form.lineOfBusiness === "Travel" && (form.travelDestination || form.tripType)
          ? `${form.tripType || "Single Trip"} to ${form.travelDestination || "Worldwide"} (${form.travelersCount || 1} Travellers${form.departureDate ? ` • ${form.departureDate} to ${form.returnDate}` : ""})`
          : "";

      const finalRiskSummary = form.riskSummary.trim() || autoRiskSummary || "General Underwriting Intake";

      // Physical SQLite Disk Parity: Serialize complete underwriting state
      const structuredData = {
        ...form,
        contactPerson: isCommercial ? form.name : undefined,
        companyName: isCommercial ? form.companyName : form.companyName || undefined,
        region: activeRegion,
        currency: symbol,
        source: form.source,
        priority: form.priority,
        autoRiskSummary,
        createdAt: new Date().toISOString(),
      };

      const payload = {
        name: sanitizeLeadText(clientDisplayName),
        phone: sanitizeLeadText(form.phone),
        email: sanitizeLeadText(form.email),
        companyName: sanitizeLeadText(isCommercial ? form.companyName : (form.companyName || "")),
        icNumber: sanitizeLeadText(isCommercial ? (form.businessRegNo || form.icNumber) : form.icNumber),
        businessRegNo: sanitizeLeadText(isCommercial ? (form.businessRegNo || form.icNumber) : (form.businessRegNo || "")),
        lineOfBusiness: form.lineOfBusiness,
        riskSummary: sanitizeLeadText(finalRiskSummary),
        estimatedPremium: parseFloat(String(form.estimatedPremium || "0").replace(/[^0-9.-]+/g, "")) || 0,
        source: form.source,
        priority: form.priority,
        status: "New",
        notes: sanitizeLeadText(form.notes),
        vehiclePlate: (form.vehiclePlate || "").toUpperCase().trim(),
        vehicleMake: form.vehicleMake,
        vehicleModel: form.vehicleModel,
        vehicleYear: form.vehicleYear,
        ncd: parseFloat(form.ncd) || 0,
        sumInsured: parseFloat(form.sumInsured) || 0,
        natureOfBusiness: form.natureOfBusiness,
        address: form.riskAddress,
        riskAddress: form.riskAddress,
        headcount: parseInt(form.headcount, 10) || undefined,
        planTier: form.planTier,
        region: activeRegion,
        data: JSON.stringify(structuredData),
      };

      const res = await addLead(payload);
      if (typeof loadLeads === "function") {
        void loadLeads();
      }
      if (typeof loadLeadsPaged === "function") {
        void loadLeadsPaged();
      }
      showNotification(`Lead ${res?.leadNumber || ""} saved to database pipeline`, "success");
      onClose();
    } catch (err) {
      console.error("Failed to add lead:", err);
      showNotification("Failed to add lead: " + (err.message || err), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.72)", backdropFilter: "blur(6px)" }}
    >
      <div className="w-full max-w-5xl xl:max-w-6xl max-h-[92vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-3.5 bg-card shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
              <Plus size={16} weight="bold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-foreground tracking-tight">
                  Inbound Risk Intake & Coverage Specification
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                  Region: {activeRegion}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Line-of-business underwriting intake with instant policy & quote pre-population
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* ── STEP 1: LINE OF BUSINESS PRIMARY SELECTOR (Always at the Very Top) ── */}
        <div className="px-6 py-3 bg-muted/20 border-b border-border/80 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Sparkle size={13} className="text-primary" weight="fill" />
              <span>Select Line of Business (All underwriting fields adapt automatically)</span>
            </span>
            <span className="text-[11px] font-medium text-primary">
              Current: {LOB_OPTIONS.find((l) => l.value === form.lineOfBusiness)?.label}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {LOB_OPTIONS.map((lob) => {
              const isSel = form.lineOfBusiness === lob.value;
              const Icon = lob.icon;
              return (
                <button
                  key={lob.value}
                  type="button"
                  onClick={() => handleLobChange(lob.value)}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
                    isSel
                      ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/25 font-bold"
                      : "border-border/70 bg-card text-foreground hover:bg-muted/70 hover:border-primary/40"
                  }`}
                >
                  <Icon size={16} weight={isSel ? "bold" : "regular"} className={isSel ? "text-primary-foreground" : "text-muted-foreground"} />
                  <span className="truncate">{lob.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Form Body (Widescreen 2-Column Responsive Layout) */}
        <form id="new-lead-form" onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-y-auto px-6 py-4 gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* ── LEFT COLUMN (5 of 12 cols): ENTITY PROFILE & PIPELINE META ── */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="lg:col-span-5 flex flex-col gap-3.5">
              <div className="p-4 rounded-xl border border-border/80 bg-card/60 flex flex-col gap-3">
                <div className="flex items-center gap-2 border-b border-border/60 pb-2">
                  <div className="p-1 rounded bg-primary/10 text-primary">
                    {isCommercial ? <Buildings size={15} weight="bold" /> : <User size={15} weight="bold" />}
                  </div>
                  <h4 className="text-xs font-bold text-foreground">
                    {isCommercial ? "Commercial Entity & Contact Person" : "Personal Prospect Information"}
                  </h4>
                </div>

                {/* COMMERCIAL INTAKE: Business Name at Top & Required */}
                {isCommercial ? (
                  <>
                    {/* Registered Company / Entity Name * (TOP & REQUIRED) */}
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-foreground">
                        Registered Company / Business Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.companyName}
                        onChange={(e) => handleFieldChange("companyName", e.target.value)}
                        onBlur={() => handleBlur("companyName")}
                        placeholder="e.g. Acme Cold Chain Logistics Sdn Bhd"
                        className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none transition-colors font-medium ${
                          errors.companyName ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.companyName && (
                        <p className="text-[11px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={12} weight="bold" />
                          <span>{errors.companyName}</span>
                        </p>
                      )}
                    </div>

                    {/* Company Registration No. * */}
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-foreground">
                        {regConfig.commercialIdLabel || "Company Registration No."} *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.businessRegNo}
                        onChange={(e) => handleFieldChange("businessRegNo", e.target.value)}
                        onBlur={() => handleBlur("businessRegNo")}
                        placeholder={
                          regConfig.region === "UK"
                            ? "e.g. 00002065 (CRN)"
                            : regConfig.region === "US"
                            ? "e.g. 12-3456789 (EIN)"
                            : regConfig.region === "SG"
                            ? "e.g. 201812345M (UEN)"
                            : regConfig.region === "AU"
                            ? "e.g. 51 824 753 556 (ABN)"
                            : regConfig.region === "IN"
                            ? "e.g. U72200DL2021PTC123456"
                            : "e.g. 202101002233 (SSM 12-digit)"
                        }
                        className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.businessRegNo ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.businessRegNo && (
                        <p className="text-[11px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={12} weight="bold" />
                          <span>{errors.businessRegNo}</span>
                        </p>
                      )}
                    </div>

                    {/* Authorized Contact Person * */}
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-muted-foreground">
                        Authorized Contact Person / Officer *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => handleFieldChange("name", e.target.value)}
                        onBlur={() => handleBlur("name")}
                        placeholder="e.g. Sarah Jenkins (Managing Director)"
                        className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none transition-colors ${
                          errors.name ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.name && (
                        <p className="text-[11px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={12} weight="bold" />
                          <span>{errors.name}</span>
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  /* PERSONAL INTAKE: Full Name at Top & Required */
                  <>
                    {/* Prospect Full Name * */}
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-foreground">
                        Prospect Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => handleFieldChange("name", e.target.value)}
                        onBlur={() => handleBlur("name")}
                        placeholder="e.g. Johnathan Doe / Sarah Jenkins"
                        className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none transition-colors font-medium ${
                          errors.name ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.name && (
                        <p className="text-[11px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={12} weight="bold" />
                          <span>{errors.name}</span>
                        </p>
                      )}
                    </div>

                    {/* Personal National ID / Passport */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-muted-foreground">
                          {regConfig.idLabel || "National ID / NRIC"}
                        </label>
                        {availableIdTypes.length > 1 && (
                          <div className="flex items-center gap-1">
                            {availableIdTypes.map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => {
                                  setForm((prev) => ({ ...prev, idType: t, icNumber: "" }));
                                  setErrors((prev) => ({ ...prev, icNumber: "" }));
                                }}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                                  form.idType === t
                                    ? "bg-primary text-primary-foreground font-semibold"
                                    : "bg-muted/70 text-muted-foreground hover:bg-muted"
                                }`}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <input
                        type="text"
                        value={form.icNumber}
                        onChange={(e) => handleFieldChange("icNumber", e.target.value)}
                        onBlur={() => handleBlur("icNumber")}
                        placeholder={getIdPlaceholder()}
                        className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.icNumber ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.icNumber && (
                        <p className="text-[11px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={12} weight="bold" />
                          <span>{errors.icNumber}</span>
                        </p>
                      )}
                    </div>
                  </>
                )}

                {/* Phone & Email side by side */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-muted-foreground">Phone Number</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => handleFieldChange("phone", e.target.value)}
                      onBlur={() => handleBlur("phone")}
                      placeholder={preset?.phoneCode ? `e.g. ${preset.phoneCode} 123-4567` : "e.g. +1 555-0199"}
                      className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none font-mono transition-colors ${
                        errors.phone ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                      }`}
                    />
                    {errors.phone && (
                      <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                        <WarningCircle size={11} weight="bold" />
                        <span>{errors.phone}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-muted-foreground">Email Address</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => handleFieldChange("email", e.target.value)}
                      onBlur={() => handleBlur("email")}
                      placeholder="e.g. prospect@example.com"
                      className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none transition-colors ${
                        errors.email ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                      }`}
                    />
                    {errors.email && (
                      <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                        <WarningCircle size={11} weight="bold" />
                        <span>{errors.email}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Residential / Operating Address */}
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    {isCommercial ? "Operating / Risk Premises Address" : "Residential / Risk Location Address"}
                  </label>
                  <input
                    type="text"
                    value={form.riskAddress}
                    onChange={(e) => handleFieldChange("riskAddress", e.target.value)}
                    onBlur={() => handleBlur("riskAddress")}
                    placeholder={getAddressPlaceholder()}
                    className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none transition-colors ${
                      errors.riskAddress ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                    }`}
                  />
                  {errors.riskAddress && (
                    <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                      <WarningCircle size={11} weight="bold" />
                      <span>{errors.riskAddress}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Pipeline & Target Premium Card */}
              <div className="p-4 rounded-xl border border-border/80 bg-card/60 flex flex-col gap-3">
                <h4 className="text-xs font-bold text-foreground border-b border-border/60 pb-1.5">
                  Pipeline & Financial Targeting
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <CustomSelectMenu
                    label="Acquisition Channel"
                    value={form.source}
                    options={SOURCE_OPTIONS}
                    onChange={(val) => setForm({ ...form, source: val })}
                  />

                  <CustomSelectMenu
                    label="Lead Priority"
                    value={form.priority}
                    options={PRIORITY_OPTIONS}
                    onChange={(val) => setForm({ ...form, priority: val })}
                  />

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Target Premium ({symbol})
                    </label>
                    <input
                      type="text"
                      value={form.estimatedPremium}
                      onChange={(e) => handleFieldChange("estimatedPremium", e.target.value)}
                      onBlur={() => handleBlur("estimatedPremium")}
                      placeholder="e.g. 3500"
                      className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none font-mono transition-colors ${
                        errors.estimatedPremium ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                      }`}
                    />
                    {errors.estimatedPremium && (
                      <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                        <WarningCircle size={11} weight="bold" />
                        <span>{errors.estimatedPremium}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* ── RIGHT COLUMN (7 of 12 cols): DYNAMIC MULTI-LOB SPECIFICATIONS ── */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="lg:col-span-7 flex flex-col gap-3.5">
              {/* 1. AUTO / MOTOR VEHICLE */}
              {form.lineOfBusiness === "Auto" && (
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between border-b border-primary/15 pb-2">
                    <span className="text-xs font-bold text-primary uppercase tracking-wide flex items-center gap-1.5">
                      <Car size={16} weight="bold" />
                      <span>Motor Vehicle Specifications & Coverages</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">Region: {activeRegion}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-semibold text-foreground">
                        {regConfig.vehicleLabel || "Vehicle Plate"} *
                      </label>
                      <input
                        type="text"
                        value={form.vehiclePlate}
                        onChange={(e) => handleFieldChange("vehiclePlate", e.target.value)}
                        onBlur={() => handleBlur("vehiclePlate")}
                        placeholder={
                          regConfig.region === "UK"
                            ? "e.g. LD69 XKL"
                            : regConfig.region === "US"
                            ? "e.g. 7XYZ890"
                            : regConfig.region === "SG"
                            ? "e.g. SLA 1234 A"
                            : regConfig.region === "IN"
                            ? "e.g. DL-01-AB-1234"
                            : "e.g. WYY 8888"
                        }
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono font-bold transition-colors ${
                          errors.vehiclePlate ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.vehiclePlate && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.vehiclePlate}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Make (Brand)</label>
                      <input
                        type="text"
                        value={form.vehicleMake}
                        onChange={(e) => handleFieldChange("vehicleMake", e.target.value)}
                        onBlur={() => handleBlur("vehicleMake")}
                        placeholder="e.g. Honda / Toyota / BMW"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none transition-colors ${
                          errors.vehicleMake ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.vehicleMake && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.vehicleMake}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Model & Variant</label>
                      <input
                        type="text"
                        value={form.vehicleModel}
                        onChange={(e) => handleFieldChange("vehicleModel", e.target.value)}
                        onBlur={() => handleBlur("vehicleModel")}
                        placeholder="e.g. Civic 1.5 RS / Model 3"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none transition-colors ${
                          errors.vehicleModel ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.vehicleModel && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.vehicleModel}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Year Built</label>
                      <input
                        type="text"
                        value={form.vehicleYear}
                        onChange={(e) => handleFieldChange("vehicleYear", e.target.value)}
                        onBlur={() => handleBlur("vehicleYear")}
                        placeholder="e.g. 2023"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.vehicleYear ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.vehicleYear && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.vehicleYear}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">{regConfig.ncdLabel || "NCD Discount (%)"}</label>
                      <input
                        type="text"
                        value={form.ncd}
                        onChange={(e) => handleFieldChange("ncd", e.target.value)}
                        onBlur={() => handleBlur("ncd")}
                        placeholder={regConfig.region === "UK" ? "e.g. 5" : "e.g. 25"}
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.ncd ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.ncd && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.ncd}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Sum Insured ({symbol})</label>
                      <input
                        type="text"
                        value={form.sumInsured}
                        onChange={(e) => handleFieldChange("sumInsured", e.target.value)}
                        onBlur={() => handleBlur("sumInsured")}
                        placeholder="e.g. 75000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.sumInsured ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.sumInsured && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.sumInsured}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Motor Coverage & Policy Riders */}
                  <div className="pt-2 border-t border-primary/15 flex flex-col gap-2">
                    <CustomSelectMenu
                      label="Primary Cover Classification"
                      value={form.coverageType}
                      options={regConfig.coverageTypes || [
                        { value: "Comprehensive", label: "Comprehensive (Full Cover)" },
                        { value: "Third Party Fire & Theft", label: "Third Party Fire & Theft (TPFT)" },
                        { value: "Third Party", label: "Third Party Only (TPO)" },
                      ]}
                      onChange={(val) => setForm({ ...form, coverageType: val })}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                      <CoverageToggle
                        label={regConfig.glassLabel || "Windscreen Protection"}
                        note={`Covers windshield damage up to ${symbol}1,000+`}
                        checked={Boolean(form.windscreen || form.windscreenCover)}
                        onChange={(chk) => setForm({ ...form, windscreenCover: chk, windscreen: chk ? (form.windscreen || "1000") : "" })}
                      />

                      <CoverageToggle
                        label={regConfig.perilsLabel || "Special Perils (Flood & Storm)"}
                        note="Natural hazard, flood, typhoon & landslide"
                        checked={form.specialPerils}
                        onChange={(chk) => setForm({ ...form, specialPerils: chk })}
                      />

                      <CoverageToggle
                        label={regConfig.passengerCoverLabel || "Legal Liability to Passengers (LLOP)"}
                        note="Passenger liability coverage"
                        checked={form.llop}
                        onChange={(chk) => setForm({ ...form, llop: chk })}
                      />

                      <CoverageToggle
                        label="24/7 Roadside Towing & Rescue"
                        note="Unlimited breakdown assistance"
                        checked={form.roadsideAssistance}
                        onChange={(chk) => setForm({ ...form, roadsideAssistance: chk })}
                      />

                      <CoverageToggle
                        label="NCD / NCB Protection Rider"
                        note="Maintains discount tier after 1 fault claim"
                        checked={form.ncdProtection}
                        onChange={(chk) => setForm({ ...form, ncdProtection: chk })}
                      />

                      <CoverageToggle
                        label="Zero Depreciation / Replacement"
                        note="Full replacement parts value"
                        checked={form.zeroDep}
                        onChange={(chk) => setForm({ ...form, zeroDep: chk })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 2. COMMERCIAL / BUSINESS LINES */}
              {form.lineOfBusiness === "Commercial" && (
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between border-b border-primary/15 pb-2">
                    <span className="text-xs font-bold text-primary uppercase tracking-wide flex items-center gap-1.5">
                      <Buildings size={16} weight="bold" />
                      <span>Commercial Risk Underwriting & Enterprise Coverages</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">Region: {activeRegion}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Nature of Business / Industry</label>
                      <input
                        type="text"
                        value={form.natureOfBusiness}
                        onChange={(e) => handleFieldChange("natureOfBusiness", e.target.value)}
                        onBlur={() => handleBlur("natureOfBusiness")}
                        placeholder="e.g. Cold Chain Logistics / Software Consulting"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none transition-colors ${
                          errors.natureOfBusiness ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.natureOfBusiness && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.natureOfBusiness}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Annual Turnover / Revenue ({symbol})</label>
                      <input
                        type="text"
                        value={form.annualTurnover}
                        onChange={(e) => handleFieldChange("annualTurnover", e.target.value)}
                        onBlur={() => handleBlur("annualTurnover")}
                        placeholder="e.g. 5000000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.annualTurnover ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.annualTurnover && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.annualTurnover}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Staff / Employee Headcount</label>
                      <input
                        type="text"
                        value={form.employeeCount}
                        onChange={(e) => handleFieldChange("employeeCount", e.target.value)}
                        onBlur={() => handleBlur("employeeCount")}
                        placeholder="e.g. 45"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.employeeCount ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.employeeCount && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.employeeCount}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Property & Asset Sum Insured ({symbol})</label>
                      <input
                        type="text"
                        value={form.sumInsured}
                        onChange={(e) => handleFieldChange("sumInsured", e.target.value)}
                        onBlur={() => handleBlur("sumInsured")}
                        placeholder="e.g. 2500000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.sumInsured ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.sumInsured && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.sumInsured}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Commercial Coverages */}
                  <div className="pt-2 border-t border-primary/15 flex flex-col gap-2">
                    <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-primary" />
                      <span>Commercial Coverages & Liability Packages</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <CoverageToggle
                        label="Fire & Allied Perils"
                        note="Physical property & plant damage"
                        checked={form.firePerils}
                        onChange={(chk) => setForm({ ...form, firePerils: chk })}
                      />
                      <CoverageToggle
                        label="Business Interruption"
                        note="Loss of revenue during shutdown"
                        checked={form.businessInterruption}
                        onChange={(chk) => setForm({ ...form, businessInterruption: chk })}
                      />
                      <CoverageToggle
                        label="Public & Products Liability"
                        note="Third-party bodily injury & property"
                        checked={form.publicLiability}
                        onChange={(chk) => setForm({ ...form, publicLiability: chk })}
                      />
                      <CoverageToggle
                        label="Workmen's Compensation"
                        note="Statutory staff injury & liability"
                        checked={form.workmenComp}
                        onChange={(chk) => setForm({ ...form, workmenComp: chk })}
                      />
                      <CoverageToggle
                        label="Burglary, Theft & Money"
                        note="Stock theft & cash in transit"
                        checked={form.burglary}
                        onChange={(chk) => setForm({ ...form, burglary: chk })}
                      />
                      <CoverageToggle
                        label="Machinery Breakdown"
                        note="Factory equipment mechanical failure"
                        checked={form.machineryBreakdown}
                        onChange={(chk) => setForm({ ...form, machineryBreakdown: chk })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 3. HEALTH / MEDICAL */}
              {form.lineOfBusiness === "Health" && (
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between border-b border-primary/15 pb-2">
                    <span className="text-xs font-bold text-primary uppercase tracking-wide flex items-center gap-1.5">
                      <Heartbeat size={16} weight="bold" />
                      <span>Healthcare & Medical Benefits Specifications</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">Region: {activeRegion}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <CustomSelectMenu
                      label="Plan Category"
                      value={form.healthPlanType}
                      options={[
                        { value: "Family Floater", label: "Family Floater (Self + Dependents)" },
                        { value: "Comprehensive Individual", label: "Individual Comprehensive" },
                        { value: "Group Health", label: "Group / Corporate Medical (GHS)" },
                        { value: "Senior Citizen Care", label: "Senior Citizen Special Care" },
                      ]}
                      onChange={(val) => setForm({ ...form, healthPlanType: val })}
                    />

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Lives / Headcount Covered</label>
                      <input
                        type="text"
                        value={form.headcount}
                        onChange={(e) => handleFieldChange("headcount", e.target.value)}
                        onBlur={() => handleBlur("headcount")}
                        placeholder="e.g. 4 or 50"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.headcount ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.headcount && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.headcount}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Annual Limit per Head ({symbol})</label>
                      <input
                        type="text"
                        value={form.medicalLimit}
                        onChange={(e) => handleFieldChange("medicalLimit", e.target.value)}
                        onBlur={() => handleBlur("medicalLimit")}
                        placeholder="e.g. 500000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.medicalLimit ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.medicalLimit && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.medicalLimit}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1 sm:col-span-3">
                      <label className="text-[11px] font-medium text-muted-foreground">Target Plan Tier / Room Slab</label>
                      <input
                        type="text"
                        value={form.planTier}
                        onChange={(e) => handleFieldChange("planTier", e.target.value)}
                        onBlur={() => handleBlur("planTier")}
                        placeholder="e.g. Single Bedded AC Private Room + Zero Deductible"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none transition-colors ${
                          errors.planTier ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.planTier && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.planTier}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Health Coverages */}
                  <div className="pt-2 border-t border-primary/15 flex flex-col gap-2">
                    <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-primary" />
                      <span>Included Medical Benefits & Endorsements</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <CoverageToggle
                        label="Inpatient Hospital & Surgical"
                        note="Room, ICU, surgeon & hospital fees"
                        checked={form.inpatientCover}
                        onChange={(chk) => setForm({ ...form, inpatientCover: chk })}
                      />
                      <CoverageToggle
                        label="Outpatient GP & Specialist"
                        note="Clinic visits & consultations"
                        checked={form.outpatientCover}
                        onChange={(chk) => setForm({ ...form, outpatientCover: chk })}
                      />
                      <CoverageToggle
                        label="Cashless Guarantee Letter (GL)"
                        note="Direct admission to panel hospital"
                        checked={form.cashlessGl}
                        onChange={(chk) => setForm({ ...form, cashlessGl: chk })}
                      />
                      <CoverageToggle
                        label="Dental & Optical Care"
                        note="Routine scaling, checkups & lenses"
                        checked={form.dentalCover}
                        onChange={(chk) => setForm({ ...form, dentalCover: chk })}
                      />
                      <CoverageToggle
                        label="Maternity & Delivery"
                        note="Prenatal care & delivery hospitalization"
                        checked={form.maternityCover}
                        onChange={(chk) => setForm({ ...form, maternityCover: chk })}
                      />
                      <CoverageToggle
                        label="Critical Illness Extension"
                        note="Lump sum payout upon diagnosis"
                        checked={form.criticalIllnessCover}
                        onChange={(chk) => setForm({ ...form, criticalIllnessCover: chk })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 4. HOME / DWELLING */}
              {form.lineOfBusiness === "Home" && (
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between border-b border-primary/15 pb-2">
                    <span className="text-xs font-bold text-primary uppercase tracking-wide flex items-center gap-1.5">
                      <House size={16} weight="bold" />
                      <span>Homeowners & Property Specifications</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">Region: {activeRegion}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <CustomSelectMenu
                      label="Property Dwelling Type"
                      value={form.buildingType}
                      options={[
                        { value: "Terrace", label: "Terrace / Townhouse" },
                        { value: "Semi-Detached", label: "Semi-Detached (Semi-D)" },
                        { value: "Bungalow", label: "Bungalow / Detached Villa" },
                        { value: "Condominium", label: "Condominium / Apartment" },
                        { value: "Shophouse", label: "Shophouse / Combined" },
                      ]}
                      onChange={(val) => setForm({ ...form, buildingType: val })}
                    />

                    <CustomSelectMenu
                      label="Policy Structure"
                      value={form.homeCoverType}
                      options={[
                        { value: "Houseowner + Householder", label: "Combined Building & Household Contents" },
                        { value: "Houseowner", label: "Houseowner Only (Building Structure)" },
                        { value: "Householder", label: "Householder Only (Domestic Contents)" },
                        { value: "Fire Only", label: "Fire & Basic Perils Only" },
                      ]}
                      onChange={(val) => setForm({ ...form, homeCoverType: val })}
                    />

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Building Sum Insured ({symbol})</label>
                      <input
                        type="text"
                        value={form.sumInsured}
                        onChange={(e) => handleFieldChange("sumInsured", e.target.value)}
                        onBlur={() => handleBlur("sumInsured")}
                        placeholder="e.g. 450000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.sumInsured ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.sumInsured && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.sumInsured}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Contents Sum Insured ({symbol})</label>
                      <input
                        type="text"
                        value={form.contentsSumInsured}
                        onChange={(e) => handleFieldChange("contentsSumInsured", e.target.value)}
                        onBlur={() => handleBlur("contentsSumInsured")}
                        placeholder="e.g. 120000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.contentsSumInsured ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.contentsSumInsured && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.contentsSumInsured}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Home Coverages */}
                  <div className="pt-2 border-t border-primary/15 flex flex-col gap-2">
                    <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-primary" />
                      <span>Dwelling Perils & Protection Extensions</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <CoverageToggle
                        label="Flood, Storm & Water Ingress"
                        note="Natural disaster water damage cover"
                        checked={form.floodPerils}
                        onChange={(chk) => setForm({ ...form, floodPerils: chk })}
                      />
                      <CoverageToggle
                        label="Burst Water Pipes & Apparatus"
                        note="Plumbing overflow & tank rupture"
                        checked={form.waterDamageCover}
                        onChange={(chk) => setForm({ ...form, waterDamageCover: chk })}
                      />
                      <CoverageToggle
                        label="Homeowner Public Liability"
                        note="Third party bodily injury on premises"
                        checked={form.homeownerLiability}
                        onChange={(chk) => setForm({ ...form, homeownerLiability: chk })}
                      />
                      <CoverageToggle
                        label="Subsidence & Landslip"
                        note="Ground heave & foundation movement"
                        checked={form.subsidenceCover}
                        onChange={(chk) => setForm({ ...form, subsidenceCover: chk })}
                      />
                      <CoverageToggle
                        label="Loss of Rent & Alternate Hotel"
                        note="Living expenses if home uninhabitable"
                        checked={form.lossOfRent}
                        onChange={(chk) => setForm({ ...form, lossOfRent: chk })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 5. LIFE & PROTECTION */}
              {form.lineOfBusiness === "Life" && (
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between border-b border-primary/15 pb-2">
                    <span className="text-xs font-bold text-primary uppercase tracking-wide flex items-center gap-1.5">
                      <Heart size={16} weight="bold" />
                      <span>Life & Protection Underwriting Specifications</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">Region: {activeRegion}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <CustomSelectMenu
                      label="Life Plan Type"
                      value={form.lifePlanType}
                      options={[
                        { value: "Pure Term Life (Protection Only)", label: "Pure Term Life (Protection Only)" },
                        { value: "Term with Return of Premium (TROP)", label: "Term with Return of Premium" },
                        { value: "Whole Life Cover (to Age 99/100)", label: "Whole Life (Age 100)" },
                        { value: "Guaranteed Savings / Endowment", label: "Guaranteed Savings / Endowment" },
                      ]}
                      onChange={(val) => setForm({ ...form, lifePlanType: val })}
                    />

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Sum Assured ({symbol})</label>
                      <input
                        type="text"
                        value={form.sumInsured}
                        onChange={(e) => handleFieldChange("sumInsured", e.target.value)}
                        onBlur={() => handleBlur("sumInsured")}
                        placeholder="e.g. 1000000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.sumInsured ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.sumInsured && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.sumInsured}</span>
                        </p>
                      )}
                    </div>

                    <CustomSelectMenu
                      label="Policy Term"
                      value={form.policyTerm}
                      options={[
                        { value: "10 Years", label: "10 Years" },
                        { value: "20 Years", label: "20 Years" },
                        { value: "30 Years", label: "30 Years" },
                        { value: "Cover till Age 70", label: "Cover till Age 70" },
                        { value: "Whole Life (Age 100)", label: "Whole Life (Age 100)" },
                      ]}
                      onChange={(val) => setForm({ ...form, policyTerm: val })}
                    />

                    <CustomSelectMenu
                      label="Smoker / Tobacco Status"
                      value={form.smokerStatus}
                      options={[
                        { value: "Non-Smoker", label: "Non-Smoker (Standard)" },
                        { value: "Smoker", label: "Smoker (Surcharge)" },
                      ]}
                      onChange={(val) => setForm({ ...form, smokerStatus: val })}
                    />

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Annual Income ({symbol})</label>
                      <input
                        type="text"
                        value={form.annualIncome}
                        onChange={(e) => handleFieldChange("annualIncome", e.target.value)}
                        onBlur={() => handleBlur("annualIncome")}
                        placeholder="e.g. 120000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.annualIncome ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.annualIncome && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.annualIncome}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Occupation</label>
                      <input
                        type="text"
                        value={form.occupation}
                        onChange={(e) => handleFieldChange("occupation", e.target.value)}
                        onBlur={() => handleBlur("occupation")}
                        placeholder="e.g. Software Engineer"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none transition-colors ${
                          errors.occupation ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.occupation && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.occupation}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Life Riders */}
                  <div className="pt-2 border-t border-primary/15 flex flex-col gap-2">
                    <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-primary" />
                      <span>Living Benefit Riders & Protections</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <CoverageToggle
                        label="Critical Illness Rider (64 Conditions)"
                        note="Lump sum upon major illness diagnosis"
                        checked={form.criticalIllnessRider}
                        onChange={(chk) => setForm({ ...form, criticalIllnessRider: chk })}
                      />
                      <CoverageToggle
                        label="Accidental Death & Disability (ADDB)"
                        note="Double indemnity on accidental loss"
                        checked={form.accidentalDeathRider}
                        onChange={(chk) => setForm({ ...form, accidentalDeathRider: chk })}
                      />
                      <CoverageToggle
                        label="Waiver of Premium on Disability"
                        note="Future premiums waived if permanently disabled"
                        checked={form.waiverOfPremium}
                        onChange={(chk) => setForm({ ...form, waiverOfPremium: chk })}
                      />
                      <CoverageToggle
                        label="Terminal Illness 100% Payout"
                        note="Full death benefit paid upfront"
                        checked={form.terminalIllness}
                        onChange={(chk) => setForm({ ...form, terminalIllness: chk })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 6. TRAVEL INSURANCE */}
              {form.lineOfBusiness === "Travel" && (
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between border-b border-primary/15 pb-2">
                    <span className="text-xs font-bold text-primary uppercase tracking-wide flex items-center gap-1.5">
                      <Airplane size={16} weight="bold" />
                      <span>Travel Risk Specifications & Trip Matrix</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">Region: {activeRegion}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <CustomSelectMenu
                      label="Trip Type"
                      value={form.tripType}
                      options={[
                        { value: "Single Trip", label: "Single Trip" },
                        { value: "Annual Multi-Trip", label: "Annual Multi-Trip (Frequent Flyer)" },
                      ]}
                      onChange={(val) => setForm({ ...form, tripType: val })}
                    />

                    <CustomSelectMenu
                      label="Destination Zone"
                      value={form.travelDestination}
                      options={[
                        { value: "Area 1: Domestic Travel", label: "Area 1: Domestic Travel" },
                        { value: "Area 2: Asia & ASEAN", label: "Area 2: Asia & ASEAN" },
                        { value: "Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)", label: "Area 3: Schengen & Europe (€30k Consular)" },
                        { value: "Area 4: Worldwide (Excl. USA & Canada)", label: "Area 4: Worldwide (Excl. USA & Canada)" },
                        { value: "Area 5: Worldwide Comprehensive (Incl. USA & Canada)", label: "Area 5: Worldwide (Incl. USA & Canada)" },
                      ]}
                      onChange={(val) => setForm({ ...form, travelDestination: val })}
                    />

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Departure Date</label>
                      <input
                        type="date"
                        value={form.departureDate}
                        onChange={(e) => handleFieldChange("departureDate", e.target.value)}
                        onBlur={() => handleBlur("departureDate")}
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none transition-colors ${
                          errors.departureDate ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.departureDate && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.departureDate}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Return Date</label>
                      <input
                        type="date"
                        value={form.returnDate}
                        onChange={(e) => handleFieldChange("returnDate", e.target.value)}
                        onBlur={() => handleBlur("returnDate")}
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none transition-colors ${
                          errors.returnDate ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.returnDate && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.returnDate}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Travellers / Lives Count</label>
                      <input
                        type="text"
                        value={form.travelersCount}
                        onChange={(e) => handleFieldChange("travelersCount", e.target.value)}
                        onBlur={() => handleBlur("travelersCount")}
                        placeholder="e.g. 2"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.travelersCount ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.travelersCount && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.travelersCount}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Medical Emergency Limit ({symbol})</label>
                      <input
                        type="text"
                        value={form.sumInsured}
                        onChange={(e) => handleFieldChange("sumInsured", e.target.value)}
                        onBlur={() => handleBlur("sumInsured")}
                        placeholder="e.g. 250000"
                        className={`h-8.5 rounded-lg border bg-background px-2.5 text-xs text-foreground outline-none font-mono transition-colors ${
                          errors.sumInsured ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                        }`}
                      />
                      {errors.sumInsured && (
                        <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                          <WarningCircle size={11} weight="bold" />
                          <span>{errors.sumInsured}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Travel Riders */}
                  <div className="pt-2 border-t border-primary/15 flex flex-col gap-2">
                    <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-primary" />
                      <span>Travel Disruption & Protection Endorsements</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <CoverageToggle
                        label="Emergency Medical Evacuation"
                        note="Air ambulance & repatriation"
                        checked={form.emergencyEvacuation}
                        onChange={(chk) => setForm({ ...form, emergencyEvacuation: chk })}
                      />
                      <CoverageToggle
                        label="Trip Cancellation & Curtailment"
                        note="Flight disruption & missed connection"
                        checked={form.tripCancellation}
                        onChange={(chk) => setForm({ ...form, tripCancellation: chk })}
                      />
                      <CoverageToggle
                        label="Baggage Loss & Delayed Luggage"
                        note="Personal effects & delayed baggage"
                        checked={form.baggageCover}
                        onChange={(chk) => setForm({ ...form, baggageCover: chk })}
                      />
                      <CoverageToggle
                        label="Schengen Visa €30k Certified"
                        note="Consular visa acceptance letter"
                        checked={form.schengenCompliant}
                        onChange={(chk) => setForm({ ...form, schengenCompliant: chk })}
                      />
                      <CoverageToggle
                        label="Adventure Sports Rider"
                        note="Scuba diving, skiing & hiking"
                        checked={form.adventureSports}
                        onChange={(chk) => setForm({ ...form, adventureSports: chk })}
                      />
                      <CoverageToggle
                        label="Rental Car Excess Waiver"
                        note="Covers hire car damage excess"
                        checked={form.rentalCarExcess}
                        onChange={(chk) => setForm({ ...form, rentalCarExcess: chk })}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* ── BOTTOM FULL-WIDTH SECTION: SUMMARY OVERRIDE & INTERNAL NOTES ── */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-border/80">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">
                Custom Risk Schedule Override (Optional)
              </label>
              <input
                type="text"
                value={form.riskSummary}
                onChange={(e) => handleFieldChange("riskSummary", e.target.value)}
                onBlur={() => handleBlur("riskSummary")}
                placeholder="Leave blank to automatically construct schedule from selected coverages above..."
                className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none transition-colors ${
                  errors.riskSummary ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                }`}
              />
              {errors.riskSummary && (
                <p className="text-[11px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                  <WarningCircle size={12} weight="bold" />
                  <span>{errors.riskSummary}</span>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">
                Internal Notes / Broker Instructions (Optional)
              </label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => handleFieldChange("notes", e.target.value)}
                onBlur={() => handleBlur("notes")}
                placeholder="Underwriter remarks, preferred carriers, fast-track binding instructions..."
                className={`w-full h-8.5 rounded-lg border bg-background px-3 text-xs text-foreground outline-none transition-colors ${
                  errors.notes ? "border-destructive focus:border-destructive ring-1 ring-destructive/30" : "border-border focus:border-primary"
                }`}
              />
              {errors.notes && (
                <p className="text-[11px] text-destructive mt-0.5 flex items-center gap-1 font-medium">
                  <WarningCircle size={12} weight="bold" />
                  <span>{errors.notes}</span>
                </p>
              )}
            </div>
          </div>

        </form>

        {/* Pinned Form Actions Footer (Always Visible on Laptop Screens) */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-border bg-card shrink-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="font-mono text-[11px]">Region: {activeRegion} • Currency: {symbol}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-lead-form"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer shadow-sm shadow-primary/20 flex items-center gap-2"
            >
              <Plus size={14} weight="bold" />
              <span>{isSubmitting ? "Saving to Database..." : "Create Inbound Lead"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
