// src/components/leads/LeadDrawer.jsx — Apple Pro Underwriting Intake & Gap Matrix Drawer
import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Lightning,
  UserPlus,
  WhatsappLogo,
  EnvelopeSimple,
  Trash,
  Check,
  CaretDown,
  Car,
  Buildings,
  ShieldCheck,
  WarningCircle,
  FileText,
  IdentificationCard,
  PencilSimple,
  FloppyDisk,
  CheckCircle,
  PhoneCall,
  ChatCircleDots,
  Copy,
  UploadSimple,
  ArrowSquareOut,
  FolderOpen,
  Calendar,
  Paperclip,
  Plus,
  DownloadSimple,
  Eye,
  Sparkle,
  ArrowRight,
  Printer,
} from "@phosphor-icons/react";
import PdfViewer from "../documents/PdfViewer.jsx";
import useAppStore from "../../store/useAppStore";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../context/SettingsContext.jsx";
import { openExternalUrl } from "../../utils/openExternalUrl.js";
import QuickCallbackModal from "./QuickCallbackModal.jsx";
import { isAiPluginAttached, extractLeadFieldsViaPlugin } from "../../plugins/aiPluginBridge";
import {
  parseRawInboundLead,
  sanitizeLeadText,
  matchLeadToExistingClient,
  evaluateLeadUnderwritingReadiness,
  generateProfessionalIntakeSchedule,
  enrichLeadData,
  cleanProspectName,
  getSmartDefaultDates,
  getRegionalUnderwritingConfig,
  matchDocumentToRequirement,
} from "../../utils/leadParser.js";
import {
  fetchVehicleFromGovRegistry,
  fetchCorporateRegistry,
  checkUnderwritingAnomalies,
} from "../../lib/registryConnectors/index.js";
import { decodeNationalId } from "../../lib/dataEnrichmentEngine.js";
import { formatPhoneNumber } from "../../utils/phoneFormatter";
import { dbInsertAuditLog } from "../../db/queries.ts";
import { formatDateHuman } from "../../utils/formatDate.js";

const STATUSES = [
  { value: "New", label: "New Inbound", dotClass: "bg-emerald-400" },
  { value: "Contacted", label: "Contacted", dotClass: "bg-amber-400" },
  { value: "Quoted", label: "Quote Sent", dotClass: "bg-sky-400" },
  { value: "Won", label: "Converted (Won)", dotClass: "bg-purple-400" },
  { value: "Lost", label: "Closed / Lost", dotClass: "bg-zinc-400" },
];

const PRIORITIES = [
  { value: "Urgent", label: "Urgent", dotClass: "bg-rose-500" },
  { value: "High", label: "High Priority", dotClass: "bg-amber-500" },
  { value: "Medium", label: "Medium", dotClass: "bg-blue-500" },
  { value: "Low", label: "Low", dotClass: "bg-slate-400" },
];

const AUTO_COVERAGE_TYPES = [
  { value: "Comprehensive", label: "Comprehensive (Full Cover)" },
  { value: "Third Party Fire & Theft", label: "Third Party Fire & Theft (TPFT)" },
  { value: "Third Party", label: "Third Party Only (TPO)" },
];

const COMMERCIAL_COVERAGE_TYPES = [
  { value: "Commercial Package", label: "Commercial Combined Package" },
  { value: "Fire & Business Interruption", label: "Fire & Business Interruption" },
  { value: "Public & Products Liability", label: "Public & Products Liability" },
  { value: "Workmen Compensation", label: "Workmen Compensation & Employer Liability" },
];

function parseCsvToRows(text) {
  if (!text || typeof text !== "string") return [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return lines.map((line) => {
    const cells = [];
    let inQuotes = false;
    let cell = "";
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === "," && !inQuotes) {
        cells.push(cell.trim().replace(/^"|"$/g, ""));
        cell = "";
      } else {
        cell += char;
      }
    }
    cells.push(cell.trim().replace(/^"|"$/g, ""));
    return cells;
  });
}

function AppleSelect({ label, value, options, onChange, compact = false }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0, openAbove: false });

  const updateCoords = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuHeight = Math.min((options?.length || 1) * 36 + 16, 260);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openAbove = spaceBelow < menuHeight && spaceAbove > spaceBelow;

    const minWidth = Math.max(180, rect.width);
    let left = rect.right - minWidth;
    if (left < 8) left = 8;
    if (left + minWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - minWidth - 8);
    }

    const top = openAbove ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4;

    setCoords({
      top,
      left,
      width: minWidth,
      openAbove,
    });
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();

    const onDocClick = (e) => {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        popupRef.current && !popupRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScrollOrResize = () => {
      updateCoords();
    };

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, options]);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selected = safeOptions.find((o) => o?.value === value) || safeOptions[0];

  return (
    <div className={`${compact ? "w-full min-w-0" : "flex flex-col gap-1"}`}>
      {!compact && label && <span className="text-[11px] font-medium text-muted-foreground">{label}</span>}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={`w-full flex items-center justify-between gap-1.5 rounded-lg border border-border/60 bg-card text-foreground text-xs font-semibold hover:border-primary/50 transition-colors cursor-pointer text-left shadow-2xs min-w-0 ${
          compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5"
        }`}
      >
        <span className="truncate flex items-center gap-1.5 min-w-0 flex-1">
          {selected?.dotClass && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${selected.dotClass}`} />}
          <span className="truncate">{selected?.label || value}</span>
        </span>
        <CaretDown size={11} className={`text-muted-foreground shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={popupRef}
            className="rounded-lg border border-border/80 bg-card shadow-2xl p-1 max-h-60 overflow-y-auto"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              zIndex: 99999,
              backgroundColor: "hsl(var(--card, 222 47% 11%))",
              boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
            }}
          >
            {safeOptions.map((opt, idx) => {
              const isSel = opt.value === value;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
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
                    {opt.dotClass && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`} />}
                    <span>{opt.label}</span>
                  </span>
                  {isSel && <Check size={12} />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}

export function formatPhoneForWhatsApp(phone, region = "MY") {
  if (!phone) return "";
  let digits = String(phone).replace(/\D/g, "");
  if (!digits) return "";

  const regionCodes = {
    MY: "60",
    SG: "65",
    GB: "44",
    UK: "44",
    US: "1",
    AU: "61",
    AE: "971",
    IN: "91",
    PH: "63",
    ID: "62",
    TH: "66",
    VN: "84",
  };

  const code = regionCodes[region?.toUpperCase()] || "60";

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith(code)) {
    return digits;
  }
  if (digits.startsWith("0")) {
    return code + digits.slice(1);
  }
  if (digits.length <= 10) {
    return code + digits;
  }
  return digits;
}

export default function LeadDrawer({
  lead,
  isOpen,
  onClose = () => {},
  onConvertToQuote,
  onDeleteLead,
  setActivePage,
  setEditingClient,
  setViewingClient,
  setSelectedClient,
}) {
  const clients = useAppStore((s) => s.clients) || [];
  const updateLead = useAppStore((s) => s.updateLead);
  const deleteLead = useAppStore((s) => s.deleteLead);
  const addClient = useAppStore((s) => s.addClient);
  const updateClient = useAppStore((s) => s.updateClient);
  const loadLeads = useAppStore((s) => s.loadLeads);
  const loadClients = useAppStore((s) => s.loadClients);
  const showNotification = useAppStore((s) => s.showNotification);
  const { settings, regionCode } = useSettings();
  const { fmt } = useCurrency();

  const activeRegion = regionCode || settings?.regionCode || settings?.countryCode || "MY";
  const regConfig = getRegionalUnderwritingConfig(activeRegion);

  // Clean 2-tab navigation: "intake" | "transcript"
  const [activeDrawerTab, setActiveDrawerTab] = useState("intake");
  const [copiedSchedule, setCopiedSchedule] = useState(false);
  const [showSchedulePreview, setShowSchedulePreview] = useState(false);
  const [attachedDocuments, setAttachedDocuments] = useState([]);
  const [editingFieldKey, setEditingFieldKey] = useState(null);
  const [inlineInputs, setInlineInputs] = useState({});
  const [localMatchedClientId, setLocalMatchedClientId] = useState(lead?.matchedClientId || null);
  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [isFetchingRegistry, setIsFetchingRegistry] = useState(false);
  const [registryVerification, setRegistryVerification] = useState(null);
  const [showReplyParser, setShowReplyParser] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [isParsingReply, setIsParsingReply] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [showCallbackModal, setShowCallbackModal] = useState(false);

  const fileInputRef = useRef(null);
  const targetUploadSlotRef = useRef(null);
  const replyParserRef = useRef(null);

  useEffect(() => {
    setLocalMatchedClientId(lead?.matchedClientId || null);
  }, [lead?.matchedClientId]);

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    lineOfBusiness: "Auto",
    companyName: "",
    icNumber: "",
    licenseNumber: "",
    businessRegNo: "",
    natureOfBusiness: "",
    vehiclePlate: "",
    vehicleModel: "",
    vehicleMake: "",
    vehicleYear: "",
    engineNo: "",
    chassisNo: "",
    ncd: "",
    coverageType: "Comprehensive",
    windscreen: "",
    specialPerils: false,
    llop: false,
    estimatedPremium: "",
    effectiveDate: "",
    expiryDate: "",
    sumInsured: "",
    riskSummary: "",
    notes: "",
    address: "",
    postalCode: "",
    city: "",
    state: "",
    country: "",
    contactPerson: "",
    designation: "",
    dob: "",
    gender: "",
    occupation: "",
  });

  // Sync state when lead changes
  useEffect(() => {
    if (lead) {
      const e = enrichLeadData(lead, activeRegion);
      let parsedData = {};
      if (lead.data) {
        try {
          parsedData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          parsedData = {};
        }
      }

      const rawEff = lead.effectiveDate || parsedData.effectiveDate || e.effectiveDate || "";
      const rawExp = lead.expiryDate || parsedData.expiryDate || e.expiryDate || "";
      const initialEffective = (rawEff && rawEff !== "—") ? rawEff : "";
      const initialExpiry = (rawExp && rawExp !== "—") ? rawExp : "";

      setFormData({
        name: cleanProspectName(lead.name || e.name || parsedData.name || ""),
        phone: lead.phone || e.phone || parsedData.phone || "",
        email: lead.email || e.email || parsedData.email || "",
        lineOfBusiness: lead.lineOfBusiness || lead.line_of_business || e.lineOfBusiness || parsedData.lineOfBusiness || "Auto",
        companyName: lead.companyName || lead.company_name || e.companyName || parsedData.companyName || "",
        icNumber: lead.icNumber || parsedData.icNumber || e.icNumber || "",
        businessRegNo: lead.businessRegNo || lead.registrationNumber || lead.business_reg_no || parsedData.businessRegNo || parsedData.registrationNumber || parsedData.registration_number || parsedData.ssmNo || parsedData.uen || e.businessRegNo || e.registrationNumber || "",
        natureOfBusiness: parsedData.natureOfBusiness || e.natureOfBusiness || lead.natureOfBusiness || "",
        annualTurnover: parsedData.annualTurnover || parsedData.annualRevenue || lead.annualTurnover || lead.annualRevenue || parsedData.turnover || "",
        employeeCount: parsedData.employeeCount || parsedData.headcount || lead.employeeCount || lead.headcount || "",
        headcount: parsedData.headcount || parsedData.employeeCount || lead.headcount || lead.employeeCount || "",
        planType: parsedData.planType || lead.planType || "",
        medicalLimit: parsedData.medicalLimit || parsedData.medicalExpenses || lead.medicalLimit || "",
        vehiclePlate: (lead.vehiclePlate || parsedData.vehiclePlate || e.vehiclePlate || "").toUpperCase(),
        vehicleModel: lead.vehicleModel || parsedData.vehicleModel || e.vehicleModel || "",
        vehicleMake: parsedData.vehicleMake || e.vehicleMake || "",
        vehicleYear: parsedData.vehicleYear || e.vehicleYear || "",
        engineNo: parsedData.engineNo || e.engineNo || "",
        chassisNo: parsedData.chassisNo || e.chassisNo || "",
        licenseNumber: lead.licenseNumber || parsedData.licenseNumber || e.licenseNumber || "",
        ncd: lead.ncd || parsedData.ncd || e.ncd || "",
        coverageType: parsedData.coverageType || (lead.lineOfBusiness === "Commercial" || lead.line_of_business === "Commercial" ? "Commercial Package" : "Comprehensive"),
        windscreen: parsedData.windscreen || lead.windscreen || parsedData.addOns?.windscreen || "",
        specialPerils: Boolean(parsedData.specialPerils || lead.specialPerils || parsedData.addOns?.specialPerils),
        llop: Boolean(parsedData.llop || lead.llop || parsedData.addOns?.llop),
        sumInsured: lead.sumInsured || parsedData.sumInsured || e.sumInsured || "",
        estimatedPremium: lead.estimatedPremium || lead.estimated_premium || parsedData.estimatedPremium || e.estimatedPremium || "",
        effectiveDate: initialEffective,
        expiryDate: initialExpiry,
        riskSummary: lead.riskSummary || lead.risk_summary || parsedData.riskSummary || "",
        notes: lead.notes || "",
        address: lead.address || lead.siteAddress || parsedData.address || parsedData.siteAddress || e.address || "",
        postalCode: lead.postalCode || lead.postal_code || parsedData.postalCode || parsedData.postal_code || e.postalCode || "",
        city: lead.city || parsedData.city || e.city || "",
        state: lead.state || parsedData.state || e.state || "",
        country: lead.country || parsedData.country || e.country || activeRegion,
        contactPerson: lead.contactPerson || lead.contact_person || parsedData.contactPerson || e.contactPerson || "",
        designation: lead.designation || parsedData.designation || e.designation || "",
        dob: lead.dob || parsedData.dob || e.dob || "",
        gender: lead.gender || parsedData.gender || e.gender || "",
        occupation: lead.occupation || parsedData.occupation || e.occupation || "",
      });

      setAttachedDocuments(Array.isArray(parsedData.documents) ? parsedData.documents : []);
      setInlineInputs({});
      setEditingFieldKey(null);
      setActiveDrawerTab("intake");
      setRegistryVerification(null);
    }
  }, [lead, activeRegion]);

  // Compute Underwriting Readiness & Gaps
  const readiness = useMemo(() => {
    return evaluateLeadUnderwritingReadiness(
      {
        ...lead,
        ...formData,
        windscreen: formData.windscreen,
        specialPerils: formData.specialPerils,
        llop: formData.llop,
        address: formData.address,
        postalCode: formData.postalCode,
        city: formData.city,
        state: formData.state,
        contactPerson: formData.contactPerson,
        designation: formData.designation,
        occupation: formData.occupation,
        effectiveDate: formData.effectiveDate,
        expiryDate: formData.expiryDate,
        coverageType: formData.coverageType,
        data: {
          ...(typeof lead?.data === "string" ? (() => { try { return JSON.parse(lead.data); } catch { return {}; } })() : (lead?.data || {})),
          ...formData,
          effectiveDate: formData.effectiveDate,
          expiryDate: formData.expiryDate,
          coverageType: formData.coverageType,
          documents: attachedDocuments,
        },
      },
      activeRegion
    );
  }, [lead, formData, attachedDocuments, activeRegion]);

  const docTagOptions = useMemo(() => {
    const baseOptions = [
      { value: "auto", label: "Auto-detect / General" },
    ];
    readiness.requiredDocuments.forEach((req) => {
      let cleanLabel = req.label.split("(")[0].trim();
      if (req.key === "prior_cover_note" || req.key === "prior_policy") {
        cleanLabel = "Prior Policy / Schedule";
      } else if (req.key === "id_document" || req.key === "driver_license") {
        cleanLabel = "ID / License Card";
      } else if (req.key === "vehicle_grant" || req.key === "vehicle_title") {
        cleanLabel = "Vehicle Title / VOC";
      }
      baseOptions.push({
        value: req.key,
        label: cleanLabel,
      });
    });
    return baseOptions;
  }, [readiness.requiredDocuments]);

  const effectiveMatchedClientId = localMatchedClientId || lead?.matchedClientId;
  const matchedClient = effectiveMatchedClientId
    ? clients.find((c) => c.id === effectiveMatchedClientId) || null
    : matchLeadToExistingClient(lead, clients);
  const isClientLinked = Boolean(matchedClient?.id);
  const hasMissingGaps = Boolean(
    readiness.missingFields?.length > 0 ||
    readiness.missingDocuments?.length > 0 ||
    !readiness.isReady
  );

  // Inception Date Helpers (Instant clean calculation, zero browser popup)
  const handleSetPresetDate = async (daysFromToday) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromToday);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const effStr = `${yyyy}-${mm}-${dd}`;

    const exp = new Date(d);
    exp.setFullYear(exp.getFullYear() + 1);
    exp.setDate(exp.getDate() - 1);
    const ey = exp.getFullYear();
    const em = String(exp.getMonth() + 1).padStart(2, "0");
    const ed = String(exp.getDate()).padStart(2, "0");
    const expStr = `${ey}-${em}-${ed}`;

    setFormData((prev) => ({ ...prev, effectiveDate: effStr, expiryDate: expStr }));
    setEditingFieldKey(null);
    try {
      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {}
      }
      const updatedData = {
        ...leadData,
        effectiveDate: effStr,
        expiryDate: expStr,
      };
      await updateLead(lead.id, {
        effectiveDate: effStr,
        data: JSON.stringify(updatedData),
      });
      showNotification(`Policy inception set to ${effStr}`, "info");
    } catch {
      // quiet persistence
    }
  };

  const handleEffectiveDateChange = async (val) => {
    if (!val) {
      setFormData((prev) => ({ ...prev, effectiveDate: "" }));
      return;
    }
    let expStr = formData.expiryDate;
    try {
      const d = new Date(val);
      if (!isNaN(d.getTime())) {
        const exp = new Date(d);
        exp.setFullYear(exp.getFullYear() + 1);
        exp.setDate(exp.getDate() - 1);
        const ey = exp.getFullYear();
        const em = String(exp.getMonth() + 1).padStart(2, "0");
        const ed = String(exp.getDate()).padStart(2, "0");
        expStr = `${ey}-${em}-${ed}`;
      }
    } catch {}

    setFormData((prev) => ({ ...prev, effectiveDate: val, expiryDate: expStr }));
    try {
      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {}
      }
      const updatedData = {
        ...leadData,
        effectiveDate: val,
        expiryDate: expStr,
      };
      await updateLead(lead.id, { data: JSON.stringify(updatedData) });
    } catch {
      // quiet persistence
    }
  };

  const handleCreateClientInDrawer = async () => {
    if (isCreatingClient) return null;
    setIsCreatingClient(true);
    try {
      const cleanLeadName = cleanProspectName(formData.name || lead?.name);
      const lobStr = String(formData.lineOfBusiness || lead?.lineOfBusiness || lead?.line_of_business || readiness.category || "").toLowerCase();
      const isGenericOrPersonal = lobStr.includes("health") || lobStr.includes("medical") || lobStr.includes("travel") || lobStr.includes("pa") || lobStr.includes("accident") || lobStr.includes("life") || lobStr.includes("term") || lobStr.includes("auto") || lobStr.includes("motor") || lobStr.includes("bike") || lobStr.includes("home") || readiness.category === "Generic" || readiness.category === "Auto";
      const isCommercial = !isGenericOrPersonal && (readiness.category === "Commercial" || lobStr.includes("commercial") || lobStr.includes("business") || lobStr.includes("package") || lobStr.includes("industrial") || lobStr.includes("liability") || Boolean(formData.companyName || lead?.companyName || lead?.company_name));
      let targetClient = matchedClient;
      if (!targetClient) {
        let resolvedAddress = formData.address || lead?.address || "";
        let resolvedPostal = formData.postalCode || lead?.postalCode || lead?.postal_code || "";
        let resolvedCity = formData.city || lead?.city || "";
        let resolvedState = formData.state || lead?.state || "";

        // Auto-extract 5-digit postal code from address string if missing
        if (!resolvedPostal && resolvedAddress) {
          const pcMatch = resolvedAddress.match(/\b(\d{5})\b/);
          if (pcMatch) resolvedPostal = pcMatch[1];
        }

        const clientDocs = attachedDocuments.map((d) => ({
          id: d.id || `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: d.name,
          type: d.type || "Document",
          size: typeof d.size === "number" ? `${(d.size / 1024).toFixed(1)} KB` : (d.size || "Document"),
          data: d.dataUrl || d.data,
          dataUrl: d.dataUrl || d.data,
          uploadedAt: d.uploadedAt || new Date().toISOString(),
          source: `Lead Intake (${lead?.leadNumber || "Inbound"})`,
          category: "client",
          slotKey: d.slotKey || null,
        }));

        const nameParts = cleanLeadName ? cleanLeadName.split(/\s+/) : [];
        const firstName = !isCommercial ? (nameParts[0] || cleanLeadName) : "";
        const lastName = !isCommercial ? (nameParts.slice(1).join(" ") || "") : "";

        const vehicleData = {
          vehiclePlate: (formData.vehiclePlate || lead?.vehiclePlate || "").toUpperCase().trim(),
          vehicleMake: formData.vehicleMake || lead?.vehicleMake || "",
          vehicleModel: formData.vehicleModel || lead?.vehicleModel || lead?.riskSummary || "",
          vehicleYear: formData.vehicleYear || lead?.vehicleYear || "",
          engineNo: formData.engineNo || lead?.engineNo || "",
          chassisNo: formData.chassisNo || lead?.chassisNo || "",
          sumInsured: Number(formData.sumInsured || lead?.sumInsured || 0),
          marketValue: Number(formData.sumInsured || lead?.sumInsured || 0),
          ncd: String(formData.ncd || lead?.ncd || "0%").replace("%", "").trim(),
          coverageType: formData.coverageType || lead?.coverageType || "Comprehensive",
          windscreen: Number(formData.windscreen || lead?.windscreen || 0) || "",
          specialPerils: Boolean(formData.specialPerils || lead?.specialPerils),
          llop: Boolean(formData.llop || lead?.llop),
          effectiveDate: formData.effectiveDate || lead?.effectiveDate || "",
          expiryDate: formData.expiryDate || lead?.expiryDate || "",
          cubicCapacity: formData.cubicCapacity || lead?.cubicCapacity || "",
          licenseNumber: formData.licenseNumber || null,
          usage: "Private Car",
        };

        const resolvedCompanyName = formData.companyName || lead?.companyName || (isCommercial ? cleanLeadName : "");
        const primaryClientName = isCommercial ? (resolvedCompanyName || cleanLeadName) : cleanLeadName;
        const resolvedContactPerson = isCommercial
          ? (formData.contactPerson || lead?.contactPerson || cleanLeadName)
          : null;

        const clientData = {
          name: primaryClientName,
          fullName: primaryClientName,
          displayName: primaryClientName,
          firstName,
          lastName,
          email: formData.email || lead?.email || null,
          phone: formData.phone || lead?.phone || null,
          whatsapp: formData.phone || lead?.phone || null,
          companyName: isCommercial ? primaryClientName : (formData.companyName || lead?.companyName || null),
          businessName: isCommercial ? primaryClientName : null,
          clientType: isCommercial ? "Corporate" : "Individual",
          businessType: isCommercial ? (formData.businessType || (regConfig.region === "MY" ? "Sdn Bhd" : regConfig.region === "SG" ? "Pte Ltd" : "Corporate")) : null,
          industry: isCommercial ? (formData.natureOfBusiness || formData.industry || lead?.riskSummary || "General Commercial") : null,
          registeredName: isCommercial ? primaryClientName : null,
          registrationNumber: formData.businessRegNo || lead?.businessRegNo || formData.registrationNumber || lead?.registrationNumber || formData.ssmNo || lead?.ssmNo || null,
          taxId: formData.businessRegNo || lead?.businessRegNo || formData.registrationNumber || null,
          annualTurnover: Number(formData.annualTurnover || formData.turnover || lead?.annualRevenue || lead?.turnover || 0) || null,
          turnover: Number(formData.annualTurnover || formData.turnover || lead?.annualRevenue || lead?.turnover || 0) || null,
          numEmployees: Number(formData.employeeCount || formData.headcount || lead?.employeeCount || 0) || null,
          employees: Number(formData.employeeCount || formData.headcount || lead?.employeeCount || 0) || null,
          contactPerson: resolvedContactPerson,
          designation: formData.designation || (isCommercial ? "Owner / Director" : null),
          idNumber: formData.icNumber || lead?.icNumber || null,
          idType: (formData.icNumber || lead?.icNumber) ? (regConfig.region === "MY" ? "NRIC" : "National ID") : null,
          address: resolvedAddress || null,
          city: resolvedCity || null,
          state: resolvedState || null,
          postalCode: resolvedPostal || null,
          country: formData.country || activeRegion,
          countryCode: activeRegion,
          dob: formData.dob || null,
          gender: formData.gender || null,
          occupation: formData.occupation || null,
          licenseNumber: formData.licenseNumber || null,
          licenseNum: formData.licenseNumber || null,
          status: "Active",
          source: lead?.source || "Inbound Lead",
          internalNotes: `Created from Inbound Lead ${lead?.leadNumber || ""}. ${formData.riskSummary || lead?.riskSummary ? `Risk: ${formData.riskSummary || lead?.riskSummary}` : ""}`.trim(),
          documents: clientDocs,
          vehicleData,
          originLeadId: lead?.id,
          originLeadNumber: lead?.leadNumber,
          data: JSON.stringify({
            originLeadId: lead?.id,
            originLeadNumber: lead?.leadNumber,
            vehicleData,
            licenseNumber: formData.licenseNumber || null,
            riskSummary: formData.riskSummary || lead?.riskSummary || "",
            annualTurnover: Number(formData.annualTurnover || formData.turnover || lead?.annualRevenue || lead?.turnover || 0) || null,
            numEmployees: Number(formData.employeeCount || formData.headcount || lead?.employeeCount || 0) || null,
            industry: isCommercial ? (formData.natureOfBusiness || formData.industry || "General Commercial") : null,
            natureOfBusiness: formData.natureOfBusiness || null,
            businessRegNo: formData.businessRegNo || lead?.businessRegNo || null,
            registrationNumber: formData.businessRegNo || lead?.businessRegNo || null,
          }),
        };
        targetClient = await addClient(clientData);
      } else if (targetClient?.id && attachedDocuments.length > 0 && typeof updateClient === "function") {
        const clientDocs = attachedDocuments.map((d) => ({
          id: d.id || `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: d.name,
          type: d.type || "Document",
          size: typeof d.size === "number" ? `${(d.size / 1024).toFixed(1)} KB` : (d.size || "Document"),
          data: d.dataUrl || d.data,
          dataUrl: d.dataUrl || d.data,
          uploadedAt: d.uploadedAt || new Date().toISOString(),
          source: `Lead Intake (${lead?.leadNumber || "Inbound"})`,
          category: "client",
          slotKey: d.slotKey || null,
        }));
        const existingClientDocs = Array.isArray(targetClient.documents) ? targetClient.documents : [];
        const existingNames = new Set(existingClientDocs.map((d) => d.name));
        const newDocsToSync = clientDocs.filter((d) => !existingNames.has(d.name));
        if (newDocsToSync.length > 0) {
          await updateClient(targetClient.id, {
            documents: [...newDocsToSync, ...existingClientDocs],
          });
        }
      }
      if (targetClient?.id) {
        await updateLead(lead.id, { matchedClientId: targetClient.id });
        setLocalMatchedClientId(targetClient.id);

        void dbInsertAuditLog({
          entityType: "CLIENT",
          entityId: targetClient.id,
          actionType: "CLIENT_UPDATED",
          metadata: {
            title: "Lead Converted to Client",
            summary: `Created client account from Lead #${lead?.leadNumber || "Intake"} with vehicle & underwriting specs`,
            source: `Lead #${lead?.leadNumber || "Intake"}`,
          },
        });

        if (typeof loadLeads === "function") await loadLeads();
        if (typeof loadClients === "function") await loadClients();
        showNotification(`Client "${targetClient.name || cleanLeadName}" created and linked to lead`, "success");

        return targetClient;
      }
      return null;
    } catch (e) {
      console.error("Failed to create client:", e);
      showNotification("Failed to create client: " + (e.message || e), "error");
      return null;
    } finally {
      setIsCreatingClient(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    try {
      await updateLead(lead.id, { status: newStatus });
      showNotification(`Pipeline status: ${newStatus}`, "success");
    } catch {
      showNotification("Failed to update status", "error");
    }
  };

  const handlePriorityChange = async (newPriority) => {
    try {
      await updateLead(lead.id, { priority: newPriority });
      showNotification(`Priority: ${newPriority}`, "success");
    } catch {
      showNotification("Failed to update priority", "error");
    }
  };

  const handleCoverageTypeChange = async (newType) => {
    setFormData((prev) => ({ ...prev, coverageType: newType }));
    try {
      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          leadData = {};
        }
      }
      await updateLead(lead.id, {
        data: JSON.stringify({ ...leadData, coverageType: newType }),
      });
      showNotification(`Coverage scope set to ${newType}`, "info");
    } catch {
      // quiet
    }
  };

  const handleSaveInlineField = async (fieldKey, val) => {
    if (!val || !val.trim()) return;
    const clean = val.trim();
    const nextFormData = { ...formData, [fieldKey]: clean };
    if (fieldKey === "vehiclePlate") nextFormData.vehiclePlate = clean.toUpperCase();

    // Auto-extract 5-digit postal code from address if postalCode not yet set
    if (fieldKey === "address") {
      const pcMatch = clean.match(/\b(\d{5})\b/);
      if (pcMatch && !nextFormData.postalCode) {
        nextFormData.postalCode = pcMatch[1];
      }
    }

    // If saving effectiveDate, auto-calculate 1-year expiry date
    if (fieldKey === "effectiveDate") {
      try {
        const d = new Date(clean);
        if (!isNaN(d.getTime())) {
          const exp = new Date(d);
          exp.setFullYear(exp.getFullYear() + 1);
          exp.setDate(exp.getDate() - 1);
          const ey = exp.getFullYear();
          const em = String(exp.getMonth() + 1).padStart(2, "0");
          const ed = String(exp.getDate()).padStart(2, "0");
          nextFormData.expiryDate = `${ey}-${em}-${ed}`;
        }
      } catch {}
    }

    setFormData(nextFormData);

    try {
      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          leadData = {};
        }
      }
      const updatedData = {
        ...leadData,
        [fieldKey]: clean,
        ...(fieldKey === "address" && nextFormData.postalCode ? { postalCode: nextFormData.postalCode } : {}),
        effectiveDate: nextFormData.effectiveDate,
        expiryDate: nextFormData.expiryDate || leadData.expiryDate,
        documents: attachedDocuments,
      };

      const patch = {
        [fieldKey]: clean,
        effectiveDate: nextFormData.effectiveDate || lead.effectiveDate,
        data: JSON.stringify(updatedData),
      };

      if (fieldKey === "sumInsured") {
        const numVal = parseFloat(clean.replace(/,/g, ""));
        if (!isNaN(numVal) && numVal > 0) {
          updatedData.sumInsured = numVal;
          const currSym = regConfig.currencySymbol || "RM";
          let currentRisk = lead.riskSummary || "";
          if (currentRisk.match(/sum\s+insured[:\s]+(?:rm|myr|sgd|usd|aud|gbp|aed|inr|eur|s\$|\$|£|€|₹|a\$)?\s*[\d,]+/i)) {
            currentRisk = currentRisk.replace(/sum\s+insured[:\s]+(?:rm|myr|sgd|usd|aud|gbp|aed|inr|eur|s\$|\$|£|€|₹|a\$)?\s*[\d,]+/i, `Sum Insured: ${currSym} ${numVal.toLocaleString()}`);
          } else if (currentRisk) {
            currentRisk = `${currentRisk} | Sum Insured: ${currSym} ${numVal.toLocaleString()}`;
          } else {
            currentRisk = `Sum Insured: ${currSym} ${numVal.toLocaleString()}`;
          }
          patch.riskSummary = currentRisk;
          patch.data = JSON.stringify(updatedData);
        }
      }

      await updateLead(lead.id, patch);

      // Synchronize to linked client and log Activity tab audit entry if client exists
      const linkedClientId = localMatchedClientId || lead?.matchedClientId;
      if (linkedClientId) {
        try {
          const clientStore = useAppStore.getState();
          const clientsList = clientStore.clients || [];
          const targetClient = clientsList.find((c) => c.id === linkedClientId);
          if (targetClient && typeof clientStore.updateClient === "function") {
            const clientPatch = {};
            let parsedClientData = {};
            try {
              parsedClientData = typeof targetClient.data === "string" ? JSON.parse(targetClient.data) : (targetClient.data || {});
            } catch {
              parsedClientData = {};
            }
            const currentVehicleData = { ...(targetClient.vehicleData || parsedClientData.vehicleData || {}) };

            const fieldLabelMap = {
              licenseNumber: "Driving License Number",
              vehiclePlate: "Vehicle Plate",
              vehicleMake: "Vehicle Make",
              vehicleModel: "Vehicle Model",
              vehicleYear: "Vehicle Year",
              engineNo: "Engine Number",
              chassisNo: "Chassis / VIN",
              sumInsured: "Sum Insured / Market Value",
              ncd: "NCD Discount",
              windscreen: "Windscreen Coverage",
              specialPerils: "Special Perils",
              llop: "LLOP Coverage",
              icNumber: "ID / NRIC Number",
              phone: "Phone Number",
              email: "Email Address",
              address: "Address",
              postalCode: "Postal Code",
              companyName: "Company Name",
              businessRegNo: "Business Registration No",
              effectiveDate: "Policy Effective Date",
            };

            const label = fieldLabelMap[fieldKey] || fieldKey;

            if (fieldKey === "licenseNumber") {
              clientPatch.licenseNumber = clean;
              clientPatch.licenseNum = clean;
              currentVehicleData.licenseNumber = clean;
            } else if (fieldKey === "icNumber") {
              clientPatch.idNumber = clean;
            } else if (fieldKey === "phone") {
              clientPatch.phone = clean;
            } else if (fieldKey === "email") {
              clientPatch.email = clean;
            } else if (fieldKey === "address") {
              clientPatch.address = clean;
              if (nextFormData.postalCode) clientPatch.postalCode = nextFormData.postalCode;
            } else if (fieldKey === "postalCode") {
              clientPatch.postalCode = clean;
            } else if (fieldKey === "companyName") {
              clientPatch.companyName = clean;
              clientPatch.registeredName = clean;
              clientPatch.businessName = clean;
            } else if (fieldKey === "businessRegNo") {
              clientPatch.registrationNumber = clean;
            } else if (["vehiclePlate", "vehicleMake", "vehicleModel", "vehicleYear", "engineNo", "chassisNo", "sumInsured", "ncd", "windscreen", "specialPerils", "llop"].includes(fieldKey)) {
              currentVehicleData[fieldKey] = clean;
            }

            parsedClientData.vehicleData = currentVehicleData;
            clientPatch.vehicleData = currentVehicleData;
            clientPatch.data = JSON.stringify(parsedClientData);

            await clientStore.updateClient(linkedClientId, clientPatch);

            void dbInsertAuditLog({
              entityType: "CLIENT",
              entityId: linkedClientId,
              actionType: "CLIENT_UPDATED",
              metadata: {
                title: "Lead Intake Synchronized",
                summary: `Updated ${label} to "${clean}" from Lead #${lead.leadNumber || lead.id?.slice(0, 8) || "Intake"}`,
                source: `Lead #${lead.leadNumber || "Intake"}`,
                field: fieldKey,
                changes: [{
                  field: fieldKey,
                  label,
                  from: targetClient[fieldKey] || currentVehicleData[fieldKey] || "—",
                  to: clean,
                }],
              },
            });
          }
        } catch (clientSyncErr) {
          console.warn("[LeadDrawer] Failed to sync update to linked client:", clientSyncErr);
        }
      }

      setInlineInputs((prev) => ({ ...prev, [fieldKey]: "" }));
      setEditingFieldKey(null);
      showNotification(`Updated ${fieldKey}`, "success");
    } catch (err) {
      showNotification("Failed to save field: " + err.message, "error");
    }
  };

  const [isExtractingDoc, setIsExtractingDoc] = useState(false);
  const [aiExtractedSuggestion, setAiExtractedSuggestion] = useState(null);

  const runAiLeadExtraction = async (fileOrDoc) => {
    if (!isAiPluginAttached()) return;
    setIsExtractingDoc(true);
    setAiExtractedSuggestion(null);
    try {
      let targetFile = fileOrDoc;
      if (!(fileOrDoc instanceof File || fileOrDoc instanceof Blob) && fileOrDoc?.dataUrl) {
        const res = await fetch(fileOrDoc.dataUrl);
        const blob = await res.blob();
        targetFile = new File([blob], fileOrDoc.name || "attached_document.pdf", {
          type: fileOrDoc.type || blob.type || "application/pdf",
        });
      }
      if (!targetFile) return;

      const result = await extractLeadFieldsViaPlugin(targetFile, {
        skipDbPersistence: true,
        leadId: lead?.id,
      });

      if (result?.success && result.fieldCount > 0) {
        setAiExtractedSuggestion({
          docName: fileOrDoc?.name || "Uploaded Document",
          fields: result.fields,
          fieldCount: result.fieldCount,
          modelUsed: result.modelUsed,
          parserUsed: result.parserUsed,
        });
        showNotification(
          `AI discovered ${result.fieldCount} underwriting field${result.fieldCount === 1 ? "" : "s"} from ${fileOrDoc?.name || "document"}`,
          "success"
        );
      } else {
        showNotification("Document attached. No additional structured fields detected.", "info");
      }
    } catch (err) {
      console.warn("[LeadDrawer] AI document extraction error:", err);
    } finally {
      setIsExtractingDoc(false);
    }
  };

  const handleApplyAiExtractedFields = async () => {
    if (!aiExtractedSuggestion?.fields) return;
    const f = aiExtractedSuggestion.fields;
    try {
      const nextForm = {
        ...formData,
        name: f.name || formData.name,
        phone: f.phone || formData.phone,
        email: f.email || formData.email,
        icNumber: f.icNumber || formData.icNumber,
        businessRegNo: f.businessRegNo || formData.businessRegNo,
        vehiclePlate: f.vehiclePlate || formData.vehiclePlate,
        vehicleMake: f.vehicleMake || formData.vehicleMake,
        vehicleModel: f.vehicleModel || formData.vehicleModel,
        vehicleYear: f.vehicleYear || formData.vehicleYear,
        chassisNo: f.chassisNo || formData.chassisNo,
        engineNo: f.engineNo || formData.engineNo,
        ncd: f.ncd || formData.ncd,
        sumInsured: f.sumInsured || formData.sumInsured,
        estimatedPremium: f.estimatedPremium || formData.estimatedPremium,
        effectiveDate: f.effectiveDate || formData.effectiveDate,
        expiryDate: f.expiryDate || formData.expiryDate,
        address: f.address || formData.address,
        dob: f.dob || formData.dob,
        gender: f.gender || formData.gender,
      };
      setFormData(nextForm);

      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          leadData = {};
        }
      }
      const updatedData = {
        ...leadData,
        ...nextForm,
        documents: attachedDocuments,
      };

      await updateLead(lead.id, {
        name: nextForm.name || lead.name,
        phone: nextForm.phone || lead.phone,
        email: nextForm.email || lead.email,
        icNumber: nextForm.icNumber || lead.icNumber,
        vehiclePlate: nextForm.vehiclePlate || lead.vehiclePlate,
        vehicleModel: nextForm.vehicleModel || lead.vehicleModel,
        sumInsured: Number(nextForm.sumInsured || 0) || lead.sumInsured,
        estimatedPremium: Number(nextForm.estimatedPremium || 0) || lead.estimatedPremium,
        effectiveDate: nextForm.effectiveDate || lead.effectiveDate,
        data: JSON.stringify(updatedData),
      });

      const appliedCount = Object.keys(f).length;
      setAiExtractedSuggestion(null);
      showNotification(`Auto-filled ${appliedCount} underwriting field${appliedCount === 1 ? "" : "s"} into lead!`, "success");
    } catch (err) {
      showNotification("Failed to apply extracted fields: " + err.message, "error");
    }
  };

  const triggerSlotUpload = (slotKey) => {
    targetUploadSlotRef.current = slotKey || null;
    fileInputRef.current?.click();
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const assignedSlot = targetUploadSlotRef.current;
    targetUploadSlotRef.current = null;

    try {
      const readPromises = files.map((file) => {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            resolve({
              id: crypto.randomUUID(),
              name: file.name,
              size: file.size,
              type: file.type || "application/octet-stream",
              dataUrl: reader.result,
              uploadedAt: new Date().toISOString(),
              verified: true,
              slotKey: assignedSlot || null,
              docType: assignedSlot || null,
            });
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      });

      const newDocs = await Promise.all(readPromises);
      const updatedDocs = [...attachedDocuments, ...newDocs];
      setAttachedDocuments(updatedDocs);

      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          leadData = {};
        }
      }
      const updatedData = {
        ...leadData,
        documents: updatedDocs,
      };

      await updateLead(lead.id, {
        data: JSON.stringify(updatedData),
      });

      // Sync permanently to matched client if linked
      const clientId = localMatchedClientId || lead?.matchedClientId || matchedClient?.id;
      if (clientId && typeof updateClient === "function") {
        const clientRecord = clients.find((c) => c.id === clientId) || matchedClient;
        const existingClientDocs = Array.isArray(clientRecord?.documents) ? clientRecord.documents : [];
        const clientDocsToAdd = newDocs.map((d) => ({
          id: d.id,
          name: d.name,
          type: d.type || "Document",
          size: typeof d.size === "number" ? `${(d.size / 1024).toFixed(1)} KB` : (d.size || "Document"),
          data: d.dataUrl,
          dataUrl: d.dataUrl,
          uploadedAt: d.uploadedAt || new Date().toISOString(),
          source: `Lead Intake (${lead?.leadNumber || "Inbound"})`,
          category: "client",
          slotKey: d.slotKey || null,
        }));
        await updateClient(clientId, {
          documents: [...clientDocsToAdd, ...existingClientDocs],
        });
        if (typeof loadClients === "function") await loadClients();
      }

      showNotification(
        `Attached ${newDocs.length} proof document${newDocs.length === 1 ? "" : "s"} successfully`,
        "success"
      );

      // Automatically trigger AI & Deterministic Underwriting Extraction on first uploaded file
      if (isAiPluginAttached() && files[0]) {
        runAiLeadExtraction(files[0]);
      }
    } catch (err) {
      showNotification("Failed to attach documents: " + err.message, "error");
    } finally {
      e.target.value = "";
    }
  };

  const handleRemoveDocument = async (docId) => {
    try {
      const docToRemove = attachedDocuments.find((d) => d.id === docId);
      const updatedDocs = attachedDocuments.filter((d) => d.id !== docId);
      setAttachedDocuments(updatedDocs);

      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          leadData = {};
        }
      }
      const updatedData = {
        ...leadData,
        documents: updatedDocs,
      };

      await updateLead(lead.id, {
        data: JSON.stringify(updatedData),
      });

      // Sync removal to linked client if linked
      const clientId = localMatchedClientId || lead?.matchedClientId || matchedClient?.id;
      if (clientId && typeof updateClient === "function") {
        const clientRecord = clients.find((c) => c.id === clientId) || matchedClient;
        const existingClientDocs = Array.isArray(clientRecord?.documents) ? clientRecord.documents : [];
        const updatedClientDocs = existingClientDocs.filter(
          (d) => d.id !== docId && (!docToRemove?.name || d.name !== docToRemove.name)
        );
        await updateClient(clientId, {
          documents: updatedClientDocs,
        });
        if (typeof loadClients === "function") await loadClients();
      }

      showNotification("Document removed", "info");
    } catch (err) {
      showNotification("Failed to remove document: " + err.message, "error");
    }
  };

  const handleDocTypeChange = async (docId, newSlotKey) => {
    try {
      const updatedDocs = attachedDocuments.map((d) => {
        if (d.id !== docId) return d;
        const normalizedSlot = newSlotKey === "auto" ? null : newSlotKey;
        return {
          ...d,
          slotKey: normalizedSlot,
          docType: normalizedSlot,
        };
      });
      setAttachedDocuments(updatedDocs);

      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          leadData = {};
        }
      }
      const updatedData = {
        ...leadData,
        documents: updatedDocs,
      };

      await updateLead(lead.id, {
        data: JSON.stringify(updatedData),
      });

      // Sync updated slotKey to linked client if linked
      const clientId = localMatchedClientId || lead?.matchedClientId || matchedClient?.id;
      if (clientId && typeof updateClient === "function") {
        const clientRecord = clients.find((c) => c.id === clientId) || matchedClient;
        const existingClientDocs = Array.isArray(clientRecord?.documents) ? clientRecord.documents : [];
        const updatedClientDocs = existingClientDocs.map((cd) => {
          if (cd.id === docId) {
            return {
              ...cd,
              slotKey: newSlotKey === "auto" ? null : newSlotKey,
            };
          }
          return cd;
        });
        await updateClient(clientId, { documents: updatedClientDocs });
        if (typeof loadClients === "function") await loadClients();
      }

      showNotification("Document classification updated", "success");
    } catch (err) {
      showNotification("Failed to update classification: " + err.message, "error");
    }
  };

  const handlePrintPreviewDoc = (doc) => {
    if (!doc?.dataUrl) return;
    const type = (doc.type || "").toLowerCase();
    const name = (doc.name || "").toLowerCase();

    // If PDF, trigger the PdfViewer print routine via class selector
    if (type.includes("pdf") || name.endsWith(".pdf")) {
      const pdfPrintBtn = document.querySelector(".pdf-print-action-trigger");
      if (pdfPrintBtn) {
        pdfPrintBtn.click();
        return;
      }
    }

    try {
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.visibility = "hidden";
      document.body.appendChild(iframe);

      const idoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!idoc) return;

      let contentHtml = "";
      if (
        type.startsWith("image/") ||
        name.endsWith(".jpg") ||
        name.endsWith(".jpeg") ||
        name.endsWith(".png") ||
        name.endsWith(".webp")
      ) {
        contentHtml = `<img src="${doc.dataUrl}" style="max-width: 100%; height: auto; display: block; margin: 0 auto;" />`;
      } else {
        contentHtml = `<div style="font-family: monospace; font-size: 12px; white-space: pre-wrap; padding: 24px;">${
          document.querySelector(".preview-doc-content")?.textContent || "Document Print Preview"
        }</div>`;
      }

      idoc.open();
      idoc.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>${doc.name || "Document"}</title>
          <style>
            @page { margin: 15mm; size: auto; }
            body { margin: 0; padding: 0; background: #fff; font-family: sans-serif; }
          </style>
        </head>
        <body>${contentHtml}</body>
        </html>
      `);
      idoc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          setTimeout(() => iframe.remove(), 8000);
        }
      }, 350);
    } catch (e) {
      console.warn("Print document error:", e);
    }
  };

  const handleOpenWhatsAppOutreach = async () => {
    if (!formData.phone) {
      showNotification("No phone number recorded for this lead", "error");
      return;
    }
    const cleanDigits = formatPhoneForWhatsApp(formData.phone, activeRegion);
    const waMsg = generateProfessionalIntakeSchedule(formData, readiness, "whatsapp", {
      agencyName: settings?.agencyName || "PelSure Agency",
      region: activeRegion,
    });

    try {
      await navigator.clipboard.writeText(waMsg);
    } catch (clipErr) {
      console.warn("Failed to copy intake schedule to clipboard:", clipErr);
    }

    const waUrl = `https://wa.me/${cleanDigits}?text=${encodeURIComponent(waMsg)}`;
    await openExternalUrl(waUrl);

    if ((lead.status || "New") === "New") {
      await updateLead(lead.id, { status: "Contacted" });
    }
    showNotification("Opened WhatsApp (schedule copied to clipboard)", "success");
  };

  const handleOpenEmailOutreach = async () => {
    if (!formData.email) {
      showNotification("No email address recorded for this lead", "error");
      return;
    }
    const { subject, body } = generateProfessionalIntakeSchedule(formData, readiness, "email", {
      agencyName: settings?.agencyName || "PelSure Agency",
      region: activeRegion,
    });

    try {
      await navigator.clipboard.writeText(body);
    } catch (clipErr) {
      console.warn("Failed to copy email body to clipboard:", clipErr);
    }

    const mailUrl = `mailto:${formData.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    await openExternalUrl(mailUrl);

    if ((lead.status || "New") === "New") {
      await updateLead(lead.id, { status: "Contacted" });
    }
    showNotification("Opened email client (letter copied to clipboard)", "success");
  };

  const handleCopySchedule = async () => {
    const waMsg = generateProfessionalIntakeSchedule(formData, readiness, "whatsapp", {
      agencyName: settings?.agencyName || "PelSure Agency",
      region: activeRegion,
    });
    try {
      await navigator.clipboard.writeText(waMsg);
      setCopiedSchedule(true);
      setTimeout(() => setCopiedSchedule(false), 2000);
      showNotification("Formal underwriting schedule copied to clipboard", "success");
    } catch (err) {
      showNotification("Failed to copy schedule: " + (err.message || err), "error");
    }
  };

  const handleFetchFromLiveRegistry = async () => {
    const query = formData.vehiclePlate || formData.icNumber || formData.companyName || formData.businessRegNo;
    if (!query) {
      showNotification(`Please enter ${readiness.category === "Commercial" ? "company name or registration" : regConfig.vehicleLabel} first`, "info");
      return;
    }
    setIsFetchingRegistry(true);
    try {
      if (readiness.category === "Commercial") {
        const corpRes = await fetchCorporateRegistry(formData.companyName || formData.businessRegNo || query, activeRegion);
        setFormData((prev) => ({
          ...prev,
          companyName: corpRes.businessName || prev.companyName,
          businessRegNo: corpRes.companyNumber || prev.businessRegNo,
          natureOfBusiness: corpRes.primarySicDescription || prev.natureOfBusiness,
        }));
        const anomalies = checkUnderwritingAnomalies({
          name: corpRes.businessName || formData.companyName,
          lineOfBusiness: "Commercial",
        });
        setRegistryVerification({
          verified: true,
          source: corpRes.source,
          txnRef: corpRes.txnRef,
          timestamp: new Date().toLocaleTimeString(),
          integrityScore: anomalies.integrityScore,
        });
        showNotification(`Official Corporate Record Verified (${corpRes.source})`, "success");
      } else {
        const vehRes = await fetchVehicleFromGovRegistry(query, activeRegion);
        let decodedId = null;
        if (formData.icNumber) {
          decodedId = decodeNationalId(formData.icNumber, activeRegion);
        }
        setFormData((prev) => ({
          ...prev,
          vehiclePlate: vehRes.vehicleRegNo || prev.vehiclePlate,
          vehicleMake: vehRes.make || prev.vehicleMake,
          vehicleModel: `${vehRes.make} ${vehRes.model}`,
          vehicleYear: vehRes.year || prev.vehicleYear,
          engineNo: vehRes.engineNo || prev.engineNo,
          chassisNo: vehRes.chassisNo || prev.chassisNo,
          sumInsured: vehRes.marketValue || prev.sumInsured,
          estimatedPremium: vehRes.marketValue ? Math.round(vehRes.marketValue * 0.026) : prev.estimatedPremium,
          ncd: vehRes.centralNcd || vehRes.ncbBonus || prev.ncd,
        }));

        const anomalies = checkUnderwritingAnomalies({
          name: formData.name,
          age: decodedId?.age,
          birthYear: decodedId?.birthYear || vehRes.year,
          fuelType: vehRes.fuelType,
          engineCc: vehRes.cubicCapacity,
          lineOfBusiness: "Auto",
        });

        setRegistryVerification({
          verified: true,
          source: vehRes.source,
          txnRef: vehRes.txnRef,
          timestamp: new Date().toLocaleTimeString(),
          integrityScore: anomalies.integrityScore,
        });
        showNotification(`Official Vehicle Record Verified (${vehRes.source})`, "success");
      }
    } catch (err) {
      showNotification(`Registry Lookup: ${err.message}`, "error");
    } finally {
      setIsFetchingRegistry(false);
    }
  };

  const handleSmartParseReply = async () => {
    if (!replyText.trim()) return;
    setIsParsingReply(true);
    try {
      const parsed = parseRawInboundLead(replyText, activeRegion);
      const nextFormData = { ...formData };
      const updatedFields = [];

      if (parsed.icNumber && parsed.icNumber !== formData.icNumber) {
        nextFormData.icNumber = parsed.icNumber;
        updatedFields.push(regConfig.idLabel.split(" ")[0]);
      }
      if (parsed.vehiclePlate && parsed.vehiclePlate.toUpperCase() !== formData.vehiclePlate) {
        nextFormData.vehiclePlate = parsed.vehiclePlate.toUpperCase();
        updatedFields.push(regConfig.vehicleLabel.split(" ")[0]);
      }
      if (parsed.vehicleMake && parsed.vehicleMake !== formData.vehicleMake) {
        nextFormData.vehicleMake = parsed.vehicleMake;
        updatedFields.push("Make");
      }
      if (parsed.vehicleModel && parsed.vehicleModel !== formData.vehicleModel) {
        nextFormData.vehicleModel = parsed.vehicleModel;
        updatedFields.push("Model");
      }
      if (parsed.vehicleYear && parsed.vehicleYear !== formData.vehicleYear) {
        nextFormData.vehicleYear = parsed.vehicleYear;
        updatedFields.push("Year");
      }
      if (parsed.ncd && parsed.ncd !== formData.ncd) {
        nextFormData.ncd = parsed.ncd;
        updatedFields.push(regConfig.ncdLabel.split(" ")[0]);
      }
      if (parsed.sumInsured && String(parsed.sumInsured) !== String(formData.sumInsured)) {
        nextFormData.sumInsured = String(parsed.sumInsured);
        updatedFields.push("Sum Insured");
      }
      if (parsed.engineNo && parsed.engineNo !== formData.engineNo) {
        nextFormData.engineNo = parsed.engineNo;
        updatedFields.push("Engine No");
      }
      if (parsed.chassisNo && parsed.chassisNo !== formData.chassisNo) {
        nextFormData.chassisNo = parsed.chassisNo;
        updatedFields.push("Chassis No");
      }
      if (parsed.vehicleYear && parsed.vehicleYear !== formData.vehicleYear) {
        nextFormData.vehicleYear = parsed.vehicleYear;
        updatedFields.push("Year");
      }
      if (parsed.licenseNumber && parsed.licenseNumber !== formData.licenseNumber) {
        nextFormData.licenseNumber = parsed.licenseNumber;
        updatedFields.push("License No");
      }
      if (parsed.address && parsed.address !== formData.address) {
        nextFormData.address = parsed.address;
        updatedFields.push("Address");
      }
      if (parsed.postalCode && parsed.postalCode !== formData.postalCode) {
        nextFormData.postalCode = parsed.postalCode;
        updatedFields.push("Postal Code");
      }
      if (parsed.city && parsed.city !== formData.city) {
        nextFormData.city = parsed.city;
        updatedFields.push("City");
      }
      if (parsed.state && parsed.state !== formData.state) {
        nextFormData.state = parsed.state;
        updatedFields.push("State");
      }
      if (parsed.phone && parsed.phone !== formData.phone) {
        nextFormData.phone = parsed.phone;
        updatedFields.push("Phone");
      }
      if (parsed.email && parsed.email !== formData.email) {
        nextFormData.email = parsed.email;
        updatedFields.push("Email");
      }
      if (parsed.companyName && parsed.companyName !== formData.companyName) {
        nextFormData.companyName = parsed.companyName;
        updatedFields.push("Company");
      }
      if (parsed.businessRegNo && parsed.businessRegNo !== formData.businessRegNo) {
        nextFormData.businessRegNo = parsed.businessRegNo;
        updatedFields.push(regConfig.commercialIdLabel ? regConfig.commercialIdLabel.split(" ")[0] : "Business Reg");
      }
      if (parsed.natureOfBusiness && parsed.natureOfBusiness !== formData.natureOfBusiness) {
        nextFormData.natureOfBusiness = parsed.natureOfBusiness;
        updatedFields.push("Business Nature");
      }
      if (parsed.effectiveDate && parsed.effectiveDate !== formData.effectiveDate) {
        nextFormData.effectiveDate = parsed.effectiveDate;
        try {
          const d = new Date(parsed.effectiveDate);
          if (!isNaN(d.getTime())) {
            const exp = new Date(d);
            exp.setFullYear(exp.getFullYear() + 1);
            exp.setDate(exp.getDate() - 1);
            const ey = exp.getFullYear();
            const em = String(exp.getMonth() + 1).padStart(2, "0");
            const ed = String(exp.getDate()).padStart(2, "0");
            nextFormData.expiryDate = `${ey}-${em}-${ed}`;
          }
        } catch {}
        updatedFields.push("Effective Date");
      }
      if (parsed.contactPerson && parsed.contactPerson !== formData.contactPerson) {
        nextFormData.contactPerson = parsed.contactPerson;
        updatedFields.push("Contact Person");
      }
      if (parsed.designation && parsed.designation !== formData.designation) {
        nextFormData.designation = parsed.designation;
        updatedFields.push("Designation");
      }
      if (parsed.occupation && parsed.occupation !== formData.occupation) {
        nextFormData.occupation = parsed.occupation;
        updatedFields.push("Occupation");
      }
      if (parsed.windscreen && parsed.windscreen !== formData.windscreen) {
        nextFormData.windscreen = parsed.windscreen;
        updatedFields.push("Windscreen");
      }
      if (parsed.specialPerils && !formData.specialPerils) {
        nextFormData.specialPerils = true;
        updatedFields.push("Special Perils");
      }
      if (parsed.llop && !formData.llop) {
        nextFormData.llop = true;
        updatedFields.push("LLOP");
      }
      if (parsed.coverageType && parsed.coverageType !== formData.coverageType) {
        nextFormData.coverageType = parsed.coverageType;
        updatedFields.push("Coverage Type");
      }

      setFormData(nextFormData);

      let leadData = {};
      if (lead.data) {
        try {
          leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
        } catch {
          leadData = {};
        }
      }

      const timelineItem = {
        timestamp: new Date().toISOString(),
        source: "In-Drawer Client Reply",
        subject: "Client Reply Intake",
        preview: replyText.slice(0, 300),
        fieldsExtracted: updatedFields,
      };

      const updatedData = {
        ...leadData,
        ...nextFormData,
        timeline: [...(leadData.timeline || []), timelineItem],
        lastInteractionAt: new Date().toISOString(),
        documents: attachedDocuments,
      };

      const newReadiness = evaluateLeadUnderwritingReadiness(
        {
          ...lead,
          ...nextFormData,
          data: updatedData,
        },
        activeRegion
      );
      updatedData.slotsFulfilled = newReadiness.slotsFulfilled;

      const cleanRisk = [
        nextFormData.vehicleYear,
        nextFormData.vehicleMake,
        nextFormData.vehicleModel,
        nextFormData.vehiclePlate ? `Plate: ${nextFormData.vehiclePlate}` : "",
        nextFormData.ncd ? `NCD: ${nextFormData.ncd}` : "",
        nextFormData.sumInsured ? `Sum Insured: ${regConfig.currencySymbol || "RM"} ${Number(nextFormData.sumInsured).toLocaleString()}` : "",
      ].filter(Boolean).join(" | ");

      await updateLead(lead.id, {
        name: nextFormData.name || lead.name,
        phone: nextFormData.phone || lead.phone,
        email: nextFormData.email || lead.email,
        companyName: nextFormData.companyName || lead.companyName,
        vehiclePlate: nextFormData.vehiclePlate || lead.vehiclePlate,
        vehicleModel: nextFormData.vehicleModel || lead.vehicleModel,
        ncd: nextFormData.ncd || lead.ncd,
        sumInsured: parseFloat(nextFormData.sumInsured) || lead.sumInsured,
        address: nextFormData.address || lead.address,
        postalCode: nextFormData.postalCode || lead.postalCode,
        city: nextFormData.city || lead.city,
        state: nextFormData.state || lead.state,
        riskSummary: cleanRisk || lead.riskSummary,
        notes: `${lead.notes || ""}\n\n[Client Reply: ${formatDateHuman(new Date())}] ${replyText.trim()}`.trim().slice(0, 4000),
        data: JSON.stringify(updatedData),
      });

      // Safely sync to matched client ONLY if client genuinely exists in directory
      if (matchedClient?.id && typeof updateClient === "function") {
        try {
          let parsedClientData = {};
          try {
            parsedClientData = typeof matchedClient.data === "string" ? JSON.parse(matchedClient.data) : (matchedClient.data || {});
          } catch {
            parsedClientData = {};
          }
          const currentVehicleData = { ...(matchedClient.vehicleData || parsedClientData.vehicleData || {}) };
          if (nextFormData.vehiclePlate) currentVehicleData.vehiclePlate = nextFormData.vehiclePlate;
          if (nextFormData.vehicleMake) currentVehicleData.vehicleMake = nextFormData.vehicleMake;
          if (nextFormData.vehicleModel) currentVehicleData.vehicleModel = nextFormData.vehicleModel;
          if (nextFormData.vehicleYear) currentVehicleData.vehicleYear = nextFormData.vehicleYear;
          if (nextFormData.engineNo) currentVehicleData.engineNo = nextFormData.engineNo;
          if (nextFormData.chassisNo) currentVehicleData.chassisNo = nextFormData.chassisNo;
          if (nextFormData.licenseNumber) currentVehicleData.licenseNumber = nextFormData.licenseNumber;
          if (nextFormData.sumInsured) currentVehicleData.sumInsured = nextFormData.sumInsured;
          if (nextFormData.ncd) currentVehicleData.ncd = nextFormData.ncd;
          if (nextFormData.windscreen) currentVehicleData.windscreen = nextFormData.windscreen;

          parsedClientData.vehicleData = currentVehicleData;

          await updateClient(matchedClient.id, {
            phone: nextFormData.phone || undefined,
            email: nextFormData.email || undefined,
            address: nextFormData.address || undefined,
            city: nextFormData.city || undefined,
            state: nextFormData.state || undefined,
            postalCode: nextFormData.postalCode || undefined,
            idNumber: nextFormData.icNumber || undefined,
            licenseNumber: nextFormData.licenseNumber || undefined,
            licenseNum: nextFormData.licenseNumber || undefined,
            vehicleData: currentVehicleData,
            data: JSON.stringify(parsedClientData),
          });

          if (updatedFields.length > 0) {
            void dbInsertAuditLog({
              entityType: "CLIENT",
              entityId: matchedClient.id,
              actionType: "CLIENT_UPDATED",
              metadata: {
                title: "Lead Intake Synchronized (Smart Reply)",
                summary: `Auto-updated ${updatedFields.length} field(s) from Lead reply: ${updatedFields.join(", ")}`,
                source: `Lead #${lead?.leadNumber || "Intake"}`,
                fields: updatedFields,
              },
            });
          }

          if (typeof loadClients === "function") await loadClients();
        } catch (clientSyncErr) {
          console.warn("[LeadDrawer] Matched client update skipped:", clientSyncErr?.message || clientSyncErr);
        }
      } else if (lead?.matchedClientId && !matchedClient) {
        // Clear stale orphaned client reference
        setLocalMatchedClientId(null);
        try {
          await updateLead(lead.id, { matchedClientId: null });
        } catch {}
      }

      if (typeof loadLeads === "function") await loadLeads();

      showNotification(
        updatedFields.length > 0
          ? `Auto-filled ${updatedFields.length} field(s): ${updatedFields.join(", ")}`
          : "Client reply recorded into notes & timeline.",
        "success"
      );

      setReplyText("");
      setShowReplyParser(false);
    } catch (err) {
      showNotification("Failed to parse reply: " + (err.message || err), "error");
    } finally {
      setIsParsingReply(false);
    }
  };

  const handleDelete = async () => {
    if (typeof onDeleteLead === "function") {
      onDeleteLead(lead);
      return;
    }
    try {
      await deleteLead(lead.id);
      showNotification(`Lead ${lead.leadNumber || ""} deleted`, "info");
      onClose();
    } catch {
      showNotification("Failed to delete lead", "error");
    }
  };

  const handleCallClient = () => {
    if (!formData.phone) {
      showNotification("No phone number recorded for this lead", "error");
      return;
    }
    const cleanDigits = formData.phone.replace(/\D/g, "");
    openExternalUrl(`tel:${cleanDigits}`);
  };

  const handleConvertAndLaunchQuote = async () => {
    let client = matchedClient;
    if (!isClientLinked) {
      client = await handleCreateClientInDrawer();
    }
    if (client || isClientLinked) {
      // Save current formData state to lead before launching
      try {
        let leadData = {};
        if (lead.data) {
          try {
            leadData = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
          } catch {}
        }
        const updatedData = {
          ...leadData,
          ...formData,
          effectiveDate: formData.effectiveDate,
          expiryDate: formData.expiryDate,
        };
        const isCommercialLead = (
          String(formData.lineOfBusiness || lead?.lineOfBusiness || "").toLowerCase().includes("commercial") ||
          Boolean(formData.companyName || lead?.companyName)
        );
        const effectiveName = (isCommercialLead && (formData.companyName || lead?.companyName))
          ? (formData.companyName || lead?.companyName)
          : formData.name;

        await updateLead(lead.id, {
          name: effectiveName,
          phone: formData.phone,
          email: formData.email,
          companyName: formData.companyName,
          data: JSON.stringify(updatedData),
        });
      } catch {
        // quiet
      }

      if (typeof onConvertToQuote === "function") {
        onConvertToQuote({ ...lead, ...formData }, client || matchedClient);
      }
      onClose?.();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        if (showCallbackModal) {
          setShowCallbackModal(false);
          return;
        }
        if (previewDoc) {
          setPreviewDoc(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, showCallbackModal, previewDoc, onClose]);

  if (!isOpen || !lead) return null;

  const coverageOptions = readiness.category === "Commercial" ? COMMERCIAL_COVERAGE_TYPES : (regConfig.coverageTypes || AUTO_COVERAGE_TYPES);

  const modalJsx = (
    <div
      className="fixed inset-0 z-[100] flex justify-end bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl h-full bg-[#0d121f] text-foreground border-l border-border/40 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        
        {/* ── Apple Pro Header ── */}
        <div className="px-6 py-4 border-b border-border/40 bg-card/70 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-bold text-foreground tracking-tight">
                {formData.name || cleanProspectName(lead.name)}
              </h2>
              {isClientLinked && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <CheckCircle size={12} weight="fill" />
                  <span>Client Active</span>
                </span>
              )}
            </div>

            {/* Top Right Controls: Status & Priority & Close */}
            <div className="flex items-center gap-2">
              <AppleSelect
                value={lead.status || "New"}
                options={STATUSES}
                onChange={handleStatusChange}
                compact
              />
              <AppleSelect
                value={lead.priority || "Medium"}
                options={PRIORITIES}
                onChange={handlePriorityChange}
                compact
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer border-none bg-transparent"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Subtitle Metadata Bar */}
          <div className="flex items-center justify-between text-xs text-muted-foreground font-normal flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-medium text-foreground/80">{lead.leadNumber}</span>
              <span className="text-border">•</span>
              <span className="font-medium text-foreground/90">{readiness.category} Lines</span>
              <span className="text-border">•</span>
              <span>{lead.source || "Inbound Lead"}</span>
              {formData.companyName && (
                <>
                  <span className="text-border">•</span>
                  <span className="truncate max-w-[200px]">{formData.companyName}</span>
                </>
              )}
            </div>

            {lead.followUpDate ? (
              <button
                type="button"
                onClick={() => setShowCallbackModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[11px] font-semibold hover:bg-primary/20 transition-colors cursor-pointer shadow-2xs"
                title="Follow-up scheduled — click to view or modify"
              >
                <PhoneCall size={12} weight="bold" />
                <span>Callback: {lead.followUpDate}</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* ── Apple Pro Segmented Navigation (2 Tabs) ── */}
        <div className="px-6 py-2.5 border-b border-border/30 bg-card/30 flex items-center">
          <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border/30 w-full">
            <button
              type="button"
              onClick={() => setActiveDrawerTab("intake")}
              className={`flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeDrawerTab === "intake"
                  ? "bg-card text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Lightning size={14} weight={activeDrawerTab === "intake" ? "fill" : "regular"} className="text-primary" />
              <span>Underwriting Intake</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawerTab("transcript")}
              className={`flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeDrawerTab === "transcript"
                  ? "bg-card text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileText size={14} />
              <span>Inbound Message Transcript</span>
            </button>
          </div>
        </div>

        {/* ── Body ── */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
          
          {/* TAB 1: UNDERWRITING INTAKE */}
          {activeDrawerTab === "intake" && (
            <div className="flex flex-col gap-5 animate-in fade-in duration-150">

              {/* Smart Parse Client Reply / Extraction Accordion */}
              {showReplyParser && (
                <div
                  ref={replyParserRef}
                  className="p-4 rounded-xl border border-emerald-500/30 bg-card/95 shadow-xl flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-150"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <Sparkle size={15} weight="fill" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-foreground">
                          Smart Reply Parser
                        </span>
                        <span className="text-[11px] text-muted-foreground truncate">
                          Auto-extracts {regConfig.idLabel.split(" ")[0]}, {regConfig.vehicleLabel.split(" ")[0]}, {regConfig.ncdLabel.split(" ")[0]}, Sum Insured & Address
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowReplyParser(false);
                        setReplyText("");
                      }}
                      className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer shrink-0"
                      title="Close parser"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Paste raw WhatsApp message, email snippet, or call notes here (e.g. 'My IC is 880101-14-5566, plate VAB 1234, sum insured RM 55,000, 50% NCD, address is 12 Jalan Ampang, 50450 KL')..."
                    className="w-full text-xs font-mono p-3 rounded-lg border border-border/60 bg-background/90 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500/60 leading-relaxed placeholder:text-muted-foreground/60 resize-y min-h-[88px]"
                    autoFocus
                  />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] text-muted-foreground truncate">
                      Extracts particulars and updates SQLite immediately.
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShowReplyParser(false);
                          setReplyText("");
                        }}
                        className="px-3 py-1.5 rounded-lg border border-border/60 bg-muted/60 hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSmartParseReply}
                        disabled={!replyText.trim() || isParsingReply}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        <Sparkle size={13} weight="fill" />
                        <span>{isParsingReply ? "Extracting..." : "Auto-Fill"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              
              {/* Registry Verification Banner (if executed) */}
              {registryVerification && (
                <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                    <CheckCircle size={16} weight="fill" />
                    <span>Official Registry Verified: {registryVerification.source}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-zinc-400 font-mono">
                    <span>AML Integrity: {registryVerification.integrityScore ?? 100}%</span>
                    <span>Ref: {registryVerification.txnRef}</span>
                  </div>
                </div>
              )}

              {/* 1. Underwriting Data Readiness Progress Bar */}
              <div className="p-3.5 rounded-xl border border-border/40 bg-card/40 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground">Underwriting Completeness</span>
                    <span className="text-muted-foreground font-mono">
                      ({readiness.completedCount}/{readiness.totalRequired} Verified)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {readiness.isReady ? (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                        <CheckCircle size={13} weight="fill" />
                        <span>Ready for Quote</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-amber-400">
                        <WarningCircle size={13} weight="bold" />
                        <span>{readiness.missingFields.length} Missing</span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-muted/60 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${readiness.score}%`,
                      backgroundColor: readiness.isReady ? "#10b981" : "#f59e0b",
                    }}
                  />
                </div>
              </div>

              {/* 2. Mandatory Underwriting Identifiers (Apple Pro Grouped List) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Mandatory Underwriting Identifiers
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {regConfig.registryName} Compliance
                  </span>
                </div>

                <div className="rounded-xl border border-border/40 bg-card/40 overflow-hidden divide-y divide-border/20">
                  {readiness.mandatoryFields.map((field) => {
                    const isMissing = !field.isProvided;
                    const isCurrentlyEditing = editingFieldKey === field.key;

                    return (
                      <div key={field.key} className="p-3 flex flex-col gap-2 transition-colors">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          {/* Field Label + Icon */}
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            {isMissing ? (
                              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                            ) : (
                              <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                            )}
                            <span className="font-semibold text-foreground">{field.label}</span>
                          </div>

                          {/* Field Value or Inline Input */}
                          <div className="flex items-center gap-2">
                            {field.key === "effectiveDate" ? (
                              isCurrentlyEditing || isMissing ? (
                                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                  <div className="relative flex items-center">
                                    <Calendar size={13} className="text-foreground pointer-events-none absolute left-2" />
                                    <input
                                      type="text"
                                      value={inlineInputs.effectiveDate ?? (formData.effectiveDate || "")}
                                      onChange={(e) =>
                                        setInlineInputs((prev) => ({ ...prev, effectiveDate: e.target.value }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          handleSaveInlineField("effectiveDate", inlineInputs.effectiveDate ?? formData.effectiveDate);
                                        }
                                        if (e.key === "Escape") {
                                          setEditingFieldKey(null);
                                        }
                                      }}
                                      placeholder="YYYY-MM-DD"
                                      autoFocus={isCurrentlyEditing}
                                      className="h-7 pl-7 pr-2 rounded border border-border/60 bg-background text-xs text-foreground font-mono outline-none focus:border-primary w-32"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleSetPresetDate(0)}
                                      className="h-7 px-2 rounded text-[10px] font-semibold bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/40 cursor-pointer"
                                      title="Set inception to today"
                                    >
                                      Today
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSetPresetDate(1)}
                                      className="h-7 px-2 rounded text-[10px] font-semibold bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/40 cursor-pointer"
                                      title="Set inception to tomorrow"
                                    >
                                      Tomorrow
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSetPresetDate(30)}
                                      className="h-7 px-2 rounded text-[10px] font-semibold bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/40 cursor-pointer"
                                      title="Set inception 30 days from today"
                                    >
                                      +30d
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveInlineField("effectiveDate", inlineInputs.effectiveDate ?? formData.effectiveDate)}
                                    className="h-7 px-2.5 rounded bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  {isCurrentlyEditing && (
                                    <button
                                      type="button"
                                      onClick={() => setEditingFieldKey(null)}
                                      className="h-7 px-2 rounded bg-muted text-muted-foreground text-xs hover:text-foreground transition-colors cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <div className="flex items-center gap-1.5 font-mono text-xs">
                                    <Calendar size={13} className="text-foreground shrink-0" />
                                    <span className="font-semibold text-foreground">{field.value}</span>
                                    {formData.expiryDate && (
                                      <span className="text-muted-foreground text-[11px] font-sans">
                                        (to {formData.expiryDate})
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInlineInputs((prev) => ({ ...prev, effectiveDate: field.value }));
                                      setEditingFieldKey("effectiveDate");
                                    }}
                                    className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1"
                                    title="Edit Inception Date"
                                  >
                                    <PencilSimple size={12} />
                                  </button>
                                </div>
                              )
                            ) : isCurrentlyEditing || (isMissing && !field.value) ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={inlineInputs[field.key] ?? (field.value || "")}
                                  onChange={(e) =>
                                    setInlineInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      handleSaveInlineField(field.key, inlineInputs[field.key] ?? field.value);
                                    }
                                    if (e.key === "Escape") {
                                      setEditingFieldKey(null);
                                    }
                                  }}
                                  placeholder={`Enter ${field.label.toLowerCase()}...`}
                                  autoFocus={isCurrentlyEditing}
                                  className={`h-7 rounded border border-border/60 bg-background px-2.5 text-xs text-foreground font-mono outline-none focus:border-primary ${
                                    field.key === "address" ? "w-72 sm:w-80" : "w-48"
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveInlineField(field.key, inlineInputs[field.key] ?? field.value)}
                                  className="h-7 px-2.5 rounded bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                                >
                                  Save
                                </button>
                                {isCurrentlyEditing && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingFieldKey(null)}
                                    className="h-7 px-2 rounded bg-muted text-muted-foreground text-xs hover:text-foreground transition-colors cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-medium text-foreground text-xs">
                                  {field.key === "contact" && formData.phone ? (
                                    <span className="flex items-center gap-2">
                                      <span>{formatPhoneNumber(formData.phone)}</span>
                                      {formData.email && <span className="text-muted-foreground font-sans">• {formData.email}</span>}
                                    </span>
                                  ) : (
                                    field.value
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlineInputs((prev) => ({ ...prev, [field.key]: field.value }));
                                    setEditingFieldKey(field.key);
                                  }}
                                  className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1"
                                  title={`Edit ${field.label}`}
                                >
                                  <PencilSimple size={12} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Rationale explanation if missing */}
                        {isMissing && !isCurrentlyEditing && (
                          <p className="text-[11px] text-amber-300/80 leading-tight pl-5">
                            {field.rationale}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Specifications & Rating Parameters (Apple Pro Clean Grid) */}
              <div className="flex flex-col gap-2">
                <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                  Specifications & Rating Parameters
                </span>

                <div className="rounded-xl border border-border/40 bg-card/40 p-3.5 grid grid-cols-2 gap-3 text-xs" style={{ overflow: "visible" }}>
                  {readiness.specFields.map((spec) => {
                    if (spec.key === "coverageType") {
                      return (
                        <div key={spec.key} className="flex flex-col gap-1 col-span-2 sm:col-span-1">
                          <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                            {spec.label}
                          </span>
                          <AppleSelect
                            value={formData.coverageType}
                            options={coverageOptions}
                            onChange={handleCoverageTypeChange}
                            compact
                          />
                          {spec.labelDetail && (
                            <span className="text-[10px] text-muted-foreground/70">{spec.labelDetail}</span>
                          )}
                        </div>
                      );
                    }

                    if (spec.key === "specialPerils" || spec.key === "llop") {
                      const isRequested = Boolean(formData[spec.key] || spec.value === "Requested");
                      return (
                        <div key={spec.key} className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                            {spec.label}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = !isRequested;
                                setFormData((prev) => ({ ...prev, [spec.key]: nextVal }));
                                handleSaveInlineField(spec.key, nextVal ? "Requested" : "");
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-all cursor-pointer ${
                                isRequested
                                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                                  : "bg-muted/40 border-border text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${isRequested ? "bg-emerald-400" : "bg-muted-foreground/40"}`} />
                              <span>{isRequested ? "Requested (Included)" : "Not Included (Click to Add)"}</span>
                            </button>
                            {spec.labelDetail && (
                              <span className="text-[10px] text-muted-foreground/70">{spec.labelDetail}</span>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const isCurrentlyEditing = editingFieldKey === spec.key;
                    const displayVal =
                      (spec.key === "sumInsured" || spec.key === "windscreen" || spec.key === "annualRevenue" || spec.key === "medicalLimit") && Number(spec.value) > 0
                        ? fmt(spec.value)
                        : spec.key === "employeeCount" && Number(spec.value) > 0
                        ? `${spec.value} Headcount`
                        : spec.value || "—";

                    return (
                      <div key={spec.key} className="flex flex-col gap-0.5">
                        <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                          {spec.label}
                        </span>
                        {isCurrentlyEditing ? (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <input
                              type={spec.key === "sumInsured" || spec.key === "windscreen" || spec.key === "annualRevenue" || spec.key === "employeeCount" || spec.key === "medicalLimit" ? "number" : "text"}
                              value={inlineInputs[spec.key] ?? (spec.value || "")}
                              onChange={(e) =>
                                setInlineInputs((prev) => ({ ...prev, [spec.key]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  handleSaveInlineField(spec.key, inlineInputs[spec.key] ?? spec.value);
                                }
                                if (e.key === "Escape") {
                                  setEditingFieldKey(null);
                                }
                              }}
                              placeholder={
                                spec.key === "sumInsured"
                                  ? "e.g. 75000"
                                  : spec.key === "annualRevenue"
                                  ? "e.g. 14200000"
                                  : spec.key === "employeeCount"
                                  ? "e.g. 35"
                                  : spec.key === "medicalLimit"
                                  ? "e.g. 5000"
                                  : spec.key === "planType"
                                  ? "e.g. Group Healthcare Scheme"
                                  : spec.key === "windscreen"
                                  ? "e.g. 1500"
                                  : spec.key === "ncd"
                                  ? (regConfig.region === "UK" ? "e.g. 5 Years" : regConfig.region === "US" ? "e.g. Tier 1" : "e.g. 30%")
                                  : spec.key === "engineNo"
                                  ? "e.g. L15B7-1234567"
                                  : spec.key === "chassisNo"
                                  ? "e.g. MRHFC123456..."
                                  : spec.key === "vehicleYear"
                                  ? "e.g. 2024"
                                  : spec.key === "licenseNumber"
                                  ? "e.g. DL-889922"
                                  : "Enter value..."
                              }
                              autoFocus
                              className="h-7 rounded border border-border/60 bg-background px-2 text-xs text-foreground font-mono min-w-[130px] max-w-[180px] outline-none focus:border-primary"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveInlineField(spec.key, inlineInputs[spec.key] ?? spec.value)}
                              className="h-7 px-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFieldKey(null)}
                              className="h-7 px-1.5 rounded bg-muted text-muted-foreground text-xs hover:text-foreground cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground font-mono text-xs">
                              {displayVal}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineInputs((prev) => ({ ...prev, [spec.key]: spec.value || "" }));
                                setEditingFieldKey(spec.key);
                              }}
                              className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5"
                              title={`Edit ${spec.label}`}
                            >
                              <PencilSimple size={12} />
                            </button>
                          </div>
                        )}
                        {spec.labelDetail && (
                          <span className="text-[10px] text-muted-foreground/70">{spec.labelDetail}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. Supporting Proof Documents Checklist & Attachments */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Supporting Proof Documents
                  </span>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt"
                    multiple
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      targetUploadSlotRef.current = null;
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-semibold transition-colors cursor-pointer border border-border/50 shadow-2xs"
                  >
                    <Paperclip size={13} className="text-foreground" weight="bold" />
                    <span>Attach Document</span>
                  </button>
                </div>

                {/* AI Document Intelligence Auto-Fill Banner (Phase 1A) */}
                {isExtractingDoc && (
                  <div className="rounded-xl border border-primary/30 bg-card p-3 flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-2.5 text-xs text-foreground font-medium">
                      <Sparkle size={15} weight="fill" className="text-primary animate-pulse shrink-0" />
                      <span>Extracting underwriting fields from document via Local AI Engine...</span>
                    </div>
                  </div>
                )}

                {aiExtractedSuggestion && !isExtractingDoc && (
                  <div className="rounded-xl border border-primary/40 bg-card p-3.5 flex flex-col gap-3 shadow-md">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="h-6 w-6 rounded-md bg-primary/15 text-primary flex items-center justify-center shrink-0">
                          <Sparkle size={14} weight="fill" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground truncate">
                            AI Discovered {aiExtractedSuggestion.fieldCount} Underwriting Field{aiExtractedSuggestion.fieldCount === 1 ? "" : "s"}
                          </p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            Source: {aiExtractedSuggestion.docName} · Engine: {aiExtractedSuggestion.modelUsed || "Local Deterministic + AI"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={handleApplyAiExtractedFields}
                          className="inline-flex items-center gap-1.5 h-7 px-3 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                        >
                          <Sparkle size={12} weight="fill" />
                          <span>Auto-Fill {aiExtractedSuggestion.fieldCount} Fields</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAiExtractedSuggestion(null)}
                          className="inline-flex items-center h-7 px-2 rounded-md border border-border bg-background text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 border-t border-border/50">
                      {Object.entries(aiExtractedSuggestion.fields).map(([key, val]) => (
                        <div
                          key={key}
                          className="rounded-md bg-muted/40 border border-border/50 px-2 py-1 flex flex-col min-w-0"
                        >
                          <span className="text-[9px] uppercase tracking-wider font-semibold text-muted-foreground truncate">
                            {key.replace(/([A-Z])/g, " $1").trim()}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-foreground truncate" title={String(val)}>
                            {String(val)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Checklist of required proof types */}
                <div className="rounded-xl border border-border/40 bg-card/40 divide-y divide-border/20">
                  {readiness.requiredDocuments.map((doc) => {
                    const matchedDoc = attachedDocuments.find((d) => matchDocumentToRequirement(d, doc));
                    return (
                      <div key={doc.key} className="p-3 flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {doc.isAttached ? (
                            <CheckCircle size={15} weight="fill" className="text-emerald-400 shrink-0" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-amber-400/80 shrink-0" />
                          )}
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-medium text-foreground">{doc.label}</span>
                              {matchedDoc && (
                                <span className="text-[10px] text-emerald-400 font-mono truncate max-w-[160px]">
                                  ({matchedDoc.name})
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground">{doc.rationale}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                              doc.isAttached
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {doc.isAttached ? "Attached" : "Pending"}
                          </span>
                          {!doc.isAttached && (
                            <div className="flex items-center gap-1.5">
                              {(doc.key === "vehicle_grant" || doc.key === "vehicle_title" || doc.key === "registration_doc" || doc.key === "prior_cover_note") && (
                                <button
                                  type="button"
                                  onClick={handleFetchFromLiveRegistry}
                                  disabled={isFetchingRegistry}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary hover:bg-primary/20 border border-primary/25 transition-colors cursor-pointer disabled:opacity-50"
                                  title={`Query official ${regConfig.registryName}`}
                                >
                                  <ShieldCheck size={12} weight="bold" />
                                  <span>{isFetchingRegistry ? "Checking..." : regConfig.registryLookupButton || "JPJ Lookup"}</span>
                                </button>
                              )}
                              {(doc.key === "ssm_certificate" || doc.key === "business_registration") && (
                                <button
                                  type="button"
                                  onClick={handleFetchFromLiveRegistry}
                                  disabled={isFetchingRegistry}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary hover:bg-primary/20 border border-primary/25 transition-colors cursor-pointer disabled:opacity-50"
                                  title="Query official Corporate Registry"
                                >
                                  <ShieldCheck size={12} weight="bold" />
                                  <span>{isFetchingRegistry ? "Checking..." : "SSM Lookup"}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => triggerSlotUpload(doc.key)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/40 transition-colors cursor-pointer"
                                title={`Upload ${doc.label}`}
                              >
                                <Plus size={11} weight="bold" />
                                <span>Upload</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Uploaded Documents List */}
                {attachedDocuments.length > 0 && (
                  <div className="flex flex-col gap-2 pt-1">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                      Attached Files ({attachedDocuments.length})
                    </span>
                    <div className="rounded-xl border border-border/40 bg-card/40 divide-y divide-border/20">
                      {attachedDocuments.map((d) => {
                        const currentTag = d.slotKey || "auto";
                        return (
                          <div
                            key={d.id}
                            className="p-3 flex items-center justify-between text-xs gap-3 hover:bg-muted/20 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <FolderOpen size={16} className="text-primary shrink-0" />
                              <span className="font-medium text-foreground truncate max-w-[170px]" title={d.name}>
                                {d.name}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                ({Math.round((d.size || 0) / 1024)} KB)
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="w-36 max-w-[144px]">
                                <AppleSelect
                                  value={currentTag}
                                  options={docTagOptions}
                                  onChange={(newVal) => handleDocTypeChange(d.id, newVal)}
                                  compact
                                />
                              </div>
                              {isAiPluginAttached() && (
                                <button
                                  type="button"
                                  onClick={() => runAiLeadExtraction(d)}
                                  disabled={isExtractingDoc}
                                  className="text-emerald-400 hover:underline text-xs inline-flex items-center gap-1 cursor-pointer bg-transparent border-none p-0 shrink-0 font-semibold disabled:opacity-50"
                                  title="Extract underwriting fields from this document via Local AI"
                                >
                                  <Sparkle size={13} weight="fill" />
                                  <span>Extract</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(d)}
                                className="text-primary hover:underline text-xs inline-flex items-center gap-1 cursor-pointer bg-transparent border-none p-0 shrink-0 font-medium"
                                title="View document preview"
                              >
                                <Eye size={13} />
                                <span>View</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveDocument(d.id)}
                                className="text-muted-foreground hover:text-destructive cursor-pointer bg-transparent border-none p-0 shrink-0"
                                title="Remove document"
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 6. Formal Client Intake Outreach (Apple Pro Action Dock) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Formal Client Outreach
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSchedulePreview((p) => !p)}
                    className="text-xs text-primary hover:underline font-semibold cursor-pointer bg-transparent border-none p-0"
                  >
                    {showSchedulePreview ? "Hide Preview" : "Preview Message"}
                  </button>
                </div>

                {/* 4 Primary Outreach Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={handleOpenWhatsAppOutreach}
                    disabled={!formData.phone}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-emerald-500/40 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-40"
                    title={formData.phone ? "Open WhatsApp with formal intake schedule" : "No phone number available"}
                  >
                    <WhatsappLogo size={15} weight="fill" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCallClient}
                    disabled={!formData.phone}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-border/60 bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-semibold transition-all cursor-pointer shadow-2xs disabled:opacity-40"
                    title={formData.phone ? `Call ${formData.phone}` : "No phone number available"}
                  >
                    <PhoneCall size={15} />
                    <span>Call</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenEmailOutreach}
                    disabled={!formData.email}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-border/60 bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-semibold transition-all cursor-pointer shadow-2xs disabled:opacity-40"
                    title={formData.email ? "Open email client with formal underwriting letter" : "No email address available"}
                  >
                    <EnvelopeSimple size={15} weight="bold" />
                    <span>Email Letter</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopySchedule}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-border/60 bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-semibold transition-all cursor-pointer shadow-2xs"
                    title="Copy formal intake schedule to clipboard"
                  >
                    {copiedSchedule ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{copiedSchedule ? "Copied" : "Copy Schedule"}</span>
                  </button>
                </div>

                {/* Collapsible Message Preview */}
                {showSchedulePreview && (
                  <div className="p-3 rounded-xl bg-card/60 border border-border/40 flex flex-col gap-1.5 animate-in fade-in duration-100">
                    <span className="text-[11px] font-bold text-foreground">Generated Underwriting Schedule</span>
                    <pre className="text-xs text-muted-foreground font-mono leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto p-2.5 rounded-lg bg-background/80 border border-border/30">
                      {generateProfessionalIntakeSchedule(formData, readiness, "whatsapp", {
                        agencyName: settings?.agencyName || "PelSure Agency",
                        region: activeRegion,
                      })}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: INBOUND MESSAGE TRANSCRIPT */}
          {activeDrawerTab === "transcript" && (
            <div className="rounded-xl border border-border/40 p-4 flex flex-col gap-2.5 bg-card/40 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <FileText size={14} className="text-primary" />
                  <span>Original Inbound Message</span>
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {lead.createdAt ? new Date(lead.createdAt).toLocaleString() : ""}
                </span>
              </div>
              <pre className="text-xs text-foreground/90 bg-background/80 p-3 rounded-lg font-mono leading-relaxed whitespace-pre-wrap max-h-96 overflow-y-auto border border-border/30">
                {lead.rawMessage || lead.notes || "No raw email body recorded for this lead"}
              </pre>
            </div>
          )}
        </div>

        {/* ── Apple Pro Sticky Footer ── */}
        <div className="p-4 border-t border-border/40 bg-card/70 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDelete}
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-border/40 bg-background/80 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
            title="Delete Lead"
          >
            <Trash size={15} />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCallbackModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/40 bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-semibold transition-all cursor-pointer shadow-2xs"
              title="Schedule a callback or follow-up task in PelSure"
            >
              <PhoneCall size={14} weight="bold" className="text-primary" />
              <span>Schedule Callback</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowReplyParser((p) => {
                  const nextState = !p;
                  if (nextState) {
                    setTimeout(() => {
                      replyParserRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }, 50);
                  }
                  return nextState;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer shadow-2xs ${
                showReplyParser
                  ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80 border-border/40"
              }`}
              title="Paste reply from WhatsApp, Email, or Call to auto-fill missing fields"
            >
              <ChatCircleDots size={14} className={showReplyParser ? "text-emerald-400" : "text-muted-foreground"} weight="bold" />
              <span>{showReplyParser ? "Close Parser" : "Smart Parse Reply"}</span>
            </button>

            {isClientLinked ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const c = matchedClient;
                    if (c) {
                      if (typeof setEditingClient === "function") setEditingClient(c);
                      useAppStore.setState({ editingClient: c, activeClientId: c.id });
                      if (typeof setActivePage === "function") setActivePage("EditClient");
                      else useAppStore.setState({ activePage: "EditClient" });
                      onClose?.();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 text-xs font-semibold transition-colors cursor-pointer"
                  title="Client active & linked — click to open Edit Client profile"
                >
                  <CheckCircle size={14} weight="fill" />
                  <span>Client Linked</span>
                </button>

                <button
                  type="button"
                  onClick={handleConvertAndLaunchQuote}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-95 transition-all cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                  title="Launch Quote Wizard with pre-populated parameters"
                >
                  <Lightning size={14} weight="fill" />
                  <span>Start Quote</span>
                  <ArrowRight size={13} weight="bold" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCreateClientInDrawer}
                  disabled={isCreatingClient}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-primary/50 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                  title="Promote lead to verified client in SQLite directory"
                >
                  <UserPlus size={14} weight="bold" />
                  <span>{isCreatingClient ? "Adding..." : "Add as Client"}</span>
                </button>

                {!hasMissingGaps && (
                  <button
                    type="button"
                    onClick={handleConvertAndLaunchQuote}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-95 transition-all cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                    title="Launch Quote Wizard with pre-populated parameters"
                  >
                    <Lightning size={14} weight="fill" />
                    <span>Start Quote</span>
                    <ArrowRight size={13} weight="bold" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

      </div>

      {/* Interactive Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="relative w-full max-w-5xl max-h-[92vh] bg-card border border-border/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            style={{ backgroundColor: "hsl(var(--card))" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/60 bg-muted/30">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText size={18} className="text-primary shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-bold text-foreground truncate" title={previewDoc.name}>
                    {previewDoc.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {previewDoc.type || "Document"} • {Math.round((previewDoc.size || 0) / 1024)} KB
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {previewDoc.dataUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() => handlePrintPreviewDoc(previewDoc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 bg-secondary hover:bg-secondary/80 text-foreground text-xs font-semibold transition-colors cursor-pointer"
                      title="Print document"
                    >
                      <Printer size={14} weight="bold" />
                      <span>Print</span>
                    </button>
                    <a
                      href={previewDoc.dataUrl}
                      download={previewDoc.name || "document"}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 bg-secondary hover:bg-secondary/80 text-foreground text-xs font-semibold transition-colors cursor-pointer"
                      title="Download file"
                    >
                      <DownloadSimple size={14} />
                      <span>Download</span>
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer"
                  title="Close preview"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Modal Content Body */}
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[400px] bg-background/50">
              {(() => {
                const type = (previewDoc.type || "").toLowerCase();
                const name = (previewDoc.name || "").toLowerCase();
                const dataUrl = previewDoc.dataUrl || "";

                if (!dataUrl) {
                  return (
                    <div className="flex flex-col items-center justify-center gap-3 p-8 text-center max-w-sm mx-auto">
                      <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
                        <FileText size={24} />
                      </div>
                      <span className="text-sm font-semibold text-foreground">
                        Document Content Not Cached
                      </span>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        This attachment record was logged before inline file caching was activated. Please re-upload the file or request a fresh copy from the client.
                      </p>
                    </div>
                  );
                }

                if (type.includes("pdf") || name.endsWith(".pdf")) {
                  return (
                    <div className="w-full h-[75vh] flex flex-col rounded-xl overflow-hidden border border-border/40 bg-card">
                      <PdfViewer
                        data={dataUrl}
                        fileName={previewDoc.name}
                        className="w-full h-full"
                      />
                    </div>
                  );
                }

                if (
                  type.startsWith("image/") ||
                  name.endsWith(".jpg") ||
                  name.endsWith(".jpeg") ||
                  name.endsWith(".png") ||
                  name.endsWith(".webp")
                ) {
                  return (
                    <div className="w-full max-h-[75vh] flex items-center justify-center overflow-auto p-4 bg-[#0a0e17] rounded-xl border border-border/40">
                      <img
                        src={dataUrl}
                        alt={previewDoc.name}
                        className="max-h-[70vh] max-w-full rounded-lg object-contain shadow-2xl"
                      />
                    </div>
                  );
                }

                if (
                  type.includes("csv") ||
                  name.endsWith(".csv") ||
                  type.includes("text") ||
                  name.endsWith(".txt")
                ) {
                  let textContent = "";
                  try {
                    if (dataUrl.startsWith("data:")) {
                      const b64 = dataUrl.split(",")[1] || "";
                      textContent = atob(b64);
                    } else {
                      textContent = dataUrl;
                    }
                  } catch {
                    textContent = "Unable to decode text preview.";
                  }

                  if (type.includes("csv") || name.endsWith(".csv")) {
                    const rows = parseCsvToRows(textContent);
                    const headers = rows[0] || [];
                    const bodyRows = rows.slice(1, 200);
                    return (
                      <div className="w-full max-h-[75vh] overflow-auto rounded-xl border border-border/50 bg-card">
                        <table className="w-full text-left text-xs font-mono border-collapse">
                          <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur-sm border-b border-border/60 shadow-xs">
                            <tr>
                              {headers.map((h, i) => (
                                <th key={i} className="p-2.5 font-bold text-foreground whitespace-nowrap border-r border-border/30 last:border-r-0">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/20">
                            {bodyRows.map((row, ri) => (
                              <tr key={ri} className="hover:bg-muted/40 transition-colors odd:bg-card even:bg-muted/10">
                                {row.map((cell, ci) => (
                                  <td key={ci} className="p-2.5 text-foreground/90 whitespace-nowrap border-r border-border/20 last:border-r-0">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {rows.length > 200 && (
                          <div className="text-[11px] text-muted-foreground font-mono p-2 text-center border-t border-border/30">
                            Showing first 200 of {rows.length} rows
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <pre className="w-full max-h-[70vh] overflow-auto p-4 rounded-lg bg-card border border-border/40 text-xs font-mono text-foreground whitespace-pre-wrap leading-relaxed">
                      {textContent}
                    </pre>
                  );
                }

                return (
                  <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
                    <FileText size={48} className="text-muted-foreground" />
                    <span className="text-sm font-semibold text-foreground">
                      Preview not directly available for this format
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {previewDoc.name} ({previewDoc.type})
                    </span>
                    {dataUrl && (
                      <a
                        href={dataUrl}
                        download={previewDoc.name}
                        className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Download File
                      </a>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Quick Callback / Follow-Up Modal */}
      {showCallbackModal && (
        <QuickCallbackModal
          lead={lead}
          isOpen={showCallbackModal}
          onClose={() => setShowCallbackModal(false)}
          onSuccess={() => {
            if (typeof loadLeads === "function") loadLeads();
          }}
        />
      )}
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}
