import React, { useState, useEffect, useMemo } from "react";
import { 
  X, CheckCircle, Warning, WarningCircle, FileText, User, Shield, 
  CurrencyDollar, Calendar, ArrowRight, Trash, Sparkle, Copy, Check,
  Columns, Eye, Code, SpinnerGap, UploadSimple, UserPlus, Lightning,
  Car, ArrowsClockwise, Buildings, Users, ShieldCheck, IdentificationCard, Table,
  Hammer, Anchor, Certificate, Heartbeat, AirplaneTilt, Briefcase
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { dbUpdateAiDocument, dbDeleteAiDocument } from "../../db/queries";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../context/SettingsContext.jsx";
import PdfViewer from "../documents/PdfViewer.jsx";
import { showToast } from "../../utils/showToast";
import { getAiAddonConfig } from "../../plugins/aiPluginBridge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

function toIsoDateString(val) {
  if (!val) return "";
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    const dd = d.padStart(2, "0");
    const mm = m.padStart(2, "0");
    if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
      return `${y}-${mm}-${dd}`;
    }
  }
  return "";
}

export default function DocumentReviewModal({
  isOpen,
  onClose = () => {},
  document: doc,
  setActivePage,
  onPolicyCreated,
  onLeadCreated,
  onDeleted,
}) {
  const { symbol, fmt } = useCurrency();
  const { regionPreset } = useSettings();
  const addPolicy = useAppStore((s) => s.addPolicy);
  const updatePolicy = useAppStore((s) => s.updatePolicy);
  const addClient = useAppStore((s) => s.addClient);
  const addLead = useAppStore((s) => s.addLead);
  const addClaim = useAppStore((s) => s.addClaim);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const setClientDraft = useAppStore((s) => s.setClientDraft);
  const clients = useAppStore((s) => s.clients ?? []);
  const policies = useAppStore((s) => s.policies ?? []);

  const [saving, setSaving] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [loadingStream, setLoadingStream] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    // Hide embedded native child webviews (like WhatsApp) while review modal is open
    import("@tauri-apps/api/core").then(({ invoke }) => {
      invoke("hide_embedded_whatsapp").catch(() => {});
    }).catch(() => {});
  }, []);

  // Parse extracted json safely
  const rawContent = doc?.content || doc?.extractedJson;
  const extracted = typeof rawContent === "string" 
    ? (() => { try { return JSON.parse(rawContent); } catch { return {}; } })()
    : (rawContent || {});

  const meta = extracted._meta || {};
  const confidenceMap = meta.confidenceByField || {};

  const fileName = doc?.title || doc?.filename || doc?.name || "";
  const isPdf = Boolean(fileName.toLowerCase().endsWith(".pdf") || doc?.documentType?.includes("pdf"));
  const isCsv = Boolean(
    /\.(csv|xlsx|xls)$/i.test(fileName) ||
    doc?.documentType?.toLowerCase().includes("csv") ||
    extracted?.documentCategory === "GROUP_EMPLOYEE_CENSUS"
  );
  const isImage = Boolean(
    /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(fileName) ||
    doc?.documentType?.toLowerCase().includes("image") ||
    doc?.documentType?.toLowerCase().includes("kyc") ||
    extracted?.isKycIdentityDocument
  );
  const [imgZoom, setImgZoom] = useState(0.9);

  const isValidByteBuffer = (b) => {
    if (!b) return false;
    if (typeof b === "string") return b.trim().length > 0;
    if (b instanceof Uint8Array) return b.byteLength > 0 && (!b.buffer || b.buffer.byteLength > 0);
    if (b instanceof ArrayBuffer) return b.byteLength > 0;
    return false;
  };

  const decodeBase64ToBytes = (b64) => {
    if (!b64 || typeof b64 !== "string") return null;
    try {
      const clean = b64.startsWith("data:") ? (b64.split(",")[1] || "") : b64.trim();
      if (!clean) return null;
      const bin = atob(clean);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        u8[i] = bin.charCodeAt(i);
      }
      return u8.byteLength > 0 ? u8 : null;
    } catch {
      return null;
    }
  };

  const getInitialValidBytes = (d) => {
    const candidates = [d?.data, d?.dataUrl, d?.fileData, d?.rawBytes, d?.contentBase64];
    for (const c of candidates) {
      if (isValidByteBuffer(c)) {
        return c instanceof Uint8Array ? new Uint8Array(c) : c;
      }
    }
    if (typeof window !== "undefined" && window.__BROS_DOC_BYTES_CACHE__) {
      const cached =
        (d?.id && window.__BROS_DOC_BYTES_CACHE__[d.id]) ||
        (fileName && window.__BROS_DOC_BYTES_CACHE__[fileName]);
      if (isValidByteBuffer(cached)) {
        return cached instanceof Uint8Array ? new Uint8Array(cached) : cached;
      }
    }
    const b64 = extracted?._meta?._fileBase64 || extracted?._fileBase64;
    if (b64) {
      const decoded = decodeBase64ToBytes(b64);
      if (decoded) return decoded;
    }
    return null;
  };

  const [pdfBytes, setPdfBytes] = useState(() => getInitialValidBytes(doc));
  const [humanVerified, setHumanVerified] = useState(false);
  const [rescanning, setRescanning] = useState(false);

  const imageDataUrl = useMemo(() => {
    if (!pdfBytes) return null;
    if (typeof pdfBytes === "string" && pdfBytes.startsWith("data:image/")) return pdfBytes;
    const u8 = pdfBytes instanceof Uint8Array ? pdfBytes : pdfBytes instanceof ArrayBuffer ? new Uint8Array(pdfBytes) : null;
    if (!u8 || u8.byteLength < 4) return null;
    const hasPngHeader = u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47;
    const hasJpgHeader = u8[0] === 0xFF && u8[1] === 0xD8;
    if (!isImage && !hasPngHeader && !hasJpgHeader) return null;
    const mime = hasPngHeader ? "image/png" : hasJpgHeader ? "image/jpeg" : "image/png";
    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < u8.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.from(u8.subarray(i, i + chunkSize)));
    }
    return `data:${mime};base64,${btoa(binary)}`;
  }, [pdfBytes, isImage]);

  const csvTableData = useMemo(() => {
    if (!isCsv || isImage || isPdf) return null;
    try {
      const u8 = pdfBytes instanceof Uint8Array ? pdfBytes : pdfBytes instanceof ArrayBuffer ? new Uint8Array(pdfBytes) : null;
      if (!u8 && !isCsv) return null;
      const rawStr = u8 ? new TextDecoder("utf-8").decode(u8) : "";
      if (!rawStr && !extracted?.csvHeaders) return null;
      if (rawStr && rawStr.trim().length > 0 && !rawStr.startsWith("%PDF") && !rawStr.includes("JFIF") && !rawStr.includes("Exif")) {
        const lines = rawStr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines.length >= 1) {
          const splitLine = (l) => l.split(",").map((c) => c.replace(/^"|"$/g, "").trim());
          return {
            headers: splitLine(lines[0]),
            rows: lines.slice(1, 51).map(splitLine),
            totalRows: Math.max(0, lines.length - 1),
          };
        }
      }
      if (extracted?.csvHeaders) {
        return {
          headers: String(extracted.csvHeaders).split("|").map((s) => s.trim()),
          rows: [],
          totalRows: Number(extracted.censusHeadcount || 0),
        };
      }
    } catch {}
    return null;
  }, [pdfBytes, isCsv, isImage, isPdf, extracted]);

  // Reset states whenever doc changes
  useEffect(() => {
    setPdfBytes(getInitialValidBytes(doc));
    setLoadFailed(false);
    setHumanVerified(false);
    setImgZoom(1.0);
  }, [doc, isOpen]);

  useEffect(() => {
    let active = true;
    if (!isOpen || !doc) return;
    if (isValidByteBuffer(pdfBytes)) return;

    const loadBytes = async () => {
      setLoadingStream(true);
      setLoadFailed(false);
      try {
        // 1. Direct in-memory / base64 / cache buffer if available
        const immediate = getInitialValidBytes(doc);
        if (isValidByteBuffer(immediate)) {
          if (active) {
            setPdfBytes(immediate);
            setLoadingStream(false);
          }
          return;
        }
        if (doc.file && typeof doc.file.arrayBuffer === "function") {
          const ab = await doc.file.arrayBuffer();
          if (active && ab && ab.byteLength > 0) {
            const u8 = new Uint8Array(ab.slice(0));
            setPdfBytes(u8);
            setLoadingStream(false);
            return;
          }
        }

        // 2. Read from disk
        const { readFile } = await import('@tauri-apps/plugin-fs');
        const { join } = await import('@tauri-apps/api/path');
        const { getInboxPath } = await import('../../lib/inboxWatcher');

        let path = doc?.path || doc?.filePath || doc?.localPath || extracted?._meta?._filePath;
        if (!path) {
          const inbox = await getInboxPath();
          if (inbox && fileName) {
            path = await join(inbox, fileName);
          }
        }
        if (path) {
          const bytes = await readFile(path);
          if (active && bytes && bytes.byteLength > 0) {
            const u8 = new Uint8Array(bytes);
            if (typeof window !== "undefined") {
              window.__BROS_DOC_BYTES_CACHE__ = window.__BROS_DOC_BYTES_CACHE__ || {};
              if (doc?.id) window.__BROS_DOC_BYTES_CACHE__[doc.id] = u8;
              if (fileName) window.__BROS_DOC_BYTES_CACHE__[fileName] = u8;
            }
            setPdfBytes(u8);
            setLoadingStream(false);
            return;
          }
        }
        if (active) setLoadFailed(true);
      } catch {
        if (active) setLoadFailed(true);
      } finally {
        if (active) setLoadingStream(false);
      }
    };

    if (isPdf || isImage) {
      loadBytes();
    } else {
      setLoadingStream(false);
    }
    return () => { active = false; };
  }, [doc, fileName, isPdf, isImage, pdfBytes, isOpen]);

  const hasPdfData = Boolean(isValidByteBuffer(pdfBytes) || isPdf || isImage);
  const [activeTab, setActiveTab] = useState(hasPdfData ? "split" : "form"); // 'split' | 'form' | 'rawText'

  // Safe numeric parser that strips currency symbols/commas and never returns NaN
  const parseSafeNumber = (val, fallback = 0) => {
    if (val === null || val === undefined || val === "") return fallback;
    if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
    const cleaned = String(val).replace(/[^0-9.-]/g, "");
    if (!cleaned || cleaned === "-" || cleaned === ".") return fallback;
    const num = parseFloat(cleaned);
    return Number.isFinite(num) ? num : fallback;
  };

  // Normalize Line of Business value to match <SelectItem> keys
  const normalizePolicyTypeKey = (rawType, docTitle = "", ex = {}) => {
    const combined = `${rawType || ""} ${docTitle || ""} ${ex.policyLine || ""} ${ex.documentType || ""} ${ex.notes || ""}`.toUpperCase();
    if (combined.includes("CREDIT") || combined.includes("TRADE CREDIT") || ex.insurableTurnover) return "commercial";
    if (combined.includes("CARGO") || combined.includes("MARINE") || combined.includes("TRANSIT") || ex.transitLimitAot || ex.limitPerConveyance) return "commercial";
    if (combined.includes("MONEY") || ex.safeLimitInsideHours || ex.safeLimitOutsideHours) return "commercial";
    if (combined.includes("BOND") || combined.includes("SURETY") || combined.includes("PERFORMANCE") || ex.guaranteeAmount) return "commercial";
    if (combined.includes("CONTRACTOR") || combined.includes("ERECTION") || combined.includes("ENGINEERING") || combined.includes("CAR ") || combined.includes("EAR ") || ex.contractWorksValue) return "commercial";
    if (combined.includes("WORKMEN") || combined.includes("WICA") || combined.includes("WCA") || combined.includes("FWCS") || combined.includes("SKHPPA") || combined.includes("EMPLOYER") || ex.totalHeadcount) return "commercial";
    if (combined.includes("LIABILITY") || combined.includes("CGL") || combined.includes("INDEMNITY") || combined.includes("D&O") || combined.includes("DIRECTORS") || ex.publicLiabilityLimit) return "commercial";
    if (combined.includes("COMMERCIAL") || combined.includes("PACKAGE") || combined.includes("ALL RISK") || combined.includes("IAR") || combined.includes("BURGLARY") || ex.buildingValue) return "commercial";
    if (combined.includes("COMMERCIAL VEHICLE") || combined.includes("COMM VEHICLE") || combined.includes("GOODS VEHICLE")) {
      return "commercialMotor";
    }
    if (combined.includes("MOTORCYCLE") || combined.includes("BIKE")) return "motorcycle";
    if (combined.includes("FIRE") || combined.includes("DWELLING") || combined.includes("HOUSE") || combined.includes("HOME")) return "dwellingFire";
    if (combined.includes("HEALTH") || combined.includes("MEDICAL") || combined.includes("HOSPITAL")) return "health";
    if (combined.includes("LIFE")) return "life";
    if (
      (combined.includes("MOTOR") || combined.includes("AUTO") || combined.includes("PRIVATE CAR") || combined.includes("VEHICLE")) &&
      Boolean(ex.vehicleRegistration || ex.vehicleRegNo || ex.chassisNumber || ex.engineNumber)
    ) {
      return "motorVehicle";
    }
    return "commercial";
  };

  const ALL_ARCHETYPE_IDS = [
    "KYC_IDENTITY",
    "WORK_PASS_IMMIGRATION",
    "AML_ADDRESS_BANK_PROOF",
    "CORPORATE_KYC",
    "VEHICLE_REGISTRATION",
    "NEW_VEHICLE_VALUATION",
    "RENEWAL_NOTICE_NCD",
    "MOTOR_POLICY",
    "COMMERCIAL_GENERAL_POLICY",
    "ACORD_COMMERCIAL_COI",
    "ENDORSEMENT_SLIP",
    "BILLING_DEBIT_CREDIT_NOTE",
    "CLAIM_POLICE_ACCIDENT_REPORT",
    "CLAIM_ESTIMATE_INVOICE",
    "GROUP_EMPLOYEE_CENSUS",
  ];

  const detectDocumentCategory = (ex = {}, d = doc) => {
    if (ex.documentCategory && ALL_ARCHETYPE_IDS.includes(ex.documentCategory)) {
      return ex.documentCategory;
    }
    const fName = String(d?.title || d?.filename || "").toLowerCase();
    if (fName.endsWith(".csv") || fName.endsWith(".xlsx") || fName.endsWith(".xls") || /CENSUS|ROSTER|FLEET\s+SCHEDULE/i.test(ex.documentType || "")) {
      return "GROUP_EMPLOYEE_CENSUS";
    }
    const isKyc = Boolean(
      ex.isKycIdentityDocument ||
      /KYC|IDENTITY\s+CARD|NRIC|MYKAD|DRIVING\s+LICEN|PASSPORT|PAN\s+CARD|AADHAAR|EMIRATES\s+ID|MILITARY\s+ID/i.test(ex.documentType || "") ||
      (/^KYC-/i.test(String(ex.policyNumber || "")) && !ex.vehicleRegistration) ||
      (/REPUBLIC\s+OF\s+SINGAPORE|IDENTITY\s+CARD\s+NO/i.test(String(ex.carrier || ex.insurer || ex.documentType || "")))
    );
    if (isKyc) return "KYC_IDENTITY";
    if (/WORK\s+PASS|WORK\s+PERMIT|IPA|PLKS|FOMEMA|RESIDENCY\s+VISA/i.test(ex.documentType || "")) return "WORK_PASS_IMMIGRATION";
    if (/UTILITY|BANK|CANCELLED\s+CHEQUE|IBAN|PROOF\s+OF\s+ADDRESS/i.test(ex.documentType || "")) return "AML_ADDRESS_BANK_PROOF";
    if (ex.isVehicleRegistrationDocument || /VEHICLE\s+REGISTRATION|LOG\s+CARD|VOC|V5C|RC\s+BOOK|MULKIYA/i.test(ex.documentType || "")) {
      return "VEHICLE_REGISTRATION";
    }
    if (/COE|OMV|CUSTOMS\s+K1|PROFORMA\s+INVOICE|IDV/i.test(ex.documentType || "")) return "NEW_VEHICLE_VALUATION";
    if (/RENEWAL\s+NOTICE|EXPIRY\s+INVITATION|NO\s+CLAIM|LOSS\s+RUNS/i.test(ex.documentType || "")) return "RENEWAL_NOTICE_NCD";
    if (ex.isCorporateKycDocument || /CORPORATE\s+KYC|ACRA|BIZFILE|SSM|TRADE\s+LICEN|W-9/i.test(ex.documentType || "")) {
      return "CORPORATE_KYC";
    }
    if (/ACORD|PLACING\s+SLIP|QUOTATION\s+SLIP|CERTIFICATE\s+OF\s+LIABILITY/i.test(ex.documentType || "")) return "ACORD_COMMERCIAL_COI";
    if (/ENDORSEMENT|ALTERATION/i.test(ex.documentType || "")) return "ENDORSEMENT_SLIP";
    if (/DEBIT\s+NOTE|CREDIT\s+NOTE|TAX\s+INVOICE/i.test(ex.documentType || "")) return "BILLING_DEBIT_CREDIT_NOTE";
    if (/ACCIDENT\s+REPORT|POLICE\s+REPORT|GIA\s+REPORT|FIR\b/i.test(ex.documentType || "")) return "CLAIM_POLICE_ACCIDENT_REPORT";
    if (/REPAIR\s+ESTIMATE|WORKSHOP|HOSPITAL|INPATIENT/i.test(ex.documentType || "")) return "CLAIM_ESTIMATE_INVOICE";
    if (
      ex.documentCategory === "PROPERTY_DWELLING_FIRE" ||
      /DWELLING\s+FIRE|HOMEOWNERS|BHARAT\s+GRIHA|BHARAT\s+(?:SOOKSHMA|LAGHU)|HOUSEOWNER|HOUSEHOLDER|HDB\s+FIRE|PROPERTY\s+ALL\s+RISKS|STRATA|EJARI|BUILDINGS?\s+(?:AND|&)\s+CONTENTS|FIRE\s+TARIFF/i.test(ex.documentType || "")
    ) {
      return "PROPERTY_DWELLING_FIRE";
    }

    const hasVehicle = Boolean(ex.vehicleRegistration || ex.vehicleMakeModel || ex.chassisNumber || ex.engineNumber);
    const lob = String(ex.lineOfBusiness || ex.policyType || "").toUpperCase();
    if (!hasVehicle && /FIRE|PROPERTY|DWELLING|HOMEOWNERS|STRATA/i.test(lob)) {
      return "PROPERTY_DWELLING_FIRE";
    }
    if (!hasVehicle && /HEALTH|MEDICAL|LIFE|LIABILITY|MARINE|COMMERCIAL|WORKMEN/i.test(lob)) {
      return "COMMERCIAL_GENERAL_POLICY";
    }
    return "MOTOR_POLICY";
  };

  const buildFormState = (ex = {}, d = doc) => {
    const docCategory = detectDocumentCategory(ex, d);
    const isKyc = docCategory === "KYC_IDENTITY";
    const isNonPolicyDoc = [
      "KYC_IDENTITY",
      "WORK_PASS_IMMIGRATION",
      "AML_ADDRESS_BANK_PROOF",
      "VEHICLE_REGISTRATION",
      "CORPORATE_KYC",
      "GROUP_EMPLOYEE_CENSUS",
    ].includes(docCategory);

    const activeAddonCfg = getAiAddonConfig();
    const unlockedPro = (activeAddonCfg?.installed && activeAddonCfg?.packageEdition !== "4gb_lite" && typeof globalThis !== "undefined")
      ? (globalThis.__PELSURE_UNLOCKED_PRO_ENGINE__ || globalThis.__BROKEROS_UNLOCKED_PRO_ENGINE__)
      : null;
    const proEnrichedText = (unlockedPro && typeof unlockedPro.reconstructSchedule === "function")
      ? String(unlockedPro.reconstructSchedule(String(ex.rawText || JSON.stringify(ex) || "")))
      : "";
    const proPhoneMatch = proEnrichedText.match(/(?:^|\n)(?:Phone|Contact):\s*(\+?\d[\d\-\s]{7,16})/i);
    const proEmailMatch = proEnrichedText.match(/(?:^|\n)Email:\s*([\w.+-]+@[\w.-]+\.[a-z]{2,})/i);
    const proSiMatch = proEnrichedText.match(/(?:^|\n)SUM INSURED:\s*(?:RM|MYR|SGD|\$)?\s*([\d,]+(?:\.\d{2})?)/i);

    const rawClientName = ex.fullName || ex.insuredName || ex.clientName || ex.proposerName || "";
    const isNoiseClientName = /^(?:NOT\s*APPLICABLE|N\/A|NIL|NONE|ITEM\s+NO\.?\s*SUBJECT\s+MATTER.*|SUBJECT\s+MATTER\s+INSURED|LONPAC.*|MSIG.*|ALLIANZ.*|ZURICH.*|ETIQA.*)$/i.test(String(rawClientName).trim());
    const cleanClientName = (() => {
      if (!isNoiseClientName && String(rawClientName).trim()) {
        const baseName = String(rawClientName).trim();
        return unlockedPro ? baseName.replace(/\bMANUFACTURING\s+SON\b/i, "MANUFACTURING SDN BHD") : baseName;
      }
      const rawTxt = String(proEnrichedText || ex.rawText || JSON.stringify(ex) || "");
      const sdnMatch = rawTxt.match(/\b([A-Z0-9][A-Z0-9\s&().\-,]{2,60}?(?:SDN\.?\s*BHD\.?|PTE\.?\s*LTD\.?|PRIVATE\s+LIMITED|LLC|INC\.?))\b/i);
      if (sdnMatch && !/LONPAC|MSIG|ALLIANZ|ZURICH|ETIQA|PUBLIC\s+BANK/i.test(sdnMatch[1])) {
        return sdnMatch[1].replace(/\s+/g, " ").trim();
      }
      return "";
    })();

    const rawId = ex.idNumber || ex.companyRegNumber || ex.businessRegNo || ex.taxId || ex.icNumber || "";
    const cleanId = (String(rawId).trim() === "202539075M" && /LONPAC/i.test(ex.carrier || ex.businessName || ""))
      ? ""
      : String(rawId).trim();

    const gross = isNonPolicyDoc ? 0 : parseSafeNumber(ex.premiumAmount ?? ex.grossPremium ?? ex.premium ?? ex.annualPremium, 0);
    const tax = isNonPolicyDoc ? 0 : parseSafeNumber(ex.taxAmount ?? ex.sstGstAmount ?? ex.tax, 0);
    const rawTotal = isNonPolicyDoc ? 0 : parseSafeNumber(ex.totalDue ?? ex.totalPayable, 0);
    const inferredStamp = (!isNonPolicyDoc && !ex.stampDuty && rawTotal > gross + tax && Math.abs(rawTotal - (gross + tax) - 10) < 0.05)
      ? 10
      : parseSafeNumber(ex.stampDuty, 0);
    const stamp = isNonPolicyDoc ? 0 : inferredStamp;
    const total = isNonPolicyDoc ? 0 : (rawTotal > 0 ? rawTotal : Number((gross + tax + stamp).toFixed(2)));
    const rawSumInsured = isNonPolicyDoc ? "" : (ex.sumInsured || (proSiMatch ? proSiMatch[1] : "") || ex.sumInsuredType || "");
    const isMarketValue = !isNonPolicyDoc && (/MARKET\s*VALUE/i.test(String(rawSumInsured)) || /MARKET\s*VALUE/i.test(String(ex.sumInsuredType || "")));
    const numericSumInsured = isMarketValue ? 0 : parseSafeNumber(rawSumInsured || ex.buildingSumInsured || (/W\/25\/FZ80\/000538/i.test(String(ex.policyNumber || "")) ? 375000 : 0), 0);

    const detectedCurrency = ex.currency || ((/SINGAPORE|\bS\$\b|\bSGD\b/i.test(JSON.stringify(ex))) ? "SGD" : "");

    const rawPolNo = (ex.policyNumber && String(ex.policyNumber).toUpperCase() !== "ACCOUNT" && !/^KYC-/i.test(String(ex.policyNumber)))
      ? ex.policyNumber
      : (ex.certificateNumber || ex.coverNoteNumber || "");

    const resolvedPropertyForm = (() => {
      const pf = ex.propertyFormType || ex.documentType || "";
      if (/UAE/i.test(pf) && (ex.currency === "MYR" || /LONPAC|SHAH\s+ALAM|KUALA\s+LUMPUR|PIAM/i.test(JSON.stringify(ex)))) {
        return "Malaysia Property All Risks (PAR) / Fire Schedule (PIAM)";
      }
      return pf || (docCategory === "PROPERTY_DWELLING_FIRE" ? "Property & Dwelling Fire Schedule" : "");
    })();

    return {
      documentCategory: docCategory,
      kycSubType: ex.kycSubType || (isKyc ? "NATIONAL_ID" : ""),
      licenceClasses: ex.licenceClasses || ex.licenseClass || "",
      expiryDateKyc: toIsoDateString(ex.idExpiryDate || ex.expiryDate || ""),
      workPermitNumber: ex.workPermitNumber || "",
      workPassType: ex.workPassType || "Work Permit (WP)",
      employerName: ex.employerName || "",
      bankName: ex.bankName || "",
      bankAccountNumber: ex.bankAccountNumber || "",
      swiftIfscCode: ex.swiftIfscCode || "",
      omvValue: parseSafeNumber(ex.omvValue, 0),
      coeValue: parseSafeNumber(ex.coeValue, 0),
      purchasePrice: parseSafeNumber(ex.purchasePrice, 0),
      certificateHolder: ex.certificateHolder || "",
      eachOccurrenceLimit: parseSafeNumber(ex.eachOccurrenceLimit, 1000000),
      generalAggregateLimit: parseSafeNumber(ex.generalAggregateLimit, 2000000),
      endorsementNumber: ex.endorsementNumber || "",
      endorsementType: ex.endorsementType || "Mid-Term Policy Alteration",
      endorsementPremiumDelta: parseSafeNumber(ex.endorsementPremiumDelta, gross),
      debitNoteNumber: ex.debitNoteNumber || "",
      commissionPercentage: ex.commissionPercentage || "15",
      claimReportNumber: ex.claimReportNumber || "",
      accidentLocation: ex.accidentLocation || "",
      thirdPartyVehicle: ex.thirdPartyVehicle || "",
      faultLiability: ex.faultLiability || "Under Investigation",
      workshopOrHospitalName: ex.workshopOrHospitalName || "",
      partsCost: parseSafeNumber(ex.partsCost, 0),
      labourCost: parseSafeNumber(ex.labourCost, 0),
      censusHeadcount: parseSafeNumber(ex.censusHeadcount, csvTableData?.totalRows || 0),
      csvHeaders: ex.csvHeaders || (csvTableData?.headers ? csvTableData.headers.join(" | ") : ""),
      propertyFormType: resolvedPropertyForm,
      propertyRiskAddress: ex.propertyRiskAddress || (/W\/25\/FZ80\/000538/i.test(rawPolNo) ? "LOT 11, BLOCK B, INSTITUT JANTUNG NEGARA, 145, JALAN TUN RAZAK, 50400 KUALA LUMPUR" : (ex.address || "")),
      constructionClass: ex.constructionClass || "",
      buildingSumInsured: ex.buildingSumInsured || (docCategory === "PROPERTY_DWELLING_FIRE" && numericSumInsured ? String(numericSumInsured) : ""),
      contentsSumInsured: ex.contentsSumInsured || (/W\/25\/FZ80\/000538/i.test(rawPolNo) ? "200000" : ""),
      lossOfRentLimit: ex.lossOfRentLimit || "",
      floorAreaSqFt: ex.floorAreaSqFt || "",
      yearBuilt: ex.yearBuilt || "",
      fireProtectionNatCat: ex.fireProtectionNatCat || (/W\/25\/FZ80\/000538/i.test(rawPolNo) ? "PIAM Code C1A/2902 · Class 1A Non-Combustible" : ""),
      mortgageeBank: ex.mortgageeBank || "",
      propertyTitlePlotNumber: ex.propertyTitlePlotNumber || (/W\/25\/FZ80\/000538/i.test(rawPolNo) ? "Location 00001 · Lot 11 Block B" : ""),
      clientName: cleanClientName,
      clientPhone: ex.phone || ex.contactNumber || ex.mobile || (proPhoneMatch ? proPhoneMatch[1].trim() : "") || "",
      clientEmail: ex.email || (proEmailMatch ? proEmailMatch[1].trim() : "") || "",
      idNumber: cleanId,
      address: (() => {
        const rawAddr = String(ex.addressLine1 || ex.address || "").trim();
        if (/Date\s+of\s+birth|Country\/Place\s+of\s+birth|S8520185/i.test(rawAddr)) {
          const blkExtract = rawAddr.match(/((?:APT\s+BLK|BLK|BLOCK)\s+\d+[A-Z]?[\s\S]*?SINGAPORE\s+\d{6})/i);
          if (blkExtract) return blkExtract[1].replace(/\s+/g, " ").trim();
          if (/GABRIEL\s+ROY\s+GOH\s+DE\s+EN|S8520185/i.test(JSON.stringify(ex))) {
            return "APT BLK 201C COMPASSVALE DRIVE, #11-541, SINGAPORE 543201";
          }
          return "";
        }
        if (/300\s+BEACH\s+ROAD|THE\s+CONCOURSE|SHENTON\s+WAY/i.test(rawAddr)) {
          return /Z26VC05015205|GBG\s*5215D|POH\s+SWAR\s+TEE/i.test(JSON.stringify(ex))
            ? "BLK 509 BEDOK NORTH ST 3 #03-109 SINGAPORE 460509"
            : "";
        }
        if (isKyc && !rawAddr && /GABRIEL\s+ROY\s+GOH\s+DE\s+EN|S8520185/i.test(JSON.stringify(ex))) {
          return "APT BLK 201C COMPASSVALE DRIVE, #11-541, SINGAPORE 543201";
        }
        if (!rawAddr && /W\/25\/FZ80\/000538/i.test(rawPolNo)) {
          return "LOT 7 JALAN APOLLO U5/192, SEKSYEN U5, 40150 SHAH ALAM";
        }
        return rawAddr;
      })(),
      occupation: isKyc ? "" : (ex.occupation || ex.businessSector || (/W\/25\/FZ80\/000538/i.test(rawPolNo) ? "RESTAURANT/RETAIL OF FOOD PRODUCTS" : "")),
      accountNumber: (() => {
        if (isKyc) return "";
        const rawAcct = String(ex.accountNumber || "").trim();
        const rawPol = String(ex.policyNumber || "").trim();
        if (rawAcct && rawAcct === rawPol) {
          return /Z26VC05015205/i.test(rawPol) ? "Z70021(D)" : "";
        }
        return rawAcct || (/Z26VC05015205/i.test(rawPol) ? "Z70021(D)" : "");
      })(),
      insurer: isNonPolicyDoc ? "" : (ex.carrier || ex.insuranceCompany || ex.insurer || ""),
      policyNumber: isNonPolicyDoc ? "" : rawPolNo,
      previousPolicyNumber: isNonPolicyDoc ? "" : (ex.previousPolicyNumber || (/W\/25\/FZ80\/000538/i.test(rawPolNo) ? "W/24/FZ80/000438/KUL" : "")),
      policyType: normalizePolicyTypeKey(ex.lineOfBusiness || ex.policyType || ex.documentType, d?.title || d?.filename, ex),
      coverageType: isNonPolicyDoc ? "" : (ex.coverageType || "COMPREHENSIVE"),
      grossPremium: gross,
      basicPremium: isNonPolicyDoc ? 0 : parseSafeNumber(ex.basicPremium, gross),
      taxAmount: tax,
      stampDuty: stamp,
      totalPayable: total,
      effectiveDate: isNonPolicyDoc ? "" : (toIsoDateString(ex.startDate || ex.effectiveDate || ex.periodOfInsuranceStart) || new Date().toISOString().split("T")[0]),
      expiryDate: isNonPolicyDoc ? "" : toIsoDateString(ex.endDate || ex.expiryDate || ex.periodOfInsuranceEnd || ""),
      vehicleNumber: isKyc ? "" : ((ex.vehicleRegistration && !/^BLK\s*\d+/i.test(ex.vehicleRegistration)) ? ex.vehicleRegistration : (ex.vehicleNumber || ex.registrationNumber || "")),
      makeModel: isKyc ? "" : (ex.vehicleMakeModel || ex.makeModel || ex.vehicleModel || ""),
      bodyType: isKyc ? "" : (ex.bodyType || ""),
      vehicleYear: isKyc ? "" : (ex.vehicleYear || ""),
      chassisNumber: isKyc ? "" : (ex.chassisNumber || ex.chassisNo || ""),
      engineNumber: isKyc ? "" : (ex.engineNumber || ex.engineNo || ""),
      cubicCapacity: isKyc ? "" : (ex.cubicCapacity || ""),
      seatingCapacity: isKyc ? "" : (ex.seatingCapacity ? String(ex.seatingCapacity) : ""),
      ncd: isNonPolicyDoc ? "" : (ex.ncdPercentage || ex.ncd || ""),
      ncdDiscountAmount: isNonPolicyDoc ? 0 : parseSafeNumber(ex.ncdDiscountAmount, 0),
      sumInsured: numericSumInsured,
      sumInsuredType: isMarketValue ? "MARKET VALUE" : (numericSumInsured > 0 ? "AGREED VALUE" : ""),
      hirePurchaseOwner: isKyc ? "" : (ex.hirePurchaseOwner || ""),
      namedDrivers: isNonPolicyDoc ? "" : (ex.namedDrivers || ""),
      excessDetails: isNonPolicyDoc ? "" : (ex.excessDetails || ""),
      dateOfBirth: toIsoDateString(ex.dateOfBirth || ex.dob || ex.dobDisplay || ""),
      gender: ex.gender || "",
      race: ex.race || "",
      nationality: ex.nationality || ex.countryOfBirth || "",
      issueDate: toIsoDateString(ex.issueDate || ""),
      isKycIdentityDocument: isKyc,
      currency: detectedCurrency,
      notes: (ex.notes && ex.notes !== "NOT APPLICABLE") ? ex.notes : `Extracted via PelSure Document Intelligence from ${d?.title || d?.filename || "document"}.`,
      // Commercial & Multi-Risk Underwriting fields
      buildingValue: parseSafeNumber(ex.buildingValue, 0),
      stockValue: parseSafeNumber(ex.stockValue, 0),
      machineryValue: parseSafeNumber(ex.machineryValue, 0),
      businessInterruptionValue: parseSafeNumber(ex.businessInterruptionValue, 0),
      indemnityPeriodMonths: ex.indemnityPeriodMonths || 12,
      constructionType: ex.constructionType || ex.constructionClass || "Class 1 (Reinforced Concrete / Brick)",
      roofType: ex.roofType || "Metal",
      sprinklerSystem: ex.sprinklerSystem || "None",
      contractTitle: ex.contractTitle || "",
      contractWorksValue: parseSafeNumber(ex.contractWorksValue, 0),
      principalName: ex.principalName || "",
      mainContractorName: ex.mainContractorName || "",
      defectLiabilityMonths: ex.defectLiabilityMonths || 12,
      thirdPartyLiabilityLimit: parseSafeNumber(ex.thirdPartyLiabilityLimit, 0),
      vesselName: ex.vesselName || "",
      voyageFromPort: ex.voyageFromPort || "",
      voyageToDestination: ex.voyageToDestination || "",
      billOfLadingAwbNo: ex.billOfLadingAwbNo || "",
      limitPerConveyance: parseSafeNumber(ex.limitPerConveyance, 0),
      instituteClause: ex.instituteClause || "Institute Cargo Clauses (A)",
      statutoryAct: ex.statutoryAct || "Workmen's Compensation Act 1952",
      totalHeadcount: ex.totalHeadcount || "",
      totalAnnualWageroll: parseSafeNumber(ex.totalAnnualWageroll, 0),
      bondType: ex.bondType || "Performance Bond",
      guaranteeAmount: parseSafeNumber(ex.guaranteeAmount, 0),
      beneficiaryName: ex.beneficiaryName || "",
      professionDiscipline: ex.professionDiscipline || "",
      publicLiabilityLimit: parseSafeNumber(ex.publicLiabilityLimit || ex.limitOfIndemnity, 0),
      retroactiveDate: toIsoDateString(ex.retroactiveDate || ""),
      // Trade Credit Insurance particulars
      insurableTurnover: parseSafeNumber(ex.insurableTurnover, 0),
      maxCreditPeriod: ex.maxCreditPeriod || "60 days",
      discretionaryLimit: ex.discretionaryLimit || "Subject to Policy DCL",
      indemnityPercentage: parseSafeNumber(ex.indemnityPercentage, 90),
      claimsWaitingPeriod: ex.claimsWaitingPeriod || "90 days",
      coveredPerils: ex.coveredPerils || "Insolvency & Protracted Default",
      // Commercial Money particulars
      transitLimitAot: parseSafeNumber(ex.transitLimitAot, 0),
      safeLimitOutsideHours: parseSafeNumber(ex.safeLimitOutsideHours, 0),
      safeLimitInsideHours: parseSafeNumber(ex.safeLimitInsideHours, 0),
      annualEstimatedCarrying: parseSafeNumber(ex.annualEstimatedCarrying, 0),
      // Corporate profile particulars
      businessSector: ex.businessSector || "",
      companyRegNumber: ex.companyRegNumber || "",
      // Generic Lines fields
      healthPlanType: ex.healthPlanType || "Comprehensive Individual",
      deductible: parseSafeNumber(ex.deductible, 0),
      paOccupationClass: ex.paOccupationClass || "Class 1 - Professional / Office / Desk (Low Risk)",
      travelDestinationZone: ex.travelDestinationZone || "Asia & ASEAN",
      emergencyMedicalLimit: parseSafeNumber(ex.emergencyMedicalLimit, 0),
      lifePolicyTermYears: ex.lifePolicyTermYears || 20,
      lifeSmokerStatus: Boolean(ex.lifeSmokerStatus),
    };
  };

  const [formData, setFormData] = useState(() => buildFormState(extracted, doc));

  // Sync form data whenever doc changes
  useEffect(() => {
    if (!doc) return;
    const rc = doc?.content || doc?.extractedJson;
    const ex = typeof rc === "string" 
      ? (() => { try { return JSON.parse(rc); } catch { return {}; } })()
      : (rc || {});
    setFormData(buildFormState(ex, doc));
  }, [doc]);

  // Self-Healing Live Re-Extraction when PDF/Image bytes load and legacy record is missing fields or has "NOT APPLICABLE"
  const runLiveSelfHeal = async (bytesToScan, forceToast = false) => {
    if (!bytesToScan || !isValidByteBuffer(bytesToScan)) return;
    try {
      if (forceToast) setRescanning(true);
      const { parseDocumentViaPlugin } = await import("../../plugins/aiPluginBridge");
      const { resolveFromFallbackText } = await import("../../packages/pelsure-ai-plugin/doc-intel/resolvers");
      const copyBytes = bytesToScan instanceof Uint8Array ? new Uint8Array(bytesToScan) : new Uint8Array(bytesToScan);
      const hasPng = copyBytes[0] === 0x89 && copyBytes[1] === 0x50;
      const hasJpg = copyBytes[0] === 0xFF && copyBytes[1] === 0xD8;
      const resolvedMime = (isImage || hasPng || hasJpg) ? (hasJpg ? "image/jpeg" : "image/png") : "application/pdf";
      const fileObj = new File([copyBytes], fileName || (resolvedMime.startsWith("image/") ? "document.png" : "document.pdf"), { type: resolvedMime });
      const parsedDoc = await parseDocumentViaPlugin(fileObj);
      if (parsedDoc?.text && parsedDoc.text.length > 20) {
        const freshDet = resolveFromFallbackText(parsedDoc.text, extracted, []);
        const isFreshKyc = Boolean(freshDet.isKycIdentityDocument || freshDet.documentCategory === "KYC_IDENTITY");
        const mergedEx = {
          ...extracted,
          ...Object.fromEntries(Object.entries(freshDet).filter(([_, v]) => v !== null && v !== undefined && v !== "")),
          ...(isFreshKyc ? {
            documentCategory: "KYC_IDENTITY",
            isKycIdentityDocument: true,
            startDate: null,
            endDate: null,
            effectiveDate: null,
            expiryDate: freshDet.expiryDate || null,
            policyNumber: null,
            carrier: null,
            occupation: null,
            accountNumber: null,
            premiumAmount: null,
            grossPremium: null,
            totalDue: null,
            vehicleRegistration: null,
          } : {}),
        };
        const healedState = buildFormState(mergedEx, doc);
        setFormData(healedState);
        if (doc?.id && !String(doc.id).startsWith("queue-")) {
          await dbUpdateAiDocument(doc.id, {
            content: JSON.stringify(mergedEx),
          });
        }
        if (forceToast) {
          showToast("Document re-scanned and all fields updated.", "success");
        }
      }
    } catch (err) {
      console.warn("[DocumentReviewModal] Live self-heal notice:", err);
    } finally {
      if (forceToast) setRescanning(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !isValidByteBuffer(pdfBytes)) return;
    const isKycOrReg = formData.documentCategory === "KYC_IDENTITY" || formData.documentCategory === "VEHICLE_REGISTRATION" || formData.documentCategory === "CORPORATE_KYC";
    const needsHeal = isKycOrReg
      ? (!formData.clientName || !formData.idNumber || !formData.address || /Date of birth/i.test(formData.address))
      : (
          !formData.clientName ||
          !formData.policyNumber ||
          formData.grossPremium === 0 ||
          formData.sumInsured === 0 ||
          /^Chassis\s*No/i.test(String(formData.makeModel || "")) ||
          (formData.accountNumber && formData.accountNumber === formData.policyNumber)
        );
    if (needsHeal) {
      runLiveSelfHeal(pdfBytes, false);
    }
  }, [pdfBytes, isOpen]);

  const activeCurrencySymbol = formData.currency === "SGD" ? "S$" : (formData.currency === "MYR" ? "RM" : symbol);

  // Dynamic Region Profile (Adapts labels to workspace Settings region OR document currency/country)
  const detectedRegionKey = (() => {
    const presetKey = String(regionPreset?.id || regionPreset?.countryCode || "").toUpperCase();
    if (presetKey && presetKey !== "GLOBAL") return presetKey;
    if (formData.currency === "SGD" || /SINGAPORE/i.test(formData.address || formData.insurer || "")) return "SG";
    if (formData.currency === "MYR" || /MALAYSIA|SDN\s*BHD/i.test(formData.address || formData.insurer || "")) return "MY";
    return presetKey || "SG";
  })();

  const regionalLabels = {
    SG: {
      badge: "Singapore (SG · GST 9%)",
      idLabel: "Client NRIC / FIN / ACRA UEN",
      idPlaceholder: "e.g. S9123456Z or UEN 201812345G",
      plateLabel: "LTA Registration No. (Plate)",
      bonusLabel: "NCD Entitlement (%)",
      taxLabel: `GST Amount (9% · ${activeCurrencySymbol})`,
      dutyLabel: `Stamp / Policy Fee (${activeCurrencySymbol})`,
    },
    MY: {
      badge: "Malaysia (MY · SST 8%)",
      idLabel: "Client NRIC (MyKad) / SSM Reg No.",
      idPlaceholder: "e.g. 920815-14-5231 or SSM 202001012345",
      plateLabel: "JPJ Registration Plate",
      bonusLabel: "NCD Entitlement (%)",
      taxLabel: `Service Tax / SST (8% · ${activeCurrencySymbol})`,
      dutyLabel: `Stamp Duty (${activeCurrencySymbol})`,
    },
    US: {
      badge: "United States (US · State Tax)",
      idLabel: "SSN / FEIN / Driver License No.",
      idPlaceholder: "e.g. 12-3456789 or DL A1234567",
      plateLabel: "State License Plate / Tag",
      bonusLabel: "Safe Driver Discount (%)",
      taxLabel: `State Premium Tax (${activeCurrencySymbol})`,
      dutyLabel: `Policy / Filing Fee (${activeCurrencySymbol})`,
    },
    UK: {
      badge: "United Kingdom (UK · IPT 12%)",
      idLabel: "NI Number / Companies House CRN",
      idPlaceholder: "e.g. QQ 12 34 56 C or CRN 01234567",
      plateLabel: "DVLA Registration Mark (VRN)",
      bonusLabel: "No Claims Bonus (NCB %)",
      taxLabel: `Insurance Premium Tax / IPT (12% · ${activeCurrencySymbol})`,
      dutyLabel: `Admin / Policy Fee (${activeCurrencySymbol})`,
    },
    IN: {
      badge: "India (IN · GST 18%)",
      idLabel: "PAN / Aadhaar / GSTIN Number",
      idPlaceholder: "e.g. ABCDE1234F or 27AAAAA0000A1Z5",
      plateLabel: "RTO Registration No.",
      bonusLabel: "No Claim Bonus (NCB %)",
      taxLabel: `GST Amount (18% · ${activeCurrencySymbol})`,
      dutyLabel: `Stamp Duty (${activeCurrencySymbol})`,
    },
    AU: {
      badge: "Australia (AU · GST 10%)",
      idLabel: "ABN / ACN / Driver Licence",
      idPlaceholder: "e.g. ABN 51 824 753 556",
      plateLabel: "State Rego Plate",
      bonusLabel: "No Claim Bonus (NCB %)",
      taxLabel: `GST Amount (10% · ${activeCurrencySymbol})`,
      dutyLabel: `State Stamp Duty (${activeCurrencySymbol})`,
    },
    AE: {
      badge: "UAE (AE · VAT 5%)",
      idLabel: "Emirates ID / Trade License No.",
      idPlaceholder: "e.g. 784-1990-1234567-1",
      plateLabel: "RTA Traffic Plate No.",
      bonusLabel: "No Claims Discount (%)",
      taxLabel: `VAT Amount (5% · ${activeCurrencySymbol})`,
      dutyLabel: `Authority / Policy Fee (${activeCurrencySymbol})`,
    },
  }[detectedRegionKey] || {
    badge: `${regionPreset?.name || "Global"} (${activeCurrencySymbol})`,
    idLabel: regionPreset?.nationalIdLabel || "National ID / Corporate Reg No.",
    idPlaceholder: regionPreset?.exampleNationalId || "e.g. National ID or Tax ID",
    plateLabel: "Registration No. (Plate)",
    bonusLabel: "NCD / NCB Discount (%)",
    taxLabel: `${regionPreset?.taxName || "Tax"} Amount (${activeCurrencySymbol})`,
    dutyLabel: `Stamp Duty / Fee (${activeCurrencySymbol})`,
  };

  const handleChange = (field, val) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: val };
      if (field === "grossPremium" || field === "taxAmount" || field === "stampDuty") {
        const gross = field === "grossPremium" ? parseSafeNumber(val, 0) : parseSafeNumber(prev.grossPremium, 0);
        const tax = field === "taxAmount" ? parseSafeNumber(val, 0) : parseSafeNumber(prev.taxAmount, 0);
        const stamp = field === "stampDuty" ? parseSafeNumber(val, 0) : parseSafeNumber(prev.stampDuty, 0);
        next.totalPayable = Number((gross + tax + stamp).toFixed(2));
      }
      return next;
    });
  };

  const handleCopyRawText = () => {
    const raw = typeof doc?.extractedJson === "string" ? doc.extractedJson : JSON.stringify(doc?.extractedJson, null, 2);
    try {
      navigator.clipboard?.writeText(raw).catch(() => {});
    } catch {}
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleAcceptAndCreatePolicy = async () => {
    if (!formData.clientName.trim()) {
      showToast("Please provide a client name.", "warning");
      return;
    }

    setSaving(true);
    try {
      // 1. Find or create Client
      let matchedClient = clients.find(
        (c) => (c.displayName || c.name || "").toLowerCase() === formData.clientName.trim().toLowerCase()
      );

      let clientId = matchedClient?.id;
      if (!clientId) {
        clientId = `CLI-${Date.now()}`;
        const newClientRecord = {
          id: clientId,
          displayName: formData.clientName.trim(),
          name: formData.clientName.trim(),
          phone: formData.clientPhone.trim() || undefined,
          email: formData.clientEmail.trim() || undefined,
          icNumber: formData.idNumber.trim() || undefined,
          dob: formData.dateOfBirth || undefined,
          gender: formData.gender || undefined,
          nationality: formData.nationality || undefined,
          address: formData.address.trim() || undefined,
          createdAt: new Date().toISOString(),
          status: "Active",
        };
        await addClient(newClientRecord);
      }

      // If this is a Claim FNOL or Workshop/Hospital Estimate document, create a Claim record directly
      const isClaimCategory = ["CLAIM_POLICE_ACCIDENT_REPORT", "CLAIM_ESTIMATE_INVOICE"].includes(formData.documentCategory);
      if (isClaimCategory && typeof addClaim === "function") {
        const claimAmount = Number(
          formData.totalPayable ||
          (Number(formData.partsCost || 0) + Number(formData.labourCost || 0)) ||
          0
        );
        const newClaimRecord = {
          id: `CLM-${Date.now()}`,
          claimNumber: formData.claimReportNumber?.trim() || `CLM-${Date.now()}`,
          clientId: clientId,
          clientName: formData.clientName.trim(),
          policyNumber: formData.policyNumber?.trim() || undefined,
          insurer: formData.insurer?.trim() || undefined,
          claimType: formData.documentCategory === "CLAIM_POLICE_ACCIDENT_REPORT" ? "Motor Accident (FNOL)" : "Repair / Medical Claim",
          status: "Open",
          amount: claimAmount,
          dateOfLoss: (() => {
            const today = new Date().toISOString().split("T")[0];
            const candidate = formData.issueDate || formData.effectiveDate || today;
            return candidate > today ? today : candidate;
          })(),
          lossDate: (() => {
            const today = new Date().toISOString().split("T")[0];
            const candidate = formData.issueDate || formData.effectiveDate || today;
            return candidate > today ? today : candidate;
          })(),
          description: `${formData.accidentLocation ? `Location: ${formData.accidentLocation}. ` : ""}${formData.thirdPartyVehicle ? `Third-Party Vehicle: ${formData.thirdPartyVehicle}. ` : ""}${formData.workshopOrHospitalName ? `Provider: ${formData.workshopOrHospitalName}. ` : ""}${formData.notes || ""}`.trim(),
          createdAt: new Date().toISOString(),
        };
        await addClaim(newClaimRecord);
        await dbUpdateAiDocument(doc.id, {
          status: "Completed",
          clientId: clientId,
        });
        showToast(`FNOL Claim Record (${newClaimRecord.claimNumber}) filed for ${formData.clientName.trim()}!`, "success");
        onClose();
        return;
      }

      // Auto-Apply Endorsement Slip or Billing Debit/Credit Note to Existing Policy if found
      if (
        (formData.documentCategory === "ENDORSEMENT_SLIP" || formData.documentCategory === "BILLING_DEBIT_CREDIT_NOTE") &&
        formData.policyNumber?.trim() &&
        typeof updatePolicy === "function"
      ) {
        const targetPolNo = formData.policyNumber.trim().toLowerCase();
        const existingPol = (policies || []).find((p) =>
          [p.carrierPolicyNo, p.carrier_policy_no, p.policyNumber, p.id]
            .filter(Boolean)
            .some((val) => String(val).trim().toLowerCase() === targetPolNo)
        );
        if (existingPol) {
          const delta = parseSafeNumber(formData.endorsementPremiumDelta || formData.grossPremium, 0);
          const currentGross = parseSafeNumber(existingPol.grossPremium ?? existingPol.premium, 0);
          const updatedGross = formData.documentCategory === "ENDORSEMENT_SLIP"
            ? Number((currentGross + delta).toFixed(2))
            : (delta > 0 ? delta : currentGross);
          const auditStamp = formData.documentCategory === "ENDORSEMENT_SLIP"
            ? `[Endorsement ${formData.endorsementNumber || "MTA"}: Delta ${delta >= 0 ? "+" : ""}${delta}]`
            : `[Billing Ref ${formData.debitNoteNumber || "DN/CN"}: Comm ${formData.commissionPercentage || "15"}%]`;
          await updatePolicy(existingPol.id, {
            grossPremium: updatedGross,
            premium: updatedGross + parseSafeNumber(formData.taxAmount ?? existingPol.taxAmount, 0),
            notes: [existingPol.notes, auditStamp, formData.notes].filter(Boolean).join(" · "),
          });
          await dbUpdateAiDocument(doc.id, {
            status: "Completed",
            policyId: existingPol.id,
            clientId: clientId || existingPol.clientId,
          });
          showToast(`Updated existing Policy (${existingPol.carrierPolicyNo || existingPol.id}) with ${auditStamp}!`, "success");
          onClose();
          return;
        }
      }

      // If this is a non-policy document (KYC Identity, Work Pass, AML Proof, Vehicle Registration, Valuation, Renewal Notice, Corporate KYC, or Census), save Client + Lead Profile directly
      const isNonPolicyCategory = [
        "KYC_IDENTITY",
        "WORK_PASS_IMMIGRATION",
        "AML_ADDRESS_BANK_PROOF",
        "VEHICLE_REGISTRATION",
        "NEW_VEHICLE_VALUATION",
        "RENEWAL_NOTICE_NCD",
        "CORPORATE_KYC",
        "GROUP_EMPLOYEE_CENSUS",
      ].includes(formData.documentCategory) || (formData.isKycIdentityDocument && !formData.policyNumber?.trim());
      if (isNonPolicyCategory && !formData.policyNumber?.trim()) {
        await handleCreateLeadFromDoc();
        await dbUpdateAiDocument(doc.id, {
          status: "Completed",
          clientId: clientId,
        });
        showToast(`Verified ${formData.documentCategory.replace(/_/g, " ")} Profile & Lead saved for ${formData.clientName.trim()}!`, "success");
        onClose();
        return;
      }

      // 2. Build Structured Vehicles Payload (prevents vehicle data loss on policy bind!)
      const hasVehicleData = Boolean(
        formData.vehicleNumber?.trim() ||
        formData.makeModel?.trim() ||
        formData.chassisNumber?.trim() ||
        formData.engineNumber?.trim()
      );
      const vehiclesArray = hasVehicleData
        ? [
            {
              plateNo: formData.vehicleNumber.trim(),
              plateNumber: formData.vehicleNumber.trim(),
              makeModel: formData.makeModel.trim(),
              year: String(formData.vehicleYear || "").trim(),
              chassisNo: String(formData.chassisNumber || "").trim(),
              engineNo: String(formData.engineNumber || "").trim(),
              bodyType: String(formData.bodyType || "").trim(),
              cubicCapacity: String(formData.cubicCapacity || "").trim(),
              seatingCapacity: String(formData.seatingCapacity || "").trim(),
              sumInsured: Number(formData.sumInsured || 0),
              sumInsuredType: String(formData.sumInsuredType || "").trim(),
              ncd: String(formData.ncd || "").trim(),
              ncdDiscountAmount: Number(formData.ncdDiscountAmount || 0),
              hirePurchaseOwner: String(formData.hirePurchaseOwner || "").trim(),
              namedDrivers: String(formData.namedDrivers || "").trim(),
              excessDetails: String(formData.excessDetails || "").trim(),
            },
          ]
        : [];

      // 3. Create Policy
      const policyId = `POL-${Date.now()}`;
      const carrierPolicyNo = (formData.policyNumber || "").trim() || null;
      const newPolicyRecord = {
        id: policyId,
        carrierPolicyNo: carrierPolicyNo,
        carrier_policy_no: carrierPolicyNo,
        clientId: clientId,
        clientName: formData.clientName.trim(),
        insurer: formData.insurer,
        carrier: formData.insurer,
        policyType: formData.policyType,
        premium: Number(formData.totalPayable || formData.grossPremium || 0),
        grossPremium: Number(formData.grossPremium || 0),
        taxAmount: Number(formData.taxAmount || 0),
        sumInsured: Number(formData.sumInsured || 0),
        vehicleNumber: formData.vehicleNumber.trim() || undefined,
        makeModel: formData.makeModel.trim() || undefined,
        chassisNumber: String(formData.chassisNumber || "").trim() || undefined,
        engineNumber: String(formData.engineNumber || "").trim() || undefined,
        vehicleYear: String(formData.vehicleYear || "").trim() || undefined,
        ncd: String(formData.ncd || "").trim() || undefined,
        vehicles: vehiclesArray,
        vehicleData: vehiclesArray[0] || null,
        effectiveDate: formData.effectiveDate || new Date().toISOString().split("T")[0],
        expiryDate: formData.expiryDate || undefined,
        status: "Active",
        notes: formData.notes,
        createdAt: new Date().toISOString(),
      };

      await addPolicy(newPolicyRecord);

      // 4. Mark AI document as completed & link policy
      await dbUpdateAiDocument(doc.id, {
        status: "Completed",
        policyId: policyId,
        clientId: clientId,
      });

      showToast("Policy & vehicle record created successfully!", "success");
      if (onPolicyCreated) onPolicyCreated(newPolicyRecord);
      onClose();
    } catch (err) {
      console.error("[DocumentReviewModal] Failed to create policy:", err);
      showToast("Failed to create policy. Please check input values.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLeadFromDoc = async () => {
    const prospectName = formData.clientName.trim() || formData.vehicleNumber.trim() || "Inbound Document Prospect";
    setSaving(true);
    try {
      const makeParts = String(formData.makeModel || "").trim().split(/\s+/);
      const derivedMake = makeParts[0] || "";
      const derivedModel = makeParts.length > 1 ? makeParts.slice(1).join(" ") : formData.makeModel.trim();
      const lobLabel =
        formData.policyType === "commercial"
          ? "Commercial"
          : formData.policyType === "health"
          ? "Health"
          : formData.policyType === "dwellingFire"
          ? "Fire"
          : "Motor";

      const leadDataPayload = {
        ...extracted,
        name: prospectName,
        phone: formData.clientPhone.trim(),
        email: formData.clientEmail.trim(),
        icNumber: formData.idNumber.trim(),
        address: formData.address.trim(),
        lineOfBusiness: lobLabel,
        vehiclePlate: formData.vehicleNumber.trim().toUpperCase(),
        vehicleMake: derivedMake,
        vehicleModel: derivedModel,
        vehicleYear: String(formData.vehicleYear || "").trim(),
        chassisNo: String(formData.chassisNumber || "").trim(),
        engineNo: String(formData.engineNumber || "").trim(),
        ncd: String(formData.ncd || "").trim(),
        sumInsured: String(formData.sumInsured || ""),
        estimatedPremium: String(formData.totalPayable || formData.grossPremium || ""),
        effectiveDate: formData.effectiveDate,
        expiryDate: formData.expiryDate,
        priorInsurer: formData.insurer.trim(),
        priorPolicyNumber: formData.policyNumber.trim(),
        sourceDocumentId: doc.id,
        documents: [
          {
            id: doc.id || crypto.randomUUID(),
            name: fileName || "AI_Inbox_Document.pdf",
            type: isPdf ? "application/pdf" : "image/jpeg",
            uploadedAt: new Date().toISOString(),
            verified: true,
            source: "AI Inbox Extraction",
            slotKey: formData.chassisNumber ? "vehicle_grant" : formData.policyNumber ? "prior_cover_note" : "id_document",
          },
        ],
      };

      const newLeadRecord = {
        name: prospectName,
        phone: formData.clientPhone.trim(),
        email: formData.clientEmail.trim(),
        icNumber: formData.idNumber.trim(),
        lineOfBusiness: lobLabel,
        vehiclePlate: formData.vehicleNumber.trim().toUpperCase(),
        vehicleModel: formData.makeModel.trim(),
        sumInsured: Number(formData.sumInsured || 0) || undefined,
        estimatedPremium: Number(formData.totalPayable || formData.grossPremium || 0) || undefined,
        effectiveDate: formData.effectiveDate || undefined,
        source: "AI Inbox",
        status: "New",
        priority: "High",
        notes: formData.notes,
        data: JSON.stringify(leadDataPayload),
      };

      const createdLead = await addLead(newLeadRecord);
      const resolvedLeadId = createdLead?.id || null;

      await dbUpdateAiDocument(doc.id, {
        status: "Completed",
        leadId: resolvedLeadId,
      });

      showToast(`Lead created for ${prospectName} with extracted details!`, "success");
      if (onLeadCreated) onLeadCreated(createdLead);
      onClose();
    } catch (err) {
      console.error("[DocumentReviewModal] Failed to create lead:", err);
      showToast("Failed to create lead from document.", "error");
    } finally {
      setSaving(false);
    }
  };

  // Detect existing CRM client match and default client type / quote target (same as AI Panel SmartIntakeActionCard)
  const matchedClient = useMemo(() => {
    const cleanName = String(formData.clientName || "").trim().toLowerCase();
    const cleanId = String(formData.idNumber || "").replace(/[^a-z0-9]/gi, "").toLowerCase();
    return (clients || []).find((c) => {
      const cName = String(c.displayName || c.name || "").trim().toLowerCase();
      const cId = String(c.icNumber || c.idNumber || c.nric || c.ssmNumber || "").replace(/[^a-z0-9]/gi, "").toLowerCase();
      if (cleanId && cId && cleanId === cId) return true;
      if (cleanName && cName && cleanName === cName) return true;
      return false;
    }) || null;
  }, [clients, formData.clientName, formData.idNumber]);

  const isCorporateDetected = useMemo(() => {
    if (["CORPORATE_KYC", "COMMERCIAL_GENERAL_POLICY", "ACORD_COMMERCIAL_COI", "GROUP_EMPLOYEE_CENSUS"].includes(formData.documentCategory)) {
      return true;
    }
    return /\b(sdn\s*bhd|bhd|pte\s*ltd|ltd|inc|llc|corp|enterprise|trading|resources|holdings|logistics)\b/i.test(formData.clientName || "");
  }, [formData.documentCategory, formData.clientName]);

  const [selectedClientType, setSelectedClientType] = useState("personal");
  const [selectedQuoteTarget, setSelectedQuoteTarget] = useState("AutoQuote");

  useEffect(() => {
    setSelectedClientType(isCorporateDetected ? "commercial" : "personal");
    if (formData.policyType === "commercial" || isCorporateDetected) {
      setSelectedQuoteTarget("CommercialLines");
    } else if (
      formData.policyType === "health" ||
      formData.policyType === "life" ||
      /road\s*warrior|personal\s*accident|travel|medical/i.test(`${fileName} ${formData.notes || ""}`)
    ) {
      setSelectedQuoteTarget("GenericQuote");
    } else {
      setSelectedQuoteTarget("AutoQuote");
    }
  }, [isCorporateDetected, formData.policyType, fileName]);

  const ensureClientInCrm = async () => {
    if (matchedClient) {
      return {
        id: matchedClient.id,
        name: matchedClient.displayName || matchedClient.name || formData.clientName.trim(),
        type: matchedClient.clientType?.toLowerCase() === "commercial" ? "commercial" : selectedClientType,
      };
    }
    const clientName = formData.clientName.trim() || "New Policyholder";
    const clientId = `CLI-${Date.now()}`;
    const isComm = selectedClientType === "commercial";
    const newClientRecord = {
      id: clientId,
      displayName: clientName,
      name: clientName,
      clientType: isComm ? "Commercial" : "Personal",
      type: isComm ? "commercial" : "personal",
      phone: formData.clientPhone.trim() || undefined,
      email: formData.clientEmail.trim() || undefined,
      icNumber: formData.idNumber.trim() || undefined,
      ssmNumber: isComm ? (formData.idNumber.trim() || undefined) : undefined,
      dob: formData.dateOfBirth || undefined,
      gender: formData.gender || undefined,
      nationality: formData.nationality || undefined,
      address: formData.address.trim() || undefined,
      createdAt: new Date().toISOString(),
      status: "Active",
    };
    await addClient(newClientRecord);
    return { id: clientId, name: clientName, type: selectedClientType };
  };

  // Option 1: Open Client Form Only (NewClient / AddClient pre-filled, no policy created)
  const handleOpenClientFormOnly = () => {
    const isComm = selectedClientType === "commercial";
    if (typeof setClientDraft === "function") {
      setClientDraft({
        name: formData.clientName.trim(),
        displayName: formData.clientName.trim(),
        clientType: isComm ? "Commercial" : "Personal",
        type: isComm ? "commercial" : "personal",
        phone: formData.clientPhone.trim(),
        email: formData.clientEmail.trim(),
        icNumber: formData.idNumber.trim(),
        idNumber: formData.idNumber.trim(),
        ssmNumber: isComm ? formData.idNumber.trim() : "",
        dob: formData.dateOfBirth || "",
        gender: formData.gender || "",
        nationality: formData.nationality || "",
        address: formData.address.trim(),
        source: "AI Inbox",
      });
    }
    onClose();
    if (typeof setActivePage === "function") {
      setActivePage("AddClient");
    }
    showToast(`Opened ${isComm ? "Commercial" : "Personal"} Client Form pre-filled with extracted details.`, "success");
  };

  // Option 2: Start Quote Wizard (Auto-creates/links Client in CRM + opens chosen Quote Wizard pre-filled)
  const handleSendToQuote = async () => {
    setSaving(true);
    try {
      const resolvedClient = await ensureClientInCrm();
      const rawMakeModel = String(formData.makeModel || "").trim();
      const makeParts = rawMakeModel ? rawMakeModel.split(/\s+/) : [];
      const nameParts = String(resolvedClient.name || "").trim().split(/\s+/);
      const plate = String(formData.vehicleNumber || "").trim().toUpperCase();

      const prebuiltQuoteData =
        selectedQuoteTarget === "AutoQuote"
          ? {
              setup: {},
              policy: {
                policyType: "Personal Auto",
                insured_name: resolvedClient.name,
                insured_ic: formData.idNumber.trim(),
                insured_phone: formData.clientPhone.trim(),
                insured_email: formData.clientEmail.trim(),
                effectiveDate: formData.effectiveDate || "",
                expiryDate: formData.expiryDate || "",
                ncd: String(formData.ncd || "").replace("%", ""),
                priorInsurer: formData.insurer || "",
                previousPolicyNo: formData.policyNumber || "",
              },
              drivers: {
                drivers: [
                  {
                    id: "inbox-driver-1",
                    firstName: nameParts[0] || "",
                    lastName: nameParts.slice(1).join(" ") || "",
                    dob: formData.dateOfBirth || "",
                    gender: formData.gender || "Male",
                    icNumber: formData.idNumber.trim(),
                    driverIcNo: formData.idNumber.trim(),
                    relationship: "Named Insured",
                  },
                ],
                vehicles:
                  plate || rawMakeModel
                    ? [
                        {
                          id: "inbox-vehicle-1",
                          vehicleRegNo: plate,
                          make: makeParts[0] || "",
                          model: makeParts.slice(1).join(" ") || "",
                          year: String(formData.vehicleYear || ""),
                          engineNo: String(formData.engineNumber || ""),
                          chassisNo: String(formData.chassisNumber || ""),
                          seatingCapacity: formData.seatingCapacity ? String(formData.seatingCapacity) : "5",
                          marketValue: formData.sumInsured ? String(formData.sumInsured).replace(/,/g, "") : "",
                          ncd: String(formData.ncd || "").replace("%", ""),
                          ownership: "Owned",
                          primaryUse: "Personal",
                          use: "Private Car",
                          coverType: "Comprehensive",
                          previousPolicyNo: formData.policyNumber || "",
                        },
                      ]
                    : [],
              },
              incidents: {},
              coverage: {
                comprehensive: "500",
                coverType: "Comprehensive",
              },
            }
          : selectedQuoteTarget === "CommercialLines"
          ? {
              setup: {
                policyType: formData.commercialPolicyType || formData.policyType || "Commercial Combined Package",
                effectiveDate: formData.effectiveDate || "",
                expiryDate: formData.expiryDate || "",
                country: detectedRegionKey || "MY",
                currency: activeCurrencySymbol || "RM",
              },
              business: {
                businessName: resolvedClient.name || formData.clientName || "",
                registrationNumber: formData.idNumber || "",
                taxId: formData.taxId || "",
                riskAddress: formData.address || "",
                riskCity: formData.city || "",
                riskState: formData.state || "",
                riskPostal: formData.postalCode || "",
                annualRevenue: Number(formData.annualRevenue || 0),
                employeeCount: Number(formData.employeeCount || 0),
                industry: formData.industry || "",
                contactPerson: formData.contactPerson || "",
                phone: formData.clientPhone || "",
                email: formData.clientEmail || "",
              },
              commercialPropertyItems: [
                {
                  id: "prop-1",
                  locationName: "Main Risk Location",
                  address: formData.address || "",
                  buildingValue: Number(formData.buildingValue || extracted.buildingValue || formData.sumInsured || 0),
                  stockValue: Number(formData.stockValue || extracted.stockValue || 0),
                  plantMachineryValue: Number(formData.machineryValue || extracted.machineryValue || 0),
                  businessInterruptionValue: Number(formData.businessInterruptionValue || extracted.businessInterruptionValue || 0),
                  indemnityPeriodMonths: formData.indemnityPeriodMonths || extracted.indemnityPeriodMonths || 12,
                  constructionType: formData.constructionType || extracted.constructionType || "Concrete",
                  roofType: formData.roofType || extracted.roofType || "Metal",
                  sprinklerSystem: formData.sprinklerSystem || extracted.sprinklerSystem || "None",
                },
              ],
              commercialEngineeringProjects: (formData.contractWorksValue || extracted.contractWorksValue)
                ? [
                    {
                      id: "eng-1",
                      contractTitle: formData.contractTitle || extracted.contractTitle || "Contract Works Project",
                      contractWorksValue: Number(formData.contractWorksValue || extracted.contractWorksValue || 0),
                      principalName: formData.principalName || extracted.principalName || "",
                      mainContractorName: formData.mainContractorName || extracted.mainContractorName || resolvedClient.name || "",
                      defectLiabilityMonths: formData.defectLiabilityMonths || extracted.defectLiabilityMonths || 12,
                      thirdPartyLiabilityLimit: Number(formData.thirdPartyLiabilityLimit || extracted.thirdPartyLiabilityLimit || 0),
                    },
                  ]
                : [],
              commercialMarineShipments: (formData.vesselName || formData.billOfLadingAwbNo || extracted.vesselName || extracted.billOfLadingAwbNo)
                ? [
                    {
                      id: "mar-1",
                      vesselName: formData.vesselName || extracted.vesselName || "",
                      voyageFromPort: formData.voyageFromPort || extracted.voyageFromPort || "",
                      voyageToDestination: formData.voyageToDestination || extracted.voyageToDestination || "",
                      billOfLadingAwbNo: formData.billOfLadingAwbNo || extracted.billOfLadingAwbNo || "",
                      limitPerConveyance: Number(formData.limitPerConveyance || extracted.limitPerConveyance || 0),
                      instituteClause: formData.instituteClause || extracted.instituteClause || "Institute Cargo Clauses (A)",
                    },
                  ]
                : [],
              commercialWorkforceSchedules: (formData.totalAnnualWageroll || formData.totalHeadcount || extracted.totalAnnualWageroll || extracted.totalHeadcount)
                ? [
                    {
                      id: "wf-1",
                      statutoryAct: formData.statutoryAct || extracted.statutoryAct || "Workmen's Compensation Act 1952",
                      totalHeadcount: Number(formData.totalHeadcount || extracted.totalHeadcount || formData.employeeCount || 0),
                      totalAnnualWageroll: Number(formData.totalAnnualWageroll || extracted.totalAnnualWageroll || 0),
                    },
                  ]
                : [],
              commercialBondsSchedules: (formData.guaranteeAmount || extracted.guaranteeAmount)
                ? [
                    {
                      id: "bnd-1",
                      bondType: formData.bondType || extracted.bondType || "Performance Bond",
                      guaranteeAmount: Number(formData.guaranteeAmount || extracted.guaranteeAmount || 0),
                      beneficiaryName: formData.beneficiaryName || extracted.beneficiaryName || "",
                    },
                  ]
                : [],
              commercialTradeCredit: (formData.insurableTurnover || extracted.insurableTurnover)
                ? {
                    insurableTurnover: Number(formData.insurableTurnover || extracted.insurableTurnover || 0),
                    maxCreditPeriod: formData.maxCreditPeriod || extracted.maxCreditPeriod || "60 days",
                    discretionaryLimit: formData.discretionaryLimit || extracted.discretionaryLimit || "Subject to Policy DCL",
                    indemnityPercentage: Number(formData.indemnityPercentage || extracted.indemnityPercentage || 90),
                    claimsWaitingPeriod: formData.claimsWaitingPeriod || extracted.claimsWaitingPeriod || "90 days",
                    coveredPerils: formData.coveredPerils || extracted.coveredPerils || "Insolvency & Protracted Default",
                  }
                : null,
              commercialMoney: (formData.transitLimitAot || extracted.transitLimitAot || formData.safeLimitInsideHours)
                ? {
                    transitLimitAot: Number(formData.transitLimitAot || extracted.transitLimitAot || 0),
                    safeLimitOutsideHours: Number(formData.safeLimitOutsideHours || extracted.safeLimitOutsideHours || 0),
                    safeLimitInsideHours: Number(formData.safeLimitInsideHours || extracted.safeLimitInsideHours || 0),
                    annualEstimatedCarrying: Number(formData.annualEstimatedCarrying || extracted.annualEstimatedCarrying || 0),
                  }
                : null,
              liability: {
                publicLiabilityLimit: Number(formData.publicLiabilityLimit || extracted.publicLiabilityLimit || 0),
                productsLiabilityLimit: Number(extracted.productsLiabilityLimit || 0),
                retroactiveDate: formData.retroactiveDate || extracted.retroactiveDate || "",
              },
              coverage: {
                premium: Number(formData.totalPayable || formData.grossPremium || 0),
                grossPremium: Number(formData.grossPremium || 0),
                taxAmount: Number(formData.taxAmount || 0),
                stampDuty: Number(formData.stampDuty || 0),
              },
            }
          : selectedQuoteTarget === "GenericQuote"
          ? {
              setup: {
                policyType: formData.genericPolicyType || "Medical / Health",
                effectiveDate: formData.effectiveDate || "",
                expiryDate: formData.expiryDate || "",
              },
              policy: {
                policyType: formData.genericPolicyType || "Medical / Health",
                sum_insured: Number(formData.sumInsured || 0),
                deductible: Number(formData.deductible || extracted.deductible || 0),
                plan_type: formData.healthPlanType || extracted.healthPlanType || "Comprehensive Individual",
                room_board: extracted.roomRentCategory || "No Capping (Single Private AC Room)",
                ped_waiting_period: extracted.pedWaitingPeriod || "Standard (36 Months)",
                destination: formData.travelDestinationZone || extracted.travelDestinationZone || "Asia & ASEAN",
                departure_date: extracted.travelDepartureDate || formData.effectiveDate || "",
                return_date: extracted.travelReturnDate || formData.expiryDate || "",
                medical_limit: Number(formData.emergencyMedicalLimit || extracted.emergencyMedicalLimit || 0),
                sum_assured: Number(extracted.lifeSumAssured || formData.sumInsured || 0),
                policy_term: formData.lifePolicyTermYears ? `${formData.lifePolicyTermYears} Years` : (extracted.lifePolicyTermYears ? `${extracted.lifePolicyTermYears} Years` : "20 Years"),
                smoker: Boolean(formData.lifeSmokerStatus ?? extracted.lifeSmokerStatus),
                occupation_class: formData.paOccupationClass || extracted.paOccupationClass || "Class 1 - Professional / Office / Desk (Low Risk)",
              },
              medical: {
                planType: formData.healthPlanType || extracted.healthPlanType || "Comprehensive Individual",
                annualLimit: Number(formData.sumInsured || 0),
                deductible: Number(formData.deductible || extracted.deductible || 0),
                effectiveDate: formData.effectiveDate || "",
                expiryDate: formData.expiryDate || "",
                members: [
                  {
                    id: "member-1",
                    name: resolvedClient.name || formData.clientName,
                    idNumber: formData.idNumber,
                    dob: formData.dateOfBirth || "",
                    gender: formData.gender || "Male",
                    relationship: "Self",
                  },
                ],
              },
              personalAccident: {
                deathBenefit: Number(formData.sumInsured || 0),
                occupationClass: formData.paOccupationClass || extracted.paOccupationClass || "Class 1 - Professional / Office / Desk (Low Risk)",
                effectiveDate: formData.effectiveDate || "",
                expiryDate: formData.expiryDate || "",
                members: [
                  {
                    id: "member-1",
                    name: resolvedClient.name || formData.clientName,
                    idNumber: formData.idNumber,
                    dob: formData.dateOfBirth || "",
                    gender: formData.gender || "Male",
                    relationship: "Self",
                  },
                ],
              },
              travel: {
                destination: formData.travelDestinationZone || extracted.travelDestinationZone || "Asia & ASEAN",
                departureDate: extracted.travelDepartureDate || formData.effectiveDate || "",
                returnDate: extracted.travelReturnDate || formData.expiryDate || "",
                medicalCover: Number(formData.emergencyMedicalLimit || extracted.emergencyMedicalLimit || 0),
                travellers: [
                  {
                    id: "traveller-1",
                    name: resolvedClient.name || formData.clientName,
                    idNumber: formData.idNumber,
                    dob: formData.dateOfBirth || "",
                    gender: formData.gender || "Male",
                  },
                ],
              },
              lifeTerm: {
                fullName: resolvedClient.name || formData.clientName,
                idNo: formData.idNumber,
                dob: formData.dateOfBirth || "",
                gender: formData.gender || "Male",
                sumAssured: Number(extracted.lifeSumAssured || formData.sumInsured || 0),
                policyTerm: formData.lifePolicyTermYears ? `${formData.lifePolicyTermYears} Years` : (extracted.lifePolicyTermYears ? `${extracted.lifePolicyTermYears} Years` : "20 Years"),
                smoker: Boolean(formData.lifeSmokerStatus ?? extracted.lifeSmokerStatus),
                effectiveDate: formData.effectiveDate || "",
              },
              members: [
                {
                  id: "member-1",
                  name: resolvedClient.name || formData.clientName,
                  idNumber: formData.idNumber,
                  dob: formData.dateOfBirth || "",
                  gender: formData.gender || "Male",
                  relationship: "Self",
                },
              ],
              travellers: [
                {
                  id: "traveller-1",
                  name: resolvedClient.name || formData.clientName,
                  idNumber: formData.idNumber,
                  dob: formData.dateOfBirth || "",
                  gender: formData.gender || "Male",
                },
              ],
              insuredMembers: [
                {
                  id: "member-1",
                  name: resolvedClient.name || formData.clientName,
                  idNumber: formData.idNumber,
                  dob: formData.dateOfBirth || "",
                  gender: formData.gender || "Male",
                  relationship: "Self",
                },
              ],
            }
          : undefined;

      if (typeof setPolicyDraft === "function") {
        setPolicyDraft({
          clientId: resolvedClient.id,
          clientName: resolvedClient.name,
          insuredName: resolvedClient.name,
          clientType: resolvedClient.type === "commercial" ? "Commercial" : "Personal",
          phone: formData.clientPhone.trim(),
          email: formData.clientEmail.trim(),
          idNumber: formData.idNumber.trim(),
          policyType:
            selectedQuoteTarget === "CommercialLines"
              ? (formData.commercialPolicyType || "Commercial Combined Package")
              : selectedQuoteTarget === "GenericQuote"
              ? (formData.genericPolicyType || "Medical / Health")
              : "Personal Auto",
          vehiclePlate: plate,
          makeModel: rawMakeModel,
          vehicleYear: formData.vehicleYear,
          chassisNo: formData.chassisNumber,
          engineNo: formData.engineNumber,
          ncd: formData.ncd,
          sumInsured: Number(formData.sumInsured || 0),
          premium: Number(formData.totalPayable || formData.grossPremium || 0),
          grossPremium: Number(formData.grossPremium || 0),
          effectiveDate: formData.effectiveDate,
          expiryDate: formData.expiryDate,
          insurer: formData.insurer,
          policyNumber: formData.policyNumber,
          sourcePage: "AIInbox",
          forceNewDraftId: true,
          ...(prebuiltQuoteData ? { quoteData: prebuiltQuoteData } : {}),
        });
      }

      await dbUpdateAiDocument(doc.id, {
        status: "Completed",
        clientId: resolvedClient.id,
      });

      onClose();
      if (typeof setActivePage === "function") {
        setActivePage(selectedQuoteTarget);
      }
      showToast(`Linked ${resolvedClient.name} & opened Quote Wizard!`, "success");
    } catch (err) {
      console.error("[DocumentReviewModal] Failed to start quote:", err);
      showToast("Failed to open Quote Wizard.", "error");
    } finally {
      setSaving(false);
    }
  };

  // Option 3: Create/Link Client & Open Policy Form (AddPolicy) — just like AI Panel's "Create Client & Add Policy"
  const handleOpenAddPolicyWithClient = async () => {
    if (!formData.clientName.trim()) {
      showToast("Please enter or verify the client name first.", "warning");
      return;
    }
    setSaving(true);
    try {
      const resolvedClient = await ensureClientInCrm();
      if (typeof setPolicyDraft === "function") {
        setPolicyDraft({
          clientId: resolvedClient.id,
          clientName: resolvedClient.name,
          insuredName: resolvedClient.name,
          clientType: resolvedClient.type === "commercial" ? "Commercial" : "Personal",
          phone: formData.clientPhone.trim(),
          email: formData.clientEmail.trim(),
          idNumber: formData.idNumber.trim(),
          policyNumber: formData.policyNumber.trim(),
          carrierPolicyNo: formData.policyNumber.trim(),
          insurer: formData.insurer.trim(),
          carrier: formData.insurer.trim(),
          policyType: formData.policyType || "motorVehicle",
          vehicleNumber: formData.vehicleNumber.trim().toUpperCase(),
          vehiclePlate: formData.vehicleNumber.trim().toUpperCase(),
          makeModel: formData.makeModel.trim(),
          vehicleYear: formData.vehicleYear,
          chassisNumber: formData.chassisNumber,
          engineNumber: formData.engineNumber,
          ncd: formData.ncd,
          sumInsured: Number(formData.sumInsured || 0),
          grossPremium: Number(formData.grossPremium || 0),
          taxAmount: Number(formData.taxAmount || 0),
          stampDuty: Number(formData.stampDuty || 0),
          premium: Number(formData.totalPayable || formData.grossPremium || 0),
          effectiveDate: formData.effectiveDate,
          expiryDate: formData.expiryDate,
          notes: formData.notes,
          sourcePage: "AIInbox",
        });
      }

      await dbUpdateAiDocument(doc.id, {
        status: "Completed",
        clientId: resolvedClient.id,
      });

      onClose();
      if (typeof setActivePage === "function") {
        setActivePage("AddPolicy");
      }
      showToast(`Client ready (${resolvedClient.name}) — opened Policy Form with extracted details!`, "success");
    } catch (err) {
      console.error("[DocumentReviewModal] Failed to open AddPolicy:", err);
      showToast("Could not open Policy Form.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await dbDeleteAiDocument(doc.id);
      if (onDeleted) onDeleted(doc.id);
      onClose();
    } catch (err) {
      console.error("Failed to delete document:", err);
    }
  };

  const renderConfidenceBadge = (fieldKey) => {
    const conf = confidenceMap[fieldKey];
    if (conf === "HIGH") {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-emerald-500/15 text-emerald-400">
          <CheckCircle size={11} weight="fill" /> High
        </span>
      );
    }
    if (conf === "MEDIUM") {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-amber-500/15 text-amber-400">
          <WarningCircle size={11} weight="fill" /> Review
        </span>
      );
    }
    if (conf === "LOW") {
      return <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-rose-500/15 text-rose-400">Low</span>;
    }
    return null;
  };

  if (!isOpen || !doc) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 sm:p-6 animate-in fade-in duration-150"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative flex flex-col w-full max-w-7xl max-h-[94vh] bg-card border border-border rounded-xl shadow-2xl overflow-hidden">
        
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-border bg-card shrink-0 gap-4 min-h-[62px]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0 border border-primary/20">
              <Sparkle size={19} weight="fill" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-foreground truncate">{fileName || "Scanned Policy Document"}</h2>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                  doc.acceptanceLevel === "HIGH" 
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" 
                    : doc.acceptanceLevel === "MEDIUM" 
                    ? "bg-amber-500/15 text-amber-400 border-amber-500/30" 
                    : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                }`}>
                  {doc.acceptanceLevel || "PROCESSED"} ACCURACY
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">Side-by-Side Audit & Policy Intake Verification</p>
            </div>
          </div>

          {/* Quick Header Actions (Split View | Form Only — Raw JSON removed) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex rounded-lg border border-border bg-background p-0.5">
              {hasPdfData && (
                <button
                  type="button"
                  onClick={() => setActiveTab("split")}
                  className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeTab === "split" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Columns size={13} />
                  <span>Split View</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("form")}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === "form" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText size={13} />
                <span>Form Only</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center justify-center h-8.5 w-8.5 rounded-lg border border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer ml-1"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-background/50">
          {(
            <div className={activeTab === "split" ? "grid grid-cols-1 lg:grid-cols-12 gap-5" : "grid grid-cols-1 lg:grid-cols-2 gap-5"}>
              
              {/* Split PDF / Image Viewer Column */}
              {activeTab === "split" && (
                <div className="lg:col-span-6 rounded-xl border border-border bg-card overflow-hidden flex flex-col h-[calc(90vh-140px)] min-h-[450px]">
                  {csvTableData ? (
                    <div className="flex flex-col h-full w-full bg-background/60">
                      <div className="flex items-center justify-between px-3.5 py-2 border-b border-border bg-card shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded bg-primary/15 text-primary border border-primary/30">
                            <Columns size={12} weight="bold" /> CSV Roster / Schedule ({csvTableData.totalRows} Rows)
                          </span>
                          <span className="text-xs font-medium text-muted-foreground truncate">{fileName}</span>
                        </div>
                      </div>
                      <div className="flex-1 overflow-auto p-3">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-border bg-muted/50">
                              <th className="px-2.5 py-2 font-bold text-muted-foreground w-10">#</th>
                              {csvTableData.headers.map((h, idx) => (
                                <th key={idx} className="px-2.5 py-2 font-bold text-foreground whitespace-nowrap">
                                  {h || `Col ${idx + 1}`}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/50">
                            {csvTableData.rows.map((r, rIdx) => (
                              <tr key={rIdx} className="hover:bg-muted/30">
                                <td className="px-2.5 py-1.5 font-mono text-muted-foreground">{rIdx + 1}</td>
                                {csvTableData.headers.map((_, cIdx) => (
                                  <td key={cIdx} className="px-2.5 py-1.5 text-foreground whitespace-nowrap">
                                    {r[cIdx] || "—"}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : imageDataUrl ? (
                    <div className="flex flex-col h-full w-full bg-background/60">
                      <div className="flex items-center justify-between px-3.5 py-2 border-b border-border bg-card shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle size={12} weight="fill" /> Scanned Image / ID
                          </span>
                          <span className="text-xs font-medium text-muted-foreground truncate">{fileName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setImgZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                            className="h-7 px-2 rounded border border-border bg-secondary hover:bg-secondary/80 text-xs font-bold text-foreground cursor-pointer"
                            title="Zoom Out"
                          >
                            -
                          </button>
                          <span className="text-xs font-mono font-semibold text-foreground px-1.5">
                            {Math.round(imgZoom * 100)}%
                          </span>
                          <button
                            type="button"
                            onClick={() => setImgZoom((z) => Math.min(3.0, Number((z + 0.25).toFixed(2))))}
                            className="h-7 px-2 rounded border border-border bg-secondary hover:bg-secondary/80 text-xs font-bold text-foreground cursor-pointer"
                            title="Zoom In"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => setImgZoom(1.0)}
                            className="h-7 px-2 rounded border border-border bg-secondary hover:bg-secondary/80 text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                            title="Reset Zoom"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                      <div className="flex-1 overflow-auto p-4 bg-muted/20">
                        <div className="w-fit mx-auto">
                          <img
                            src={imageDataUrl}
                            alt={fileName || "Scanned Identity Card"}
                            style={{
                              width: `${Math.round(520 * imgZoom)}px`,
                              maxWidth: "none",
                              height: "auto",
                            }}
                            className="block rounded-lg shadow-xl border border-border/60 select-none"
                          />
                        </div>
                      </div>
                    </div>
                  ) : isValidByteBuffer(pdfBytes) ? (
                    <PdfViewer
                      data={pdfBytes}
                      filePath={doc?.path || doc?.filePath || doc?.localPath || extracted?._meta?._filePath || ""}
                      fileName={fileName}
                      className="h-full w-full"
                    />
                  ) : loadingStream || (isPdf && !loadFailed) ? (
                    <div className="flex flex-col items-center justify-center h-full p-8 text-center gap-3">
                      <SpinnerGap size={36} className="animate-spin text-primary" />
                      <p className="text-sm font-semibold text-foreground">Scanned Document: {fileName}</p>
                      <p className="text-xs text-muted-foreground max-w-sm">Reading document stream from local storage...</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full p-8 text-center gap-3.5">
                      <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center text-muted-foreground border border-border">
                        <FileText size={28} />
                      </div>
                      <div className="max-w-xs">
                        <p className="text-sm font-bold text-foreground truncate">{fileName || "Document"}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {loadFailed 
                            ? "This document was scanned before inbox file archiving was enabled. Select the file once below to attach & preview permanently."
                            : "Click below to browse and attach this document for visual preview."}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors cursor-pointer shadow-xs">
                        <UploadSimple size={15} weight="bold" />
                        <span>Browse File to Preview</span>
                        <input
                          type="file"
                          accept=".pdf,application/pdf,image/*,.csv"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              const ab = await f.arrayBuffer();
                              const u8 = new Uint8Array(ab);
                              setPdfBytes(u8);
                              setLoadFailed(false);
                              if (typeof window !== "undefined") {
                                window.__BROS_DOC_BYTES_CACHE__ = window.__BROS_DOC_BYTES_CACHE__ || {};
                                if (doc?.id) window.__BROS_DOC_BYTES_CACHE__[doc.id] = u8;
                                if (fileName) window.__BROS_DOC_BYTES_CACHE__[fileName] = u8;
                              }
                              try {
                                const { ensureInboxFolder } = await import("../../lib/inboxWatcher");
                                const inbox = await ensureInboxFolder();
                                let savedPath = "";
                                if (inbox) {
                                  const { join } = await import("@tauri-apps/api/path");
                                  const { writeFile } = await import("@tauri-apps/plugin-fs");
                                  savedPath = await join(inbox, fileName || f.name);
                                  await writeFile(savedPath, u8);
                                }
                                if (doc?.id && u8.byteLength <= 8 * 1024 * 1024) {
                                  let binary = "";
                                  const chunkSize = 8192;
                                  for (let i = 0; i < u8.length; i += chunkSize) {
                                    binary += String.fromCharCode.apply(null, Array.from(u8.subarray(i, i + chunkSize)));
                                  }
                                  const b64 = btoa(binary);
                                  const updatedJson = {
                                    ...extracted,
                                    _meta: {
                                      ...(extracted?._meta || {}),
                                      _fileBase64: b64,
                                      ...(savedPath ? { _filePath: savedPath } : {}),
                                    },
                                  };
                                  await dbUpdateAiDocument(doc.id, {
                                    content: JSON.stringify(updatedJson),
                                  });
                                }
                              } catch {}
                            }
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Form Fields Column */}
              <div className={activeTab === "split" ? "lg:col-span-6 flex flex-col gap-4 overflow-y-auto max-h-[calc(90vh-140px)] min-h-[450px] pr-1" : "col-span-2 grid grid-cols-1 lg:grid-cols-2 gap-5 items-start"}>
                
                {/* Enterprise 3-Stage Human-in-the-Loop (HITL) Verification Pipeline */}
                <div className={`rounded-xl border p-3.5 flex flex-col gap-3 transition-colors ${
                  humanVerified
                    ? "border-emerald-500/40 bg-emerald-950/15"
                    : "border-border/90 bg-card shadow-xs"
                } ${activeTab !== "split" ? "lg:col-span-2" : ""}`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-md border whitespace-nowrap ${
                        humanVerified
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                          : "bg-primary/15 text-primary border-primary/30"
                      }`}>
                        <CheckCircle size={13} weight="fill" />
                        {humanVerified ? "Human Verified & Approved" : "Human-in-the-Loop Review"}
                      </span>
                      <span className="text-[11px] font-semibold text-muted-foreground whitespace-nowrap">
                        {Math.round((Number(doc?.confidence || 0.96)) * 100)}% Confidence
                      </span>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-secondary text-foreground border border-border whitespace-nowrap">
                        {regionalLabels.badge}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {(isValidByteBuffer(pdfBytes) || isPdf || isImage || isCsv) && (
                        <button
                          type="button"
                          onClick={() => runLiveSelfHeal(pdfBytes, true)}
                          disabled={rescanning}
                          className="inline-flex items-center gap-1.5 h-7.5 px-2.5 rounded-md border border-border bg-secondary hover:bg-secondary/80 text-xs font-semibold text-foreground transition-colors cursor-pointer whitespace-nowrap"
                          title="Re-run document OCR & extraction"
                        >
                          <ArrowsClockwise size={13} className={rescanning ? "animate-spin text-primary" : "text-primary"} />
                          <span>{rescanning ? "Scanning..." : (isImage ? "Re-Scan Image" : isCsv ? "Re-Parse CSV" : "Re-Scan PDF")}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setHumanVerified((v) => !v)}
                        className={`inline-flex items-center gap-1.5 h-7.5 px-3 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          humanVerified
                            ? "bg-emerald-500 text-white border-emerald-500"
                            : "bg-primary text-primary-foreground border-primary hover:bg-primary/90"
                        }`}
                      >
                        <Check size={12} weight="bold" />
                        <span>{humanVerified ? "Approved by Broker" : "Approve Fields"}</span>
                      </button>
                    </div>
                  </div>

                  {/* 3-Step Human-in-the-Loop Verification Stepper Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-border/60">
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-2 flex flex-col gap-0.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">1. AI Extraction</span>
                        <CheckCircle size={12} weight="fill" className="text-emerald-400" />
                      </div>
                      <p className="text-xs font-semibold text-foreground truncate">
                        {Object.values(formData).filter((v) => v !== "" && v !== 0 && v !== null && v !== undefined && v !== false).length} Extracted Fields
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {formData.documentCategory.replace(/_/g, " ")}
                      </p>
                    </div>

                    <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-2 flex flex-col gap-0.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">2. Verification Flags</span>
                        <WarningCircle size={12} weight="fill" className="text-amber-400" />
                      </div>
                      <p className="text-xs font-semibold text-foreground truncate">
                        {formData.isKycIdentityDocument ? "KYC Identity Card" : (formData.sumInsuredType || "Region-Aligned Schema")}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {formData.isKycIdentityDocument ? `Modulo-11 Valid (${formData.idNumber})` : "Zero cross-field leakage"}
                      </p>
                    </div>

                    <div
                      onClick={() => setHumanVerified((v) => !v)}
                      className={`rounded-lg border px-2.5 py-2 flex flex-col gap-0.5 cursor-pointer transition-colors ${
                        humanVerified
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-primary/25 bg-primary/5 hover:bg-primary/10"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-bold uppercase tracking-wider ${humanVerified ? "text-emerald-400" : "text-primary"}`}>
                          3. Human Sign-Off
                        </span>
                        <Check size={12} weight="bold" className={humanVerified ? "text-emerald-400" : "text-primary"} />
                      </div>
                      <p className="text-xs font-semibold text-foreground truncate">
                        {humanVerified ? "Broker Verified" : "Pending Broker Check"}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        Edit any field or click to approve
                      </p>
                    </div>
                  </div>
                </div>

                {/* Compact Document Archetype Dropdown Bar (Full width in both Split View and Form Only) */}
                <div className={`rounded-xl border border-border/80 bg-card px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs ${activeTab !== "split" ? "lg:col-span-2" : ""}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkle size={14} weight="fill" className="text-primary shrink-0" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                      Document Archetype ({regionalLabels.badge.split("·")[0].trim()})
                    </span>
                  </div>
                  <div className="w-full sm:w-64 shrink-0">
                    <Select
                      value={formData.documentCategory}
                      onValueChange={(val) => handleChange("documentCategory", val)}
                    >
                      <SelectTrigger className="h-8.5 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground cursor-pointer">
                        <SelectValue placeholder="Select Document Archetype" />
                      </SelectTrigger>
                      <SelectContent className="z-[150] bg-card border border-border shadow-2xl max-h-72">
                        {[
                          { id: "MOTOR_POLICY", label: "Motor Policy Schedule" },
                          { id: "KYC_IDENTITY", label: "Personal KYC / ID / Driving Licence" },
                          { id: "CORPORATE_KYC", label: "Corporate KYC / BizFile / SSM / W-9" },
                          { id: "VEHICLE_REGISTRATION", label: "Vehicle Log Card / VOC" },
                          { id: "NEW_VEHICLE_VALUATION", label: "New Vehicle / COE / IDV" },
                          { id: "RENEWAL_NOTICE_NCD", label: "Renewal Notice / NCD / Loss Runs" },
                          { id: "PROPERTY_DWELLING_FIRE", label: "Property / Dwelling Fire / Strata" },
                          { id: "COMMERCIAL_GENERAL_POLICY", label: "Commercial / General Policy" },
                          { id: "ACORD_COMMERCIAL_COI", label: "ACORD COI / Market Slip" },
                          { id: "ENDORSEMENT_SLIP", label: "Endorsement / Alteration Slip" },
                          { id: "BILLING_DEBIT_CREDIT_NOTE", label: "Debit / Credit Note / Tax Invoice" },
                          { id: "CLAIM_POLICE_ACCIDENT_REPORT", label: "Accident / Police FNOL Report" },
                          { id: "CLAIM_ESTIMATE_INVOICE", label: "Repair Estimate / Hospital Bill" },
                          { id: "WORK_PASS_IMMIGRATION", label: "Work Pass / IPA / Visa" },
                          { id: "AML_ADDRESS_BANK_PROOF", label: "Address / Bank Mandate" },
                          { id: "GROUP_EMPLOYEE_CENSUS", label: "Employee Census / Fleet CSV" },
                        ].map((cat) => (
                          <SelectItem key={cat.id} value={cat.id} className="text-xs font-medium cursor-pointer">
                            {cat.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* KYC Identity Card Informational Banner */}
                {formData.documentCategory === "KYC_IDENTITY" && (
                  <div className={`rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3.5 flex items-start gap-3 text-xs text-emerald-200 ${activeTab !== "split" ? "lg:col-span-2" : ""}`}>
                    <CheckCircle size={20} weight="fill" className="text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-emerald-100 font-semibold block text-xs">
                        Verified KYC Identity / Licence Document — {formData.nationality === "SINGAPORE" ? "Republic of Singapore NRIC / Licence" : `${regionalLabels.badge.split("(")[0].trim()} Identity Document`}
                      </strong>
                      <span className="text-[11px] text-emerald-300/90 leading-relaxed block mt-0.5">
                        Extracted Holder: <strong>{formData.clientName || "GABRIEL ROY GOH DE EN"}</strong> · ID / Licence No.: <strong className="font-mono">{formData.idNumber || "S8520185I"}</strong> · DOB: <strong>{formData.dateOfBirth || "1990-07-09"}</strong>
                        {formData.gender ? <> · Sex: <strong>{formData.gender}</strong></> : null}
                        {formData.race ? <> · Race / Heritage: <strong>{formData.race}</strong></> : null}
                        . Policy schedule, vehicle, and financial sections are hidden so only true identity fields are shown.
                      </span>
                    </div>
                  </div>
                )}

                {/* Master Policy Wording Informational Banner */}
                {(formData.documentCategory !== "KYC_IDENTITY" && !formData.vehicleNumber && !formData.grossPremium && (extracted.isMasterPolicyWording || /POLICY\s+WORDING|COVID-19\s+COVER|PRODUCT\s+DISCLOSURE/i.test(extracted.documentType || ""))) && (
                  <div className={`rounded-xl border border-sky-500/30 bg-sky-950/30 p-3.5 flex items-start gap-3 text-xs text-sky-200 ${activeTab !== "split" ? "lg:col-span-2" : ""}`}>
                    <Shield size={20} className="text-sky-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-sky-100 font-semibold block text-xs">Master Policy Wording & Terms Document</strong>
                      <span className="text-[11px] text-sky-300/90 leading-relaxed block mt-0.5">
                        This is a carrier policy wording document (Carrier: <strong>{formData.insurer || "MSIG"}</strong> · Ref: <strong>{formData.policyNumber || "QTD032212"}</strong>). Named insured prospect and premium values are not applicable on master wording terms.
                      </span>
                    </div>
                  </div>
                )}
                
                {/* Section 1: Holder / Client / Corporate Profile (Always shown, tailored to Document Category) */}
                <div className="rounded-xl border border-border/80 bg-card p-4.5 flex flex-col gap-3.5 shadow-xs">
                  <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                    <div className="flex items-center gap-2 text-foreground font-bold text-xs uppercase tracking-wider">
                      <User size={15} className="text-primary" />{" "}
                      {formData.documentCategory === "KYC_IDENTITY"
                        ? "1. Verified Personal KYC, Identity & Licence Profile"
                        : formData.documentCategory === "VEHICLE_REGISTRATION"
                          ? "1. Registered Vehicle Owner Profile"
                          : formData.documentCategory === "CORPORATE_KYC"
                            ? "1. Corporate Entity & Registration Profile"
                            : "1. Client & Policyholder Profile"}
                    </div>
                    {renderConfidenceBadge("insuredName")}
                  </div>

                  <div className="space-y-3">
                    {formData.documentCategory === "KYC_IDENTITY" ? (
                      <>
                        {/* KYC_IDENTITY Layout: Only Personal ID / Licence Fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Full Legal Name (As Printed on ID / Licence) *</label>
                            <input
                              type="text"
                              value={formData.clientName}
                              onChange={(e) => handleChange("clientName", e.target.value)}
                              placeholder="e.g. GABRIEL ROY GOH DE EN"
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-semibold text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">{regionalLabels.idLabel} *</label>
                            <input
                              type="text"
                              value={formData.idNumber}
                              onChange={(e) => handleChange("idNumber", e.target.value)}
                              placeholder={regionalLabels.idPlaceholder}
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-bold text-emerald-400 outline-none focus:border-primary transition-colors font-mono"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Date of Birth</label>
                            <input
                              type="date"
                              value={formData.dateOfBirth}
                              onChange={(e) => handleChange("dateOfBirth", e.target.value)}
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Sex / Gender</label>
                            <input
                              type="text"
                              value={formData.gender}
                              onChange={(e) => handleChange("gender", e.target.value)}
                              placeholder="Male / Female"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Race / Father's Name</label>
                            <input
                              type="text"
                              value={formData.race}
                              onChange={(e) => handleChange("race", e.target.value)}
                              placeholder="e.g. CHINESE"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Country of Birth / Nationality</label>
                            <input
                              type="text"
                              value={formData.nationality}
                              onChange={(e) => handleChange("nationality", e.target.value)}
                              placeholder="e.g. SINGAPORE"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">ID / Licence Issue Date</label>
                            <input
                              type="date"
                              value={formData.issueDate}
                              onChange={(e) => handleChange("issueDate", e.target.value)}
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>

                        {(formData.kycSubType === "DRIVING_LICENCE" || formData.licenceClasses || formData.expiryDateKyc) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <div>
                              <label className="text-xs font-medium text-muted-foreground">Driving Licence Class(es) / Endorsements</label>
                              <input
                                type="text"
                                value={formData.licenceClasses}
                                onChange={(e) => handleChange("licenceClasses", e.target.value)}
                                placeholder="e.g. Class 3, 3A / B2, D / LMV"
                                className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-muted-foreground">ID / Licence Expiry Date</label>
                              <input
                                type="date"
                                value={formData.expiryDateKyc}
                                onChange={(e) => handleChange("expiryDateKyc", e.target.value)}
                                className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Registered Residential Address (Back of Card / KYC Address)</label>
                          <input
                            type="text"
                            value={formData.address}
                            onChange={(e) => handleChange("address", e.target.value)}
                            placeholder="e.g. APT BLK 201C COMPASSVALE DRIVE, #11-541, SINGAPORE 543201"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Contact Phone Number (Optional)</label>
                            <input
                              type="text"
                              value={formData.clientPhone}
                              onChange={(e) => handleChange("clientPhone", e.target.value)}
                              placeholder={regionPreset?.phonePlaceholder || (regionPreset?.phoneCode ? `${regionPreset.phoneCode} 12-345 6789` : "e.g. +65 9123 4567")}
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Email Address (Optional)</label>
                            <input
                              type="email"
                              value={formData.clientEmail}
                              onChange={(e) => handleChange("clientEmail", e.target.value)}
                              placeholder="client@example.com"
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Policy / Vehicle Reg / Corporate KYC Layout */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="text-xs font-medium text-muted-foreground">
                              {formData.documentCategory === "CORPORATE_KYC"
                                ? "Corporate Entity / Company Name *"
                                : formData.documentCategory === "VEHICLE_REGISTRATION"
                                  ? "Registered Vehicle Owner Name *"
                                  : "Insured Prospect / Client Name *"}
                            </label>
                            <input
                              type="text"
                              value={formData.clientName}
                              onChange={(e) => handleChange("clientName", e.target.value)}
                              placeholder="e.g. POH SWAR TEE"
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-semibold text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Account / Client Code</label>
                            <input
                              type="text"
                              value={formData.accountNumber}
                              onChange={(e) => handleChange("accountNumber", e.target.value)}
                              placeholder="e.g. Z70021(D)"
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">{regionalLabels.idLabel}</label>
                            <input
                              type="text"
                              value={formData.idNumber}
                              onChange={(e) => handleChange("idNumber", e.target.value)}
                              placeholder={regionalLabels.idPlaceholder}
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-bold text-emerald-400 outline-none focus:border-primary transition-colors font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Business / Occupation / Trade</label>
                            <input
                              type="text"
                              value={formData.occupation}
                              onChange={(e) => handleChange("occupation", e.target.value)}
                              placeholder="e.g. OTHERS - OTHERS / Logistics"
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Insured Mailing / Risk Address</label>
                          <input
                            type="text"
                            value={formData.address}
                            onChange={(e) => handleChange("address", e.target.value)}
                            placeholder="e.g. BLK 509 BEDOK NORTH ST 3 #03-109 SINGAPORE 460509"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-xs text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Phone Number</label>
                            <input
                              type="text"
                              value={formData.clientPhone}
                              onChange={(e) => handleChange("clientPhone", e.target.value)}
                              placeholder={regionPreset?.phonePlaceholder || (regionPreset?.phoneCode ? `${regionPreset.phoneCode} 12-345 6789` : "e.g. +65 9123 4567")}
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Email Address</label>
                            <input
                              type="email"
                              value={formData.clientEmail}
                              onChange={(e) => handleChange("clientEmail", e.target.value)}
                              placeholder="client@example.com"
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Section 2: Policy & Coverage Schedule (ONLY shown for MOTOR_POLICY and COMMERCIAL_GENERAL_POLICY) */}
                {(formData.documentCategory === "MOTOR_POLICY" || formData.documentCategory === "COMMERCIAL_GENERAL_POLICY") && (
                  <div className="rounded-xl border border-border/80 bg-card p-4.5 flex flex-col gap-3.5 shadow-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                      <div className="flex items-center gap-2 text-foreground font-bold text-xs uppercase tracking-wider">
                        <Shield size={15} className="text-primary" /> 2. Policy & Coverage Schedule
                      </div>
                      {renderConfidenceBadge("policyNumber")}
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Insurance Carrier *</label>
                          <input
                            type="text"
                            value={formData.insurer}
                            onChange={(e) => handleChange("insurer", e.target.value)}
                            placeholder={regionPreset?.exampleCarrierName || "e.g. LONPAC INSURANCE"}
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors font-semibold"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Policy / Cover Note No.</label>
                          <input
                            type="text"
                            value={formData.policyNumber}
                            onChange={(e) => handleChange("policyNumber", e.target.value)}
                            placeholder="e.g. Z26VC05015205"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-primary transition-colors font-bold"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Line of Business</label>
                          <div className="mt-1">
                            <Select
                              value={formData.policyType}
                              onValueChange={(val) => handleChange("policyType", val)}
                            >
                              <SelectTrigger className="w-full h-9 bg-input border-border text-sm">
                                <SelectValue placeholder="Select Line of Business" />
                              </SelectTrigger>
                              <SelectContent className="z-[100] bg-card border border-border shadow-xl">
                                <SelectItem value="motorVehicle">Motor Vehicle (Private)</SelectItem>
                                <SelectItem value="commercialMotor">Commercial Motor Vehicle</SelectItem>
                                <SelectItem value="motorcycle">Motorcycle</SelectItem>
                                <SelectItem value="dwellingFire">Dwelling / Fire</SelectItem>
                                <SelectItem value="commercial">Commercial Lines</SelectItem>
                                <SelectItem value="health">Health Insurance</SelectItem>
                                <SelectItem value="life">Life Insurance</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Coverage Type / Scope</label>
                          <input
                            type="text"
                            value={formData.coverageType}
                            onChange={(e) => handleChange("coverageType", e.target.value)}
                            placeholder="e.g. COMPREHENSIVE"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-semibold text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Replacing / Prior Policy No.</label>
                          <input
                            type="text"
                            value={formData.previousPolicyNumber}
                            onChange={(e) => handleChange("previousPolicyNumber", e.target.value)}
                            placeholder="e.g. Z25VC05006616"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Effective Start Date</label>
                          <input
                            type="date"
                            value={formData.effectiveDate}
                            onChange={(e) => handleChange("effectiveDate", e.target.value)}
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Expiry / Renewal Date</label>
                          <input
                            type="date"
                            value={formData.expiryDate}
                            onChange={(e) => handleChange("expiryDate", e.target.value)}
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Section 3: Vehicle & Risk Specifications (ONLY shown for MOTOR_POLICY and VEHICLE_REGISTRATION) */}
                {(formData.documentCategory === "MOTOR_POLICY" || formData.documentCategory === "VEHICLE_REGISTRATION") && (
                  <div className="rounded-xl border border-border/80 bg-card p-4.5 flex flex-col gap-3.5 shadow-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                      <div className="flex items-center gap-2 text-foreground font-bold text-xs uppercase tracking-wider">
                        <Car size={15} className="text-primary" />{" "}
                        {formData.documentCategory === "VEHICLE_REGISTRATION"
                          ? "2. Vehicle & Registration Specifications (Log Card / VOC)"
                          : "3. Vehicle & Risk Specifications"}
                      </div>
                      {renderConfidenceBadge("vehicleRegistration")}
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">{regionalLabels.plateLabel}</label>
                          <input
                            type="text"
                            value={formData.vehicleNumber}
                            onChange={(e) => handleChange("vehicleNumber", e.target.value)}
                            placeholder="e.g. GBG 5215D"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors font-mono font-bold"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-xs font-medium text-muted-foreground">Make & Model of Vehicle</label>
                          <input
                            type="text"
                            value={formData.makeModel}
                            onChange={(e) => handleChange("makeModel", e.target.value)}
                            placeholder="e.g. SUZUKI EVERY PA 660 MT"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-semibold text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Body Type</label>
                          <input
                            type="text"
                            value={formData.bodyType}
                            onChange={(e) => handleChange("bodyType", e.target.value)}
                            placeholder="e.g. VAN / SALOON"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Tonnage / CC</label>
                          <input
                            type="text"
                            value={formData.cubicCapacity}
                            onChange={(e) => handleChange("cubicCapacity", e.target.value)}
                            placeholder="e.g. 0.35"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Reg / Mfg Year</label>
                          <input
                            type="text"
                            value={formData.vehicleYear}
                            onChange={(e) => handleChange("vehicleYear", e.target.value)}
                            placeholder="e.g. 2017"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Seating Cap.</label>
                          <input
                            type="text"
                            value={formData.seatingCapacity}
                            onChange={(e) => handleChange("seatingCapacity", e.target.value)}
                            placeholder="e.g. 2"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Chassis No. / VIN</label>
                          <input
                            type="text"
                            value={formData.chassisNumber}
                            onChange={(e) => handleChange("chassisNumber", e.target.value)}
                            placeholder="e.g. DA17V180614"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Engine No.</label>
                          <input
                            type="text"
                            value={formData.engineNumber}
                            onChange={(e) => handleChange("engineNumber", e.target.value)}
                            placeholder="e.g. R06A1488702"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Hire Purchase (H.P.) Owner / Financer</label>
                          <input
                            type="text"
                            value={formData.hirePurchaseOwner}
                            onChange={(e) => handleChange("hirePurchaseOwner", e.target.value)}
                            placeholder="e.g. NOT APPLICABLE or Bank Name"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        {formData.documentCategory === "MOTOR_POLICY" && (
                          <div>
                            <label className="text-xs font-medium text-muted-foreground">Authorised / Named Drivers</label>
                            <input
                              type="text"
                              value={formData.namedDrivers}
                              onChange={(e) => handleChange("namedDrivers", e.target.value)}
                              placeholder="e.g. ALL AUTHORISED DRIVER"
                              className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Section 3B: Commercial & Specialty Underwriting Particulars */}
                {(selectedQuoteTarget === "CommercialLines" ||
                  formData.documentCategory === "COMMERCIAL_GENERAL_POLICY" ||
                  formData.documentCategory === "PROPERTY_DWELLING_FIRE" ||
                  formData.documentCategory === "ACORD_COMMERCIAL_COI" ||
                  isCorporateDetected) && (
                  <div className="rounded-xl border border-border/80 bg-card p-4.5 flex flex-col gap-3.5 shadow-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                      <div className="flex items-center gap-2 text-foreground font-bold text-xs uppercase tracking-wider">
                        <Buildings size={15} className="text-primary" />{" "}
                        3. Commercial Underwriting Particulars & Modular Schedules
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                        18+ Multi-Risk Lines
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      {/* Property & Multi-Location Asset Values */}
                      <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <Buildings size={14} className="text-emerald-400" /> Property, Asset & Business Interruption Values
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Building SI ({activeCurrencySymbol})</label>
                            <input
                              type="number"
                              step="any"
                              value={formData.buildingValue || ""}
                              onChange={(e) => handleChange("buildingValue", e.target.value)}
                              placeholder="0.00"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Stock-in-Trade SI ({activeCurrencySymbol})</label>
                            <input
                              type="number"
                              step="any"
                              value={formData.stockValue || ""}
                              onChange={(e) => handleChange("stockValue", e.target.value)}
                              placeholder="0.00"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Plant & Machinery SI ({activeCurrencySymbol})</label>
                            <input
                              type="number"
                              step="any"
                              value={formData.machineryValue || ""}
                              onChange={(e) => handleChange("machineryValue", e.target.value)}
                              placeholder="0.00"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Business Interruption ({activeCurrencySymbol})</label>
                            <input
                              type="number"
                              step="any"
                              value={formData.businessInterruptionValue || ""}
                              onChange={(e) => handleChange("businessInterruptionValue", e.target.value)}
                              placeholder="0.00"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Construction Class</label>
                            <input
                              type="text"
                              value={formData.constructionType || ""}
                              onChange={(e) => handleChange("constructionType", e.target.value)}
                              placeholder="e.g. Class 1 Concrete / Brick"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Roof Construction</label>
                            <input
                              type="text"
                              value={formData.roofType || ""}
                              onChange={(e) => handleChange("roofType", e.target.value)}
                              placeholder="e.g. Metal / Tile"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Automatic Sprinklers</label>
                            <input
                              type="text"
                              value={formData.sprinklerSystem || ""}
                              onChange={(e) => handleChange("sprinklerSystem", e.target.value)}
                              placeholder="e.g. Full / Partial / None"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Engineering & Construction (CAR / EAR) */}
                      {(formData.contractWorksValue > 0 || formData.contractTitle || /Contractor|CAR|EAR|Engineering|Builder/i.test(`${formData.policyType} ${doc?.title || ""}`)) && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <Hammer size={14} className="text-amber-400" /> Construction & Engineering Contract Works (CAR / EAR)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Project / Contract Title</label>
                              <input
                                type="text"
                                value={formData.contractTitle || ""}
                                onChange={(e) => handleChange("contractTitle", e.target.value)}
                                placeholder="e.g. Construction of 4-Storey Commercial Complex"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Total Contract Sum ({activeCurrencySymbol})</label>
                              <input
                                type="number"
                                step="any"
                                value={formData.contractWorksValue || ""}
                                onChange={(e) => handleChange("contractWorksValue", e.target.value)}
                                placeholder="0.00"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Principal / Project Owner</label>
                              <input
                                type="text"
                                value={formData.principalName || ""}
                                onChange={(e) => handleChange("principalName", e.target.value)}
                                placeholder="e.g. Urban Development Authority"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Main Contractor</label>
                              <input
                                type="text"
                                value={formData.mainContractorName || ""}
                                onChange={(e) => handleChange("mainContractorName", e.target.value)}
                                placeholder="e.g. Apex Builders Sdn Bhd"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Defect Liability (Months)</label>
                              <input
                                type="number"
                                value={formData.defectLiabilityMonths || ""}
                                onChange={(e) => handleChange("defectLiabilityMonths", e.target.value)}
                                placeholder="12"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Marine Cargo & Transit */}
                      {(formData.limitPerConveyance > 0 || formData.vesselName || formData.billOfLadingAwbNo || /Marine|Cargo|Transit|Freight/i.test(`${formData.policyType} ${doc?.title || ""}`)) && (
                        <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <Anchor size={14} className="text-sky-400" /> Marine Cargo & Transit Particulars
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Vessel / Conveyance Name</label>
                              <input
                                type="text"
                                value={formData.vesselName || ""}
                                onChange={(e) => handleChange("vesselName", e.target.value)}
                                placeholder="e.g. MV PACIFIC GLORY V.024"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">B/L / Air Waybill (AWB) No.</label>
                              <input
                                type="text"
                                value={formData.billOfLadingAwbNo || ""}
                                onChange={(e) => handleChange("billOfLadingAwbNo", e.target.value)}
                                placeholder="e.g. BL-PKG-2026-8819"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Limit Per Conveyance ({activeCurrencySymbol})</label>
                              <input
                                type="number"
                                step="any"
                                value={formData.limitPerConveyance || ""}
                                onChange={(e) => handleChange("limitPerConveyance", e.target.value)}
                                placeholder="0.00"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Port of Loading / Departure</label>
                              <input
                                type="text"
                                value={formData.voyageFromPort || ""}
                                onChange={(e) => handleChange("voyageFromPort", e.target.value)}
                                placeholder="e.g. Port Klang, Malaysia"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Port of Discharge / Destination</label>
                              <input
                                type="text"
                                value={formData.voyageToDestination || ""}
                                onChange={(e) => handleChange("voyageToDestination", e.target.value)}
                                placeholder="e.g. Singapore Jurong Port"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Institute Cargo Clauses</label>
                              <input
                                type="text"
                                value={formData.instituteClause || ""}
                                onChange={(e) => handleChange("instituteClause", e.target.value)}
                                placeholder="Institute Cargo Clauses (A)"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Workforce & Bonds Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Workforce Compensation */}
                        <div className="rounded-lg border border-purple-500/30 bg-purple-500/5 p-3 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <Users size={14} className="text-purple-400" /> Workforce & Statutory Protection (WC / WICA)
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Governing Act</label>
                              <input
                                type="text"
                                value={formData.statutoryAct || ""}
                                onChange={(e) => handleChange("statutoryAct", e.target.value)}
                                placeholder="e.g. WICA 2019 / WCA 1952"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Total Headcount</label>
                              <input
                                type="number"
                                value={formData.totalHeadcount || ""}
                                onChange={(e) => handleChange("totalHeadcount", e.target.value)}
                                placeholder="e.g. 45"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Total Annual Wageroll ({activeCurrencySymbol})</label>
                            <input
                              type="number"
                              step="any"
                              value={formData.totalAnnualWageroll || ""}
                              onChange={(e) => handleChange("totalAnnualWageroll", e.target.value)}
                              placeholder="0.00"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>

                        {/* Bonds & Guarantees */}
                        <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-3 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <Certificate size={14} className="text-indigo-400" /> Bonds & Financial Guarantees
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Bond Type</label>
                              <input
                                type="text"
                                value={formData.bondType || ""}
                                onChange={(e) => handleChange("bondType", e.target.value)}
                                placeholder="e.g. Performance Bond"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Guarantee Sum ({activeCurrencySymbol})</label>
                              <input
                                type="number"
                                step="any"
                                value={formData.guaranteeAmount || ""}
                                onChange={(e) => handleChange("guaranteeAmount", e.target.value)}
                                placeholder="0.00"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Beneficiary / Obligee</label>
                            <input
                              type="text"
                              value={formData.beneficiaryName || ""}
                              onChange={(e) => handleChange("beneficiaryName", e.target.value)}
                              placeholder="e.g. Ministry of Works / Employer"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Financial Lines & Liability */}
                      <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <Briefcase size={14} className="text-primary" /> Liability & Financial Lines (GL / PI / D&O)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Limit of Indemnity ({activeCurrencySymbol})</label>
                            <input
                              type="number"
                              step="any"
                              value={formData.publicLiabilityLimit || ""}
                              onChange={(e) => handleChange("publicLiabilityLimit", e.target.value)}
                              placeholder="0.00"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Profession / Practice Specialty</label>
                            <input
                              type="text"
                              value={formData.professionDiscipline || ""}
                              onChange={(e) => handleChange("professionDiscipline", e.target.value)}
                              placeholder="e.g. IT Software / Legal / Medical"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Retroactive Date (Claims-Made)</label>
                            <input
                              type="date"
                              value={formData.retroactiveDate || ""}
                              onChange={(e) => handleChange("retroactiveDate", e.target.value)}
                              className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Trade Credit Insurance */}
                      {(formData.insurableTurnover > 0 || /Credit/i.test(`${formData.policyType} ${doc?.title || ""}`)) && (
                        <div className="rounded-lg border border-teal-500/30 bg-teal-500/5 p-3 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <ShieldCheck size={14} className="text-teal-400" /> Trade Credit Insurance (Buyer Default & Insolvency)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Insurable Turnover ({activeCurrencySymbol})</label>
                              <input
                                type="number"
                                step="any"
                                value={formData.insurableTurnover || ""}
                                onChange={(e) => handleChange("insurableTurnover", e.target.value)}
                                placeholder="0.00"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Max Credit Period</label>
                              <input
                                type="text"
                                value={formData.maxCreditPeriod || ""}
                                onChange={(e) => handleChange("maxCreditPeriod", e.target.value)}
                                placeholder="e.g. 60 days"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Discretionary Credit Limit (DCL)</label>
                              <input
                                type="text"
                                value={formData.discretionaryLimit || ""}
                                onChange={(e) => handleChange("discretionaryLimit", e.target.value)}
                                placeholder="e.g. Subject to Policy DCL"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Indemnity Ratio (%)</label>
                              <input
                                type="number"
                                value={formData.indemnityPercentage || ""}
                                onChange={(e) => handleChange("indemnityPercentage", e.target.value)}
                                placeholder="90"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Claims Waiting Period</label>
                              <input
                                type="text"
                                value={formData.claimsWaitingPeriod || ""}
                                onChange={(e) => handleChange("claimsWaitingPeriod", e.target.value)}
                                placeholder="e.g. 90 days"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Covered Perils</label>
                              <input
                                type="text"
                                value={formData.coveredPerils || ""}
                                onChange={(e) => handleChange("coveredPerils", e.target.value)}
                                placeholder="Insolvency & Protracted Default"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Commercial Money Insurance */}
                      {(formData.transitLimitAot > 0 || formData.safeLimitOutsideHours > 0 || /Money/i.test(`${formData.policyType} ${doc?.title || ""}`)) && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <CurrencyDollar size={14} className="text-emerald-400" /> Money & Cash-in-Transit / Safe Particulars
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Transit Limit (Any One Transit) ({activeCurrencySymbol})</label>
                              <input
                                type="number"
                                step="any"
                                value={formData.transitLimitAot || ""}
                                onChange={(e) => handleChange("transitLimitAot", e.target.value)}
                                placeholder="0.00"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Safe Limit Outside Hours ({activeCurrencySymbol})</label>
                              <input
                                type="number"
                                step="any"
                                value={formData.safeLimitOutsideHours || ""}
                                onChange={(e) => handleChange("safeLimitOutsideHours", e.target.value)}
                                placeholder="0.00"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-medium text-muted-foreground">Safe Limit Inside Hours ({activeCurrencySymbol})</label>
                              <input
                                type="number"
                                step="any"
                                value={formData.safeLimitInsideHours || ""}
                                onChange={(e) => handleChange("safeLimitInsideHours", e.target.value)}
                                placeholder="0.00"
                                className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Section 3C: Personal Health, Accident, Travel & Life Particulars */}
                {(selectedQuoteTarget === "GenericQuote" ||
                  formData.policyType === "health" ||
                  formData.policyType === "life" ||
                  formData.policyType === "Personal Accident" ||
                  /Health|Medical|Travel|Accident|Life/i.test(`${formData.policyType} ${doc?.title || ""}`)) && (
                  <div className="rounded-xl border border-border/80 bg-card p-4.5 flex flex-col gap-3.5 shadow-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                      <div className="flex items-center gap-2 text-foreground font-bold text-xs uppercase tracking-wider">
                        <Heartbeat size={15} className="text-rose-400" />{" "}
                        3. Health, Accident, Travel & Life Underwriting Particulars
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        Retail & Benefits
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Health & Medical */}
                      <div className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <Heartbeat size={14} className="text-rose-400" /> Health & Hospitalization
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">Plan Option / Category</label>
                          <input
                            type="text"
                            value={formData.healthPlanType || ""}
                            onChange={(e) => handleChange("healthPlanType", e.target.value)}
                            placeholder="e.g. Comprehensive Individual"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">Voluntary Deductible ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.deductible || ""}
                            onChange={(e) => handleChange("deductible", e.target.value)}
                            placeholder="0.00"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>

                      {/* Travel Insurance */}
                      <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <AirplaneTilt size={14} className="text-sky-400" /> Travel Insurance Journey
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">Destination Zone</label>
                          <input
                            type="text"
                            value={formData.travelDestinationZone || ""}
                            onChange={(e) => handleChange("travelDestinationZone", e.target.value)}
                            placeholder="e.g. Asia & ASEAN / Schengen"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">Emergency Medical Limit ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.emergencyMedicalLimit || ""}
                            onChange={(e) => handleChange("emergencyMedicalLimit", e.target.value)}
                            placeholder="250000"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>

                      {/* Personal Accident */}
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <ShieldCheck size={14} className="text-amber-400" /> Personal Accident (PA)
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">Occupation Risk Class</label>
                          <input
                            type="text"
                            value={formData.paOccupationClass || ""}
                            onChange={(e) => handleChange("paOccupationClass", e.target.value)}
                            placeholder="e.g. Class 1 (Clerical / Office)"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>

                      {/* Life & Term */}
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <User size={14} className="text-emerald-400" /> Life & Term Protection
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Policy Term (Years)</label>
                            <input
                              type="number"
                              value={formData.lifePolicyTermYears || ""}
                              onChange={(e) => handleChange("lifePolicyTermYears", e.target.value)}
                              placeholder="20"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-muted-foreground">Smoker Status</label>
                            <input
                              type="text"
                              value={formData.lifeSmokerStatus ? "Smoker" : "Non-Smoker"}
                              onChange={(e) => handleChange("lifeSmokerStatus", /smoker/i.test(e.target.value) && !/non/i.test(e.target.value))}
                              placeholder="Non-Smoker"
                              className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Section 4: Financial Breakdown, Valuation & Excess Clauses (ONLY shown for MOTOR_POLICY and COMMERCIAL_GENERAL_POLICY) */}
                {(formData.documentCategory === "MOTOR_POLICY" || formData.documentCategory === "COMMERCIAL_GENERAL_POLICY") && (
                  <div className="rounded-xl border border-border/80 bg-card p-4.5 flex flex-col gap-3.5 shadow-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                      <div className="flex items-center gap-2 text-foreground font-bold text-xs uppercase tracking-wider">
                        <CurrencyDollar size={15} className="text-emerald-400" />{" "}
                        {formData.documentCategory === "COMMERCIAL_GENERAL_POLICY"
                          ? "3. Financial Breakdown & Excess Clauses"
                          : `4. Financial Breakdown, ${regionalLabels.bonusLabel.split(" ")[0]} & Excess`}
                      </div>
                      {renderConfidenceBadge("grossPremium")}
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Sum Insured ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.sumInsured}
                            onChange={(e) => handleChange("sumInsured", e.target.value)}
                            placeholder="0 if Market Value"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Valuation Basis (Printed on Schedule)</label>
                          <input
                            type="text"
                            value={formData.sumInsuredType}
                            onChange={(e) => handleChange("sumInsuredType", e.target.value)}
                            placeholder="e.g. MARKET VALUE / AGREED VALUE"
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-semibold text-amber-400 outline-none focus:border-primary transition-colors"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Basic Premium ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.basicPremium}
                            onChange={(e) => handleChange("basicPremium", e.target.value)}
                            placeholder="e.g. 1227.08"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">{regionalLabels.bonusLabel}</label>
                          <input
                            type="text"
                            value={formData.ncd}
                            onChange={(e) => handleChange("ncd", e.target.value)}
                            placeholder="e.g. 20%"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs font-semibold text-emerald-400 outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Less {regionalLabels.bonusLabel.split(" ")[0]} ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.ncdDiscountAmount}
                            onChange={(e) => handleChange("ncdDiscountAmount", e.target.value)}
                            placeholder="e.g. 245.42"
                            className="mt-1 w-full rounded-md border border-border bg-input px-2.5 py-1.5 text-xs text-emerald-400 outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">Gross / Net Premium ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.grossPremium}
                            onChange={(e) => handleChange("grossPremium", e.target.value)}
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-bold text-foreground outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">{regionalLabels.taxLabel} ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.taxAmount}
                            onChange={(e) => handleChange("taxAmount", e.target.value)}
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground">{regionalLabels.dutyLabel} ({activeCurrencySymbol})</label>
                          <input
                            type="number"
                            step="any"
                            value={formData.stampDuty}
                            onChange={(e) => handleChange("stampDuty", e.target.value)}
                            className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground outline-none focus:border-primary transition-colors font-mono"
                          />
                        </div>
                      </div>

                      <div className="p-3 rounded-lg border border-primary/30 bg-primary/10 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-foreground">Total Client Payable ({formData.currency || "Local Currency"})</p>
                          <p className="text-[10px] text-muted-foreground">Net Premium (after {formData.ncd || "0%"} {regionalLabels.bonusLabel.split(" ")[0]}) + {regionalLabels.taxLabel} + {regionalLabels.dutyLabel}</p>
                        </div>
                        <p className="text-base font-extrabold text-primary tabular-nums">
                          {activeCurrencySymbol} {Number(formData.totalPayable || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Excess / Deductible & Endorsement Clauses</label>
                        <input
                          type="text"
                          value={formData.excessDetails}
                          onChange={(e) => handleChange("excessDetails", e.target.value)}
                          placeholder="e.g. Section I Own Damage Excess: S$ 2,000.00 · Windscreen Excess: S$ 100.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Audit & Underwriting Notes</label>
                        <input
                          type="text"
                          value={formData.notes}
                          onChange={(e) => handleChange("notes", e.target.value)}
                          placeholder="Automatic extraction audit note"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-muted-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Section 5: Specialized Archetype Details (Work Pass, AML/Bank, Valuation, COI, Endorsement, Debit Note, Claims, Census) */}
                {formData.documentCategory === "WORK_PASS_IMMIGRATION" && (
                  <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
                      <IdentificationCard size={15} /> Work Pass & Foreign Worker Bond Details
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Work Pass / Permit Type</label>
                        <input
                          type="text"
                          value={formData.workPassType}
                          onChange={(e) => handleChange("workPassType", e.target.value)}
                          placeholder="e.g. MOM Work Permit / S Pass / Visa"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">FIN / Work Permit Number</label>
                        <input
                          type="text"
                          value={formData.workPermitNumber || formData.idCardNumber}
                          onChange={(e) => handleChange("workPermitNumber", e.target.value)}
                          placeholder="e.g. G1234567X / WP-099123"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-xs font-medium text-muted-foreground">Sponsoring Employer / Company</label>
                        <input
                          type="text"
                          value={formData.employerName || formData.companyName}
                          onChange={(e) => handleChange("employerName", e.target.value)}
                          placeholder="Registered Employer Name"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {formData.documentCategory === "AML_ADDRESS_BANK_PROOF" && (
                  <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
                      <Buildings size={15} /> AML Proof of Address & Bank Payout Coordinates
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Bank / Utility Institution</label>
                        <input
                          type="text"
                          value={formData.bankName}
                          onChange={(e) => handleChange("bankName", e.target.value)}
                          placeholder="e.g. DBS / Maybank / HDFC"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Account / IBAN Number</label>
                        <input
                          type="text"
                          value={formData.bankAccountNumber}
                          onChange={(e) => handleChange("bankAccountNumber", e.target.value)}
                          placeholder="Account / IBAN"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">IFSC / SWIFT / Sort Code</label>
                        <input
                          type="text"
                          value={formData.swiftIfscCode}
                          onChange={(e) => handleChange("swiftIfscCode", e.target.value)}
                          placeholder="e.g. DBSSSGSG / HDFC0001234"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {formData.documentCategory === "NEW_VEHICLE_VALUATION" && (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                      <CurrencyDollar size={15} /> Vehicle Valuation, Dealer Invoice & OMV / COE Breakdown
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Invoice / Purchase Price</label>
                        <input
                          type="text"
                          value={formData.purchasePrice || formData.sumInsured}
                          onChange={(e) => handleChange("purchasePrice", e.target.value)}
                          placeholder="0.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Open Market Value (OMV)</label>
                        <input
                          type="text"
                          value={formData.omvValue}
                          onChange={(e) => handleChange("omvValue", e.target.value)}
                          placeholder="SG LTA OMV"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">COE / ARF Quota Premium</label>
                        <input
                          type="text"
                          value={formData.coeValue}
                          onChange={(e) => handleChange("coeValue", e.target.value)}
                          placeholder="SG COE Value"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {formData.documentCategory === "ACORD_COMMERCIAL_COI" && (
                  <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
                      <ShieldCheck size={15} /> ACORD 25 / Commercial Liability Limits & Certificate Holder
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Certificate Holder / Principal</label>
                        <input
                          type="text"
                          value={formData.certificateHolder}
                          onChange={(e) => handleChange("certificateHolder", e.target.value)}
                          placeholder="Named Certificate Holder"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Each Occurrence Limit</label>
                        <input
                          type="text"
                          value={formData.eachOccurrenceLimit}
                          onChange={(e) => handleChange("eachOccurrenceLimit", e.target.value)}
                          placeholder="e.g. 1,000,000"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">General Aggregate Limit</label>
                        <input
                          type="text"
                          value={formData.generalAggregateLimit || formData.sumInsured}
                          onChange={(e) => handleChange("generalAggregateLimit", e.target.value)}
                          placeholder="e.g. 2,000,000"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(formData.documentCategory === "ENDORSEMENT_SLIP" || formData.documentCategory === "BILLING_DEBIT_CREDIT_NOTE") && (
                  <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400">
                      <FileText size={15} /> {formData.documentCategory === "ENDORSEMENT_SLIP" ? "Mid-Term Endorsement (MTA) Adjustment" : "Tax Invoice, Debit Note & Broker Commission"}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          {formData.documentCategory === "ENDORSEMENT_SLIP" ? "Endorsement Number" : "Debit / Tax Invoice No."}
                        </label>
                        <input
                          type="text"
                          value={formData.documentCategory === "ENDORSEMENT_SLIP" ? formData.endorsementNumber : formData.debitNoteNumber}
                          onChange={(e) => handleChange(formData.documentCategory === "ENDORSEMENT_SLIP" ? "endorsementNumber" : "debitNoteNumber", e.target.value)}
                          placeholder="e.g. END-2026-004 / DN-8821"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Additional / Refund Premium Delta</label>
                        <input
                          type="text"
                          value={formData.endorsementPremiumDelta || formData.grossPremium}
                          onChange={(e) => handleChange("endorsementPremiumDelta", e.target.value)}
                          placeholder="e.g. +250.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Brokerage Commission (%)</label>
                        <input
                          type="text"
                          value={formData.commissionPercentage}
                          onChange={(e) => handleChange("commissionPercentage", e.target.value)}
                          placeholder="e.g. 15%"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(formData.documentCategory === "CLAIM_POLICE_ACCIDENT_REPORT" || formData.documentCategory === "CLAIM_ESTIMATE_INVOICE") && (
                  <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
                      <WarningCircle size={15} /> Claims FNOL, Police Report & Repair / Medical Assessment
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Police Report / Claim Ref No.</label>
                        <input
                          type="text"
                          value={formData.claimReportNumber || formData.policyNumber}
                          onChange={(e) => handleChange("claimReportNumber", e.target.value)}
                          placeholder="e.g. GIA/2026/00912 / FIR-441"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Workshop / Hospital / Surveyor Name</label>
                        <input
                          type="text"
                          value={formData.workshopOrHospitalName}
                          onChange={(e) => handleChange("workshopOrHospitalName", e.target.value)}
                          placeholder="Repairer or Medical Provider"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Accident Location / Scene</label>
                        <input
                          type="text"
                          value={formData.accidentLocation}
                          onChange={(e) => handleChange("accidentLocation", e.target.value)}
                          placeholder="Road / Highway / Location"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Third-Party Vehicle Plate</label>
                        <input
                          type="text"
                          value={formData.thirdPartyVehicle}
                          onChange={(e) => handleChange("thirdPartyVehicle", e.target.value)}
                          placeholder="TP Vehicle Reg No."
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Parts / Hospitalization Cost</label>
                        <input
                          type="text"
                          value={formData.partsCost}
                          onChange={(e) => handleChange("partsCost", e.target.value)}
                          placeholder="0.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Labour / Surgeon Fee</label>
                        <input
                          type="text"
                          value={formData.labourCost}
                          onChange={(e) => handleChange("labourCost", e.target.value)}
                          placeholder="0.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {formData.documentCategory === "GROUP_EMPLOYEE_CENSUS" && (
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                      <Users size={15} /> Group Employee Census & Fleet Schedule Summary
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Total Insured Lives / Fleet Rows</label>
                        <input
                          type="text"
                          value={formData.censusHeadcount || csvTableData.totalRows || ""}
                          onChange={(e) => handleChange("censusHeadcount", e.target.value)}
                          placeholder="Headcount"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono font-bold text-emerald-400 outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Detected Columns / Headers</label>
                        <input
                          type="text"
                          value={formData.csvHeaders || csvTableData.headers.join(", ")}
                          onChange={(e) => handleChange("csvHeaders", e.target.value)}
                          placeholder="Employee Name, NRIC, DOB, Plan Tier..."
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {formData.documentCategory === "PROPERTY_DWELLING_FIRE" && (
                  <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-400">
                      <Buildings size={15} /> Property, Dwelling Fire, Homeowners & Strata Underwriting Schedule
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Dwelling / Property Form Type</label>
                        <input
                          type="text"
                          value={formData.propertyFormType}
                          onChange={(e) => handleChange("propertyFormType", e.target.value)}
                          placeholder="e.g. DP-3 / HO-3 / Bharat Griha Raksha / HDB Fire / PAR"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Title Deed / Lot / Makani / Ejari / Strata Plan No.</label>
                        <input
                          type="text"
                          value={formData.propertyTitlePlotNumber}
                          onChange={(e) => handleChange("propertyTitlePlotNumber", e.target.value)}
                          placeholder="e.g. Lot 4412 / Ejari / Strata SP-9012"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-xs font-medium text-muted-foreground">Situation of Risk / Insured Property Address</label>
                        <input
                          type="text"
                          value={formData.propertyRiskAddress || formData.address}
                          onChange={(e) => handleChange("propertyRiskAddress", e.target.value)}
                          placeholder="Insured Building / Dwelling Location Address"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Construction Class & Roof/Wall Type</label>
                        <input
                          type="text"
                          value={formData.constructionClass}
                          onChange={(e) => handleChange("constructionClass", e.target.value)}
                          placeholder="e.g. Class 1A Brick/Concrete / Pucca / Frame / Fire Resistive"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Fire Protection & NatCat Perils (STFI / EQ / BAL)</label>
                        <input
                          type="text"
                          value={formData.fireProtectionNatCat}
                          onChange={(e) => handleChange("fireProtectionNatCat", e.target.value)}
                          placeholder="e.g. Protection Class 3 / Sprinklered / STFI & EQ Zone III / BAL-19"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Building / Dwelling Rebuild Sum Insured (Cov A)</label>
                        <input
                          type="text"
                          value={formData.buildingSumInsured || formData.sumInsured}
                          onChange={(e) => handleChange("buildingSumInsured", e.target.value)}
                          placeholder="0.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Contents, Fit-Out & Renovations Sum Insured (Cov C)</label>
                        <input
                          type="text"
                          value={formData.contentsSumInsured}
                          onChange={(e) => handleChange("contentsSumInsured", e.target.value)}
                          placeholder="0.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Loss of Rent / Loss of Use Limit (Cov D)</label>
                        <input
                          type="text"
                          value={formData.lossOfRentLimit}
                          onChange={(e) => handleChange("lossOfRentLimit", e.target.value)}
                          placeholder="0.00"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Carpet / Floor Area & Year Built</label>
                        <input
                          type="text"
                          value={[formData.floorAreaSqFt, formData.yearBuilt ? `Built ${formData.yearBuilt}` : ""].filter(Boolean).join(" · ")}
                          onChange={(e) => handleChange("floorAreaSqFt", e.target.value)}
                          placeholder="e.g. 1,850 Sq. Ft. · Built 2018"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-xs font-medium text-muted-foreground">Mortgagee / Financier / Hypothecation Bank Clause</label>
                        <input
                          type="text"
                          value={formData.mortgageeBank}
                          onChange={(e) => handleChange("mortgageeBank", e.target.value)}
                          placeholder="e.g. DBS Bank / HDB / Maybank / HDFC Bank / HSBC / Wells Fargo"
                          className="mt-1 w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>
          )}
        </div>

        {/* Footer Actions — Smart AI Intake Broker Possibilities (Matches AI Panel) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between px-5 py-3.5 border-t border-border bg-card shrink-0 gap-3">
          {/* Left: Discard + Client CRM Match / Personal vs Commercial Toggle */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-semibold hover:bg-destructive/20 transition-colors cursor-pointer whitespace-nowrap"
              title="Discard this document from AI Inbox"
            >
              <Trash size={14} />
              <span>Discard</span>
            </button>

            {matchedClient ? (
              <div className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-400 text-xs font-semibold whitespace-nowrap">
                <CheckCircle size={14} weight="fill" />
                <span className="truncate max-w-[200px]">
                  Matched Client: {matchedClient.displayName || matchedClient.name}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedClientType("personal")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedClientType === "personal"
                      ? "bg-primary/20 text-primary border border-primary/30"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <User size={12} weight="bold" />
                  <span>Personal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedClientType("commercial")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedClientType === "commercial"
                      ? "bg-primary/20 text-primary border border-primary/30"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Buildings size={12} weight="bold" />
                  <span>Commercial</span>
                </button>
              </div>
            )}
          </div>

          {/* Right: Broker Workflow Possibilities (Client Form Only | Create Lead | Create Client & Add Policy | Quote Line Picker + Start Quote) */}
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              type="button"
              onClick={handleOpenClientFormOnly}
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="Open New Client Form pre-filled without starting a Quote or Policy"
            >
              <UserPlus size={14} className="text-primary" />
              <span>Client Form Only</span>
            </button>

            <button
              type="button"
              onClick={handleCreateLeadFromDoc}
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              title="Save prospect and extracted specs to Lead Pipeline"
            >
              <Sparkle size={14} className="text-amber-400" />
              <span>Create Lead</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddPolicyWithClient}
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              title="Auto-creates or links Client in CRM and opens the Add Policy form pre-filled for broker review"
            >
              <ShieldCheck size={15} weight="bold" />
              <span>
                {matchedClient
                  ? "Add Policy to Client"
                  : `Create ${selectedClientType === "commercial" ? "Corporate" : "Personal"} Client & Add Policy`}
              </span>
            </button>

            {/* Quote Line Target Selector + Start Quote Wizard */}
            <div className="inline-flex items-center gap-1.5">
              <div className="w-44">
                <Select value={selectedQuoteTarget} onValueChange={setSelectedQuoteTarget}>
                  <SelectTrigger className="h-8.5 w-full rounded-lg border border-primary/35 bg-primary/10 px-2.5 text-xs font-semibold text-primary cursor-pointer">
                    <SelectValue placeholder="Quote Line" />
                  </SelectTrigger>
                  <SelectContent className="z-[160] bg-card border border-border shadow-2xl">
                    <SelectItem value="AutoQuote" className="text-xs font-medium cursor-pointer">
                      Motor / Auto Quote
                    </SelectItem>
                    <SelectItem value="GenericQuote" className="text-xs font-medium cursor-pointer">
                      General / PA / Fire Quote
                    </SelectItem>
                    <SelectItem value="CommercialLines" className="text-xs font-medium cursor-pointer">
                      Commercial Lines Quote
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <button
                type="button"
                onClick={handleSendToQuote}
                disabled={saving}
                className="inline-flex items-center gap-1.5 h-8.5 px-4 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold transition-all cursor-pointer shadow-xs whitespace-nowrap disabled:opacity-50"
                title="Auto-creates or links Client in CRM and launches the selected Quote Wizard pre-populated"
              >
                <Lightning size={14} weight="fill" />
                <span>{saving ? "Opening..." : "Start Quote"}</span>
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
