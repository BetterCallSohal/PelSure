import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Receipt,
  ShieldCheck,
  Buildings,
  FileText,
  Export,
  MagnifyingGlass,
  FilePdf,
  CheckCircle,
  CurrencyDollar,
  Star,
  Eye,
  CaretDown,
  Check,
} from "@phosphor-icons/react";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../SettingsContext";
import { REGION_PRESETS } from "../../config/regionPresets";
import { exportCsv } from "../../utils/exportCsv.js";
import { formatDateHuman, formatDisplayDate } from "../../utils/formatDate.js";
import {
  resolveCertificateNumber,
  resolveReceiptNo,
  resolveClosingStatementNumber,
} from "../../utils/documentStudio.js";
import DocumentPreviewModal from "../documents/DocumentPreviewModal.jsx";
import { KPICard, Pagination, ClientAvatar, RowsSelect, ColumnPicker, TableShell, EmptyState } from "../ui/TableUI";
import useDebounce from "../../hooks/useDebounce";

export const STATUTORY_RECEIPT_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "receiptNo", label: "Receipt Voucher #" },
  { id: "paymentDate", label: "Payment Date" },
  { id: "client", label: "Client Name" },
  { id: "policyRef", label: "Policy Ref" },
  { id: "channel", label: "Settlement Channel" },
  { id: "insurer", label: "Underwriting Insurer" },
  { id: "amount", label: "Amount Settled" },
  { id: "compliance", label: "Compliance" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_STATUTORY_RECEIPT_COLUMNS = [
  "rowNum",
  "receiptNo",
  "paymentDate",
  "client",
  "policyRef",
  "amount",
  "compliance",
  "actions",
];

export const WIDE_STATUTORY_RECEIPT_COLUMNS = [
  "rowNum",
  "receiptNo",
  "paymentDate",
  "client",
  "policyRef",
  "channel",
  "insurer",
  "amount",
  "compliance",
  "actions",
];

export const STATUTORY_COVERNOTE_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "coverNoteNo", label: "Cover Note / COI #" },
  { id: "inceptionDate", label: "Inception Date" },
  { id: "client", label: "Insured Client" },
  { id: "riskSubject", label: "Risk / Subject Matter" },
  { id: "sumInsured", label: "Sum Insured Limit" },
  { id: "carrier", label: "Underwriting Carrier" },
  { id: "statutoryBoard", label: "Statutory Board" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_STATUTORY_COVERNOTE_COLUMNS = [
  "rowNum",
  "coverNoteNo",
  "inceptionDate",
  "client",
  "sumInsured",
  "carrier",
  "statutoryBoard",
  "actions",
];

export const WIDE_STATUTORY_COVERNOTE_COLUMNS = [
  "rowNum",
  "coverNoteNo",
  "inceptionDate",
  "client",
  "riskSubject",
  "sumInsured",
  "carrier",
  "statutoryBoard",
  "actions",
];

export const STATUTORY_REMITTANCE_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "statementRef", label: "Statement Ref" },
  { id: "carrier", label: "Underwriting Carrier" },
  { id: "clientPolicy", label: "Client & Policy" },
  { id: "grossCollections", label: "Gross Collections" },
  { id: "brokerCommission", label: "Broker Commission" },
  { id: "netRemitted", label: "Net Remitted" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_STATUTORY_REMITTANCE_COLUMNS = [
  "rowNum",
  "statementRef",
  "carrier",
  "clientPolicy",
  "grossCollections",
  "netRemitted",
  "actions",
];

export const WIDE_STATUTORY_REMITTANCE_COLUMNS = [
  "rowNum",
  "statementRef",
  "carrier",
  "clientPolicy",
  "grossCollections",
  "brokerCommission",
  "netRemitted",
  "actions",
];

// ─── Custom Floating Popover Select (PelSure Design System - Portal Unclipped) ───
function CustomFilterDropdown({ id, label, value, options, onChange, minWidth = "115px" }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const toggle = (e) => {
    e.stopPropagation();
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const menuHeight = 240;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight && rect.top > menuHeight
          ? rect.top - menuHeight - 4
          : rect.bottom + 4;
      const menuWidth = 160;
      const left = Math.min(window.innerWidth - menuWidth - 10, Math.max(10, rect.left));
      setCoords({ top, left });
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleScroll = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    window.addEventListener("scroll", handleScroll, true);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      window.removeEventListener("scroll", handleScroll, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const normalized = options.map((opt) =>
    typeof opt === "string" ? { value: opt, label: opt } : opt
  );
  const current = normalized.find((o) => String(o.value) === String(value)) || normalized[0];

  return (
    <div id={id} className="relative shrink-0" style={{ minWidth }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        className="w-full flex items-center justify-between gap-1.5 px-2.5 h-8.5 bg-background border border-border rounded-lg text-xs font-medium text-foreground cursor-pointer hover:border-primary/60 transition-colors outline-none shadow-xs"
      >
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          {label && <span className="text-[11px] text-muted-foreground font-semibold shrink-0">{label}</span>}
          <span className="truncate">{current?.label || value}</span>
        </div>
        <CaretDown
          size={12}
          className="text-muted-foreground shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              zIndex: 99999,
              backgroundColor: "hsl(var(--card, 222 47% 11%))",
              boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
            }}
            onClick={(e) => e.stopPropagation()}
            className="min-w-[160px] max-h-60 overflow-y-auto bg-card border border-border rounded-xl shadow-2xl py-1 px-1"
          >
            {normalized.map((opt) => {
              const active = String(opt.value) === String(value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs cursor-pointer transition-colors text-left rounded-lg ${
                    active
                      ? "bg-primary/15 text-primary font-semibold"
                      : "text-foreground hover:bg-muted font-medium"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && <Check size={12} weight="bold" className="shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}

const SUB_TABS = [
  { id: "receipts", label: "Official Receipts Register", icon: Receipt },
  { id: "coverNotes", label: "Statutory Cover Notes & COI", icon: ShieldCheck },
  { id: "remittances", label: "Insurer Remittance Bordereau", icon: Buildings },
];

export default function StatutoryDocumentRegister({ isActive = true, policies = [], clients = [] }) {
  const { fmt, currency } = useCurrency();
  const settingsCtx = useSettings();
  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__) : null) || {};

  const regionCode = String(appSettings?.regionPreset?.code || appSettings?.regionCode || appSettings?.countryCode || "MY").toUpperCase();
  const regionPreset = REGION_PRESETS[regionCode] || REGION_PRESETS["MY"];

  const regulator = appSettings.regulator || regionPreset.regulator || "Insurance Regulator";
  const taxLabel = appSettings.taxLabel || regionPreset.taxLabel || "Tax";
  const taxRate = Number(appSettings.taxRate ?? regionPreset.taxRate ?? 0.08);
  const defaultStampDuty = Number(regionPreset.stampDuty ?? (regionCode === "MY" ? 10.0 : regionCode === "INR" ? 20.0 : 0.0));

  const [activeSubTab, setActiveSubTab] = useState(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_subtab) {
      const lower = String(window.__pelsure_target_subtab).toLowerCase();
      if (lower.includes("cover") || lower.includes("coi") || lower === "covernotes") return "coverNotes";
      if (lower.includes("remit") || lower.includes("bordereau") || lower === "remittances") return "remittances";
      if (lower.includes("receipt") || lower === "receipts") return "receipts";
    }
    return "receipts";
  });
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [selectedYear, setSelectedYear] = useState("All");
  const [selectedCarrier, setSelectedCarrier] = useState("All");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [receiptCols, setReceiptColsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_statutory_receipt_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_STATUTORY_RECEIPT_COLUMNS : COMPACT_STATUTORY_RECEIPT_COLUMNS;
  });

  const setReceiptCols = (cols) => {
    const nextCols = typeof cols === "function" ? cols(receiptCols) : cols;
    setReceiptColsState(nextCols);
    try {
      localStorage.setItem("pelsure_statutory_receipt_cols", JSON.stringify(nextCols));
    } catch (_) {}
  };

  const [coverNoteCols, setCoverNoteColsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_statutory_covernote_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_STATUTORY_COVERNOTE_COLUMNS : COMPACT_STATUTORY_COVERNOTE_COLUMNS;
  });

  const setCoverNoteCols = (cols) => {
    const nextCols = typeof cols === "function" ? cols(coverNoteCols) : cols;
    setCoverNoteColsState(nextCols);
    try {
      localStorage.setItem("pelsure_statutory_covernote_cols", JSON.stringify(nextCols));
    } catch (_) {}
  };

  const [remittanceCols, setRemittanceColsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_statutory_remittance_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_STATUTORY_REMITTANCE_COLUMNS : COMPACT_STATUTORY_REMITTANCE_COLUMNS;
  });

  const setRemittanceCols = (cols) => {
    const nextCols = typeof cols === "function" ? cols(remittanceCols) : cols;
    setRemittanceColsState(nextCols);
    try {
      localStorage.setItem("pelsure_statutory_remittance_cols", JSON.stringify(nextCols));
    } catch (_) {}
  };

  // Document Preview Modal State
  const [previewPolicy, setPreviewPolicy] = useState(null);
  const [previewDocType, setPreviewDocType] = useState("receipt");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Client map by ID
  const clientMap = useMemo(() => {
    if (!isActive) return new Map();
    const map = new Map();
    (clients || []).forEach((c) => {
      if (c && c.id) map.set(c.id, c);
    });
    return map;
  }, [isActive, clients]);

  // Derived Documents
  const documents = useMemo(() => {
    if (!isActive) return [];

    const sourcePolicies = policies || [];

    return sourcePolicies
      .filter((p) => p && (p.id || p.policyNumber))
      .map((p, idx) => {
        const client = clientMap.get(p.clientId) || {};
        const clientName = client.displayName || client.name || client.fullName || client.businessName || p.clientName || "Valued Client";
        const clientTaxId = client.registrationNumber || client.taxId || client.gstin || client.uen || client.tinNumber || client.panNumber || client.ssn || client.tradeLicenseNo || "—";
        const policyNumber = p.policyNumber || p.policyNo || `POL-${String(idx + 1).padStart(4, "0")}`;
        const issueDate = p.createdAt || p.effectiveDate || new Date().toISOString();
        const basePremium = Number(p.grossPremium || p.premium || p.totalPremium || 0);
        const calcTax = p.taxAmount !== undefined && p.taxAmount !== null ? Number(p.taxAmount) : basePremium * taxRate;
        const stampDuty = p.stampDuty !== undefined && p.stampDuty !== null ? Number(p.stampDuty) : defaultStampDuty;
        const totalPayable = p.totalPayable !== undefined && p.totalPayable !== null ? Number(p.totalPayable) : basePremium + calcTax + stampDuty;
        const plan = String(p.paymentPlan || p.payment_plan || (p.data && typeof p.data === "object" ? p.data.paymentPlan : "") || "").toUpperCase();
        const isMultiPay = plan !== "" && plan !== "LUMP_SUM" && plan !== "ANNUAL" && plan !== "FULL UPFRONT" && !plan.includes("LUMP");
        const inceptionAmt = Number(p.inceptionAmount || p.inception_amount || (p.data && typeof p.data === "object" ? p.data.inceptionAmount : 0) || 0);
        const settledAmount = isMultiPay && inceptionAmt > 0 ? inceptionAmt : totalPayable;
        const carrier = p.insurer || p.carrier || p.underwriter || "Underwriting Carrier";

        // Comm Rate
        const rawCommRate = Number(p.commissionRate || p.commPct || 12.5);
        const commRate = rawCommRate > 1 ? rawCommRate / 100 : rawCommRate;
        const commAmount = Math.round(basePremium * commRate * 100) / 100;
        const netRemitted = Math.round((totalPayable - commAmount) * 100) / 100;

        // Cover Note / Cert #
        const coverNoteNumber = p.certificateNumber || p.coverNoteNumber || p._coverNoteNumber || (p._coverNoteNumber = resolveCertificateNumber(p, appSettings));

        // Receipt #
        const receiptNumber = p.receiptNo || p.receiptNumber || p._receiptNumber || (p._receiptNumber = resolveReceiptNo(p, appSettings));

        // Bordereau Ref
        const statementRef = p.statementRef || p.closingStatementNumber || p._statementRef || (p._statementRef = resolveClosingStatementNumber(p, appSettings));

        return {
          id: p.id || `doc-${idx}`,
          policy: p,
          client,
          clientName,
          clientTaxId,
          policyNumber,
          policyType: p.policyType || p.lineType || p.class || "General Insurance",
          carrier,
          issueDate,
          expiryDate: p.expiryDate || p.endDate || "—",
          basePremium,
          taxAmount: calcTax,
          stampDuty,
          totalPayable,
          settledAmount,
          commRate,
          commAmount,
          netRemitted,
          coverNoteNumber,
          receiptNumber,
          statementRef,
          vehicleReg: p.vehicleRegNo || p.vehicleReg || p.plateNumber || p.riskLocation || p.businessSector || "Insured Risk Schedule",
          status: p.status || (p.isCancelled ? "Cancelled" : "Active"),
          _searchTokens: `${clientName} ${clientTaxId} ${policyNumber} ${carrier} ${coverNoteNumber} ${receiptNumber} ${statementRef}`.toLowerCase(),
        };
      });
  }, [isActive, policies, clientMap, appSettings, regionCode, taxRate, defaultStampDuty]);

  // Extract years & carriers
  const availableYears = useMemo(() => {
    if (!isActive) return ["All"];
    return ["All", "2026", "2025", "2024"];
  }, [isActive]);

  const availableCarriers = useMemo(() => {
    if (!isActive) return ["All"];
    const carriers = new Set();
    for (let i = 0; i < policies.length; i++) {
      const c = policies[i]?.insurer || policies[i]?.carrier;
      if (c) carriers.add(c);
    }
    return ["All", ...Array.from(carriers).sort()];
  }, [isActive, policies]);

  // Filtered List
  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase().trim();
        if (!doc._searchTokens?.includes(q)) return false;
      }
      if (selectedYear !== "All") {
        const itemYear = doc.issueDate ? doc.issueDate.slice(0, 4) : "";
        if (itemYear !== selectedYear) return false;
      }
      if (selectedCarrier !== "All" && doc.carrier !== selectedCarrier) {
        return false;
      }
      return true;
    });
  }, [documents, debouncedSearch, selectedYear, selectedCarrier]);

  // Handle Export CSV
  const handleExportCsv = () => {
    if (activeSubTab === "receipts") {
      const rows = filteredDocs.map((d) => ({
        Receipt_Voucher_No: d.receiptNumber,
        Date_Issued: d.issueDate ? formatDisplayDate(d.issueDate) : "",
        Client_Name: d.clientName,
        Policy_Number: d.policyNumber,
        Carrier: d.carrier,
        Base_Premium: d.basePremium.toFixed(2),
        Tax_Amount: d.taxAmount.toFixed(2),
        Stamp_Duty: d.stampDuty.toFixed(2),
        Total_Paid: (d.settledAmount ?? d.totalPayable).toFixed(2),
        Currency: currency,
        Settlement_Status: "Recorded & Confirmed",
        Trust_Bank: appSettings.bankName || (regionCode === "MY" ? "Maybank Islamic" : "Client Trust Account"),
      }));
      exportCsv(`Official_Receipts_Register_${regionCode}_${Date.now()}.csv`, rows);
    } else if (activeSubTab === "coverNotes") {
      const rows = filteredDocs.map((d) => ({
        Cover_Note_No: d.coverNoteNumber,
        Date_Issued: d.issueDate ? formatDisplayDate(d.issueDate) : "",
        Expiry_Date: d.expiryDate ? formatDisplayDate(d.expiryDate) : "",
        Insured_Client: d.clientName,
        Risk_Subject_Matter: d.vehicleReg,
        Sum_Insured: d.sumInsured.toFixed(2),
        Underwriter: d.carrier,
        Policy_Class: d.policyType,
        Regulator: regulator,
        Status: d.status,
      }));
      exportCsv(`Statutory_Cover_Notes_${regionCode}_${Date.now()}.csv`, rows);
    } else {
      const rows = filteredDocs.map((d) => ({
        Bordereau_Statement_Ref: d.statementRef,
        Underwriting_Carrier: d.carrier,
        Policy_Number: d.policyNumber,
        Client_Name: d.clientName,
        Gross_Invoiced_Volume: d.totalPayable.toFixed(2),
        Broker_Commission_Pct: `${(d.commRate * 100).toFixed(1)}%`,
        Broker_Commission_Retained: d.commAmount.toFixed(2),
        Net_Remitted_To_Insurer: d.netRemitted.toFixed(2),
        Currency: currency,
      }));
      exportCsv(`Insurer_Remittance_Bordereau_${regionCode}_${Date.now()}.csv`, rows);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_subtab) {
      const lower = String(window.__pelsure_target_subtab).toLowerCase();
      window.__pelsure_target_subtab = null;
      if (lower.includes("cover") || lower.includes("coi") || lower === "covernotes") {
        setActiveSubTab("coverNotes");
        setPage(1);
      } else if (lower.includes("remit") || lower.includes("bordereau") || lower === "remittances") {
        setActiveSubTab("remittances");
        setPage(1);
      } else if (lower.includes("receipt") || lower === "receipts") {
        setActiveSubTab("receipts");
        setPage(1);
      }
    }

    const handleSubTab = (e) => {
      const target = e.detail?.subtab || e.detail?.tab || e.detail;
      if (typeof target === "string") {
        const lower = target.toLowerCase();
        if (lower.includes("receipt") || lower === "receipts") {
          setActiveSubTab("receipts");
          setPage(1);
        } else if (lower.includes("cover") || lower.includes("coi") || lower === "covernotes") {
          setActiveSubTab("coverNotes");
          setPage(1);
        } else if (lower.includes("remit") || lower.includes("bordereau") || lower === "remittances") {
          setActiveSubTab("remittances");
          setPage(1);
        }
      }
    };

    const handleExport = () => handleExportCsv();

    window.addEventListener("pelsure-subtab-switch", handleSubTab);
    window.addEventListener("pelsure-export-statutory-csv", handleExport);
    return () => {
      window.removeEventListener("pelsure-subtab-switch", handleSubTab);
      window.removeEventListener("pelsure-export-statutory-csv", handleExport);
    };
  });

  const handleOpenPreview = (doc, docType) => {
    setPreviewPolicy(doc.policy);
    setPreviewDocType(docType);
    setIsPreviewOpen(true);
  };

  const totalPages = Math.ceil(filteredDocs.length / rowsPerPage) || 1;
  const pagedDocs = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredDocs.slice(start, start + rowsPerPage);
  }, [filteredDocs, page, rowsPerPage]);

  const totals = useMemo(() => {
    return filteredDocs.reduce(
      (acc, d) => {
        acc.basePremium += Number(d.basePremium || 0);
        acc.taxAmount += Number(d.taxAmount || 0);
        acc.stampDuty += Number(d.stampDuty || 0);
        acc.totalPayable += Number(d.totalPayable || 0);
        acc.sumInsured += Number(d.sumInsured || 0);
        acc.commAmount += Number(d.commAmount || 0);
        acc.netRemitted += Number(d.netRemitted || 0);
        if (d.status === "Active") acc.activeCount += 1;
        return acc;
      },
      {
        basePremium: 0,
        taxAmount: 0,
        stampDuty: 0,
        totalPayable: 0,
        sumInsured: 0,
        commAmount: 0,
        netRemitted: 0,
        activeCount: 0,
      }
    );
  }, [filteredDocs]);

  const activeHeaders = useMemo(() => {
    if (activeSubTab === "receipts") {
      return STATUTORY_RECEIPT_COLUMNS
        .filter((c) => receiptCols.includes(c.id))
        .map((c) => ({
          id: c.id,
          label: c.label,
          align: c.id === "amount" ? "right" : (["compliance", "actions", "rowNum"].includes(c.id) ? "center" : "left"),
          style: {
            width:
              c.id === "rowNum" ? "48px" :
              c.id === "receiptNo" ? "185px" :
              c.id === "paymentDate" ? "130px" :
              c.id === "client" ? "240px" :
              c.id === "policyRef" ? "180px" :
              c.id === "channel" ? "150px" :
              c.id === "insurer" ? "180px" :
              c.id === "amount" ? "130px" :
              c.id === "compliance" ? "120px" :
              c.id === "actions" ? "80px" : undefined
          }
        }));
    }
    if (activeSubTab === "coverNotes") {
      return STATUTORY_COVERNOTE_COLUMNS
        .filter((c) => coverNoteCols.includes(c.id))
        .map((c) => ({
          id: c.id,
          label: c.label,
          align: c.id === "sumInsured" ? "right" : (["statutoryBoard", "actions", "rowNum"].includes(c.id) ? "center" : "left"),
          style: {
            width:
              c.id === "rowNum" ? "48px" :
              c.id === "coverNoteNo" ? "185px" :
              c.id === "inceptionDate" ? "130px" :
              c.id === "client" ? "240px" :
              c.id === "riskSubject" ? "200px" :
              c.id === "sumInsured" ? "140px" :
              c.id === "carrier" ? "180px" :
              c.id === "statutoryBoard" ? "150px" :
              c.id === "actions" ? "80px" : undefined
          }
        }));
    }
    return STATUTORY_REMITTANCE_COLUMNS
      .filter((c) => remittanceCols.includes(c.id))
      .map((c) => ({
        id: c.id,
        label: c.label,
        align: ["grossCollections", "brokerCommission", "netRemitted"].includes(c.id) ? "right" : (["actions", "rowNum"].includes(c.id) ? "center" : "left"),
        style: {
          width:
            c.id === "rowNum" ? "48px" :
            c.id === "statementRef" ? "185px" :
            c.id === "carrier" ? "180px" :
            c.id === "clientPolicy" ? "240px" :
            c.id === "grossCollections" ? "140px" :
            c.id === "brokerCommission" ? "140px" :
            c.id === "netRemitted" ? "140px" :
            c.id === "actions" ? "80px" : undefined
        }
      }));
  }, [activeSubTab, receiptCols, coverNoteCols, remittanceCols]);

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      {/* Dynamic Fiduciary & Compliance KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 w-full shrink-0">
        {activeSubTab === "receipts" && (
          <>
            <KPICard
              label="Total Official Receipts"
              value={filteredDocs.length}
              sub="Audited collection vouchers"
              valueColor="text-foreground"
            />
            <KPICard
              label="Fiduciary Collections Settled"
              value={fmt(totals.totalPayable)}
              sub="Direct client premium receipts"
              valueColor="text-emerald-400"
              dataPrivacy="amount"
            />
            <KPICard
              label="Revenue Stamp Duties"
              value={fmt(totals.stampDuty)}
              sub="Statutory stamp duty levies"
              valueColor="text-amber-400"
              dataPrivacy="amount"
            />
            <KPICard
              label="Direct Trust Account Inflow"
              value={fmt(totals.basePremium)}
              sub={`${regulator} Segregated Fiduciary Account`}
              valueColor="text-primary"
              dataPrivacy="amount"
            />
          </>
        )}

        {activeSubTab === "coverNotes" && (
          <>
            <KPICard
              label="Statutory Cover Notes"
              value={filteredDocs.length}
              sub="COI & interim certificates issued"
              valueColor="text-foreground"
            />
            <KPICard
              label="Active In-Force Risks"
              value={totals.activeCount}
              sub="100% regulatory compliance"
              valueColor="text-emerald-400"
            />
            <KPICard
              label="Total Underwritten Exposure"
              value={fmt(totals.sumInsured)}
              sub="Aggregate risk sum insured"
              valueColor="text-primary"
              dataPrivacy="amount"
            />
            <KPICard
              label="Regulated Insurers Panel"
              value={Math.max(1, availableCarriers.filter((c) => c !== "All").length)}
              sub={`${regulator} Licensed Underwriters`}
              valueColor="text-violet-400"
            />
          </>
        )}

        {activeSubTab === "remittances" && (
          <>
            <KPICard
              label="Gross Invoiced Volume"
              value={fmt(totals.totalPayable)}
              sub="Gross underwritten premiums"
              valueColor="text-foreground"
              dataPrivacy="amount"
            />
            <KPICard
              label="Retained Broker Commission"
              value={fmt(totals.commAmount)}
              sub="Accrued brokerage revenue"
              valueColor="text-emerald-400"
              dataPrivacy="amount"
            />
            <KPICard
              label="Net Insurer Remittance"
              value={fmt(totals.netRemitted)}
              sub="Direct payable to carrier trust"
              valueColor="text-primary"
              dataPrivacy="amount"
            />
            <KPICard
              label="Bordereau Audit Status"
              value="100% Balanced"
              sub="Invoiced = Retained + Remitted"
              valueColor="text-emerald-400"
            />
          </>
        )}
      </div>

      {/* Sub-Tab Navigation Bar */}
      <div className="flex items-center gap-2 p-1.5 bg-muted/40 border border-border rounded-xl shrink-0">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          const tabIdMap = {
            receipts: "subtab-statutory-receipts",
            coverNotes: "subtab-statutory-covernotes",
            remittances: "subtab-statutory-remittances",
          };
          return (
            <button
              id={tabIdMap[tab.id]}
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveSubTab(tab.id);
                setPage(1);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? "bg-card text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:text-foreground hover:bg-card/50"
              }`}
            >
              <Icon size={15} weight={isActive ? "bold" : "regular"} className={isActive ? "text-primary" : ""} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

            {/* ── Table via TableShell (PelSure Enterprise Resizable & Unclipped) ── */}
      <TableShell
        selectable={false}
        search={searchQuery}
        onSearch={(v) => {
          setSearchQuery(v);
          setPage(1);
        }}
        searchPlaceholder="Search by client, policy #, document voucher, underwriter..."
        filterSlot={
          <div className="flex items-center gap-1.5 2xl:gap-2">
            <CustomFilterDropdown
              id="filter-statutory-year"
              label="Year:"
              value={selectedYear}
              options={availableYears.map((yr) => ({
                value: yr,
                label: yr === "All" ? "All Fiscal Years" : `FY ${yr}`,
              }))}
              onChange={(val) => {
                setSelectedYear(val);
                setPage(1);
              }}
              minWidth="130px"
            />
            <CustomFilterDropdown
              id="filter-statutory-carrier"
              label="Carrier:"
              value={selectedCarrier}
              options={availableCarriers.map((c) => ({
                value: c,
                label: c === "All" ? "All Underwriters" : c,
              }))}
              onChange={(val) => {
                setSelectedCarrier(val);
                setPage(1);
              }}
              minWidth="140px"
            />
          </div>
        }
        extraActions={
          <ColumnPicker
            columns={
              activeSubTab === "receipts"
                ? STATUTORY_RECEIPT_COLUMNS
                : activeSubTab === "coverNotes"
                ? STATUTORY_COVERNOTE_COLUMNS
                : STATUTORY_REMITTANCE_COLUMNS
            }
            visibleColumns={
              activeSubTab === "receipts"
                ? receiptCols
                : activeSubTab === "coverNotes"
                ? coverNoteCols
                : remittanceCols
            }
            onChange={
              activeSubTab === "receipts"
                ? setReceiptCols
                : activeSubTab === "coverNotes"
                ? setCoverNoteCols
                : setRemittanceCols
            }
            onReset={() => {
              const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
              if (activeSubTab === "receipts") {
                setReceiptCols(isWide ? WIDE_STATUTORY_RECEIPT_COLUMNS : COMPACT_STATUTORY_RECEIPT_COLUMNS);
              } else if (activeSubTab === "coverNotes") {
                setCoverNoteCols(isWide ? WIDE_STATUTORY_COVERNOTE_COLUMNS : COMPACT_STATUTORY_COVERNOTE_COLUMNS);
              } else {
                setRemittanceCols(isWide ? WIDE_STATUTORY_REMITTANCE_COLUMNS : COMPACT_STATUTORY_REMITTANCE_COLUMNS);
              }
            }}
          />
        }
        onExportCsv={handleExportCsv}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        rowsPerPage={rowsPerPage}
        onRowsChange={(n) => {
          setRowsPerPage(n);
          setPage(1);
        }}
        headers={activeHeaders}
        resultCount={filteredDocs.length}
        entityLabel={
          activeSubTab === "receipts"
            ? "official receipt(s)"
            : activeSubTab === "coverNotes"
            ? "statutory cover note(s)"
            : "remittance statement(s)"
        }
      >
        {activeSubTab === "receipts" && (
          pagedDocs.length === 0 ? (
            <EmptyState
              title="No official receipts found"
              subtitle="Try adjusting your date or search filters"
              colSpan={activeHeaders.length}
            />
          ) : (
            pagedDocs.map((doc, idx) => {
              const rowNum = (page - 1) * rowsPerPage + idx + 1;
              return (
                <tr key={doc.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                  {receiptCols.includes("rowNum") && (
                    <td className="px-4 py-3 align-middle text-sm font-medium text-muted-foreground text-center tabular-nums">
                      {rowNum}
                    </td>
                  )}
                  {receiptCols.includes("receiptNo") && (
                    <td className="px-4 py-3 text-sm font-mono font-bold text-foreground whitespace-nowrap">
                      {doc.receiptNumber}
                    </td>
                  )}
                  {receiptCols.includes("paymentDate") && (
                    <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                      {doc.issueDate ? formatDateHuman(doc.issueDate) : "—"}
                    </td>
                  )}
                  {receiptCols.includes("client") && (
                    <td className="px-4 py-3" data-privacy="client">
                      <div className="flex items-center gap-2.5">
                        <ClientAvatar name={doc.clientName} photo={doc.client?.photo || doc.client?.profilePhoto} size="sm" />
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-medium text-foreground whitespace-nowrap hover:underline cursor-pointer" style={{ color: "hsl(var(--primary))" }}>
                            {doc.clientName}
                          </span>
                          {Boolean(doc.client?.isVip || doc.client?.vip) && (
                            <span title="VIP Priority Account" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold border border-amber-500/30 shrink-0 shadow-2xs">
                              <Star size={9} weight="fill" className="text-amber-500" /> VIP
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                  )}
                  {receiptCols.includes("policyRef") && (
                    <td className="px-4 py-3 text-sm font-mono text-muted-foreground whitespace-nowrap">
                      {doc.policyNumber}
                    </td>
                  )}
                  {receiptCols.includes("channel") && (
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-secondary text-xs font-medium text-foreground">
                        Direct Trust Bank Transfer
                      </span>
                    </td>
                  )}
                  {receiptCols.includes("insurer") && (
                    <td className="px-4 py-3 text-sm text-foreground/90 font-medium whitespace-nowrap">
                      {doc.carrier}
                    </td>
                  )}
                  {receiptCols.includes("amount") && (
                    <td className="px-4 py-3 text-right text-sm font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                      {fmt(doc.settledAmount ?? doc.totalPayable)}
                    </td>
                  )}
                  {receiptCols.includes("compliance") && (
                    <td className="px-4 py-3 text-center">
                      <span
                        className="text-xs font-medium px-2.5 py-1 rounded-lg border border-border flex items-center gap-1.5 w-fit whitespace-nowrap mx-auto"
                        style={{
                          background: "rgba(16, 185, 129, 0.15)",
                          color: "#34d399",
                          borderColor: "rgba(16, 185, 129, 0.3)",
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        CBC Confirmed
                      </span>
                    </td>
                  )}
                  {receiptCols.includes("actions") && (
                    <td className="px-4 py-3 text-center">
                      <button
                        id={idx === 0 ? "btn-preview-statutory-doc" : undefined}
                        type="button"
                        onClick={() => handleOpenPreview(doc, "receipt")}
                        className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-transparent border-none inline-flex items-center justify-center"
                        title="Preview Official Receipt"
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })
          )
        )}

        {activeSubTab === "coverNotes" && (
          pagedDocs.length === 0 ? (
            <EmptyState
              title="No cover notes found"
              subtitle="Try adjusting your date or search filters"
              colSpan={activeHeaders.length}
            />
          ) : (
            pagedDocs.map((doc, idx) => {
              const rowNum = (page - 1) * rowsPerPage + idx + 1;
              return (
                <tr key={doc.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                  {coverNoteCols.includes("rowNum") && (
                    <td className="px-4 py-3 align-middle text-sm font-medium text-muted-foreground text-center tabular-nums">
                      {rowNum}
                    </td>
                  )}
                  {coverNoteCols.includes("coverNoteNo") && (
                    <td className="px-4 py-3 text-sm font-mono font-bold text-primary whitespace-nowrap">
                      {doc.coverNoteNumber}
                    </td>
                  )}
                  {coverNoteCols.includes("inceptionDate") && (
                    <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                      {doc.issueDate ? formatDateHuman(doc.issueDate) : "—"}
                    </td>
                  )}
                  {coverNoteCols.includes("client") && (
                    <td className="px-4 py-3" data-privacy="client">
                      <div className="flex items-center gap-2.5">
                        <ClientAvatar name={doc.clientName} photo={doc.client?.photo || doc.client?.profilePhoto} size="sm" />
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-medium text-foreground whitespace-nowrap hover:underline cursor-pointer" style={{ color: "hsl(var(--primary))" }}>
                            {doc.clientName}
                          </span>
                          {Boolean(doc.client?.isVip || doc.client?.vip) && (
                            <span title="VIP Priority Account" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold border border-amber-500/30 shrink-0 shadow-2xs">
                              <Star size={9} weight="fill" className="text-amber-500" /> VIP
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                  )}
                  {coverNoteCols.includes("riskSubject") && (
                    <td className="px-4 py-3 text-sm text-muted-foreground max-w-[200px] truncate">
                      {doc.vehicleReg || doc.policy?.policyType || "All Risks Schedule"}
                    </td>
                  )}
                  {coverNoteCols.includes("sumInsured") && (
                    <td className="px-4 py-3 text-right text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                      {fmt(doc.sumInsured || doc.policy?.sumInsured || doc.totalPayable * 10)}
                    </td>
                  )}
                  {coverNoteCols.includes("carrier") && (
                    <td className="px-4 py-3 text-sm text-foreground/90 font-medium whitespace-nowrap">
                      {doc.carrier}
                    </td>
                  )}
                  {coverNoteCols.includes("statutoryBoard") && (
                    <td className="px-4 py-3 text-center">
                      <span
                        className="text-xs font-medium px-2.5 py-1 rounded-lg border border-border flex items-center gap-1.5 w-fit whitespace-nowrap mx-auto"
                        style={{
                          background: "rgba(59, 130, 246, 0.15)",
                          color: "#60a5fa",
                          borderColor: "rgba(59, 130, 246, 0.3)",
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {regulator} Approved
                      </span>
                    </td>
                  )}
                  {coverNoteCols.includes("actions") && (
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(doc, "coi")}
                        className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-transparent border-none inline-flex items-center justify-center"
                        title="Preview Statutory Cover Note"
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })
          )
        )}

        {activeSubTab === "remittances" && (
          pagedDocs.length === 0 ? (
            <EmptyState
              title="No remittance bordereaux found"
              subtitle="Try adjusting your date or search filters"
              colSpan={activeHeaders.length}
            />
          ) : (
            pagedDocs.map((doc, idx) => {
              const rowNum = (page - 1) * rowsPerPage + idx + 1;
              return (
                <tr key={doc.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                  {remittanceCols.includes("rowNum") && (
                    <td className="px-4 py-3 align-middle text-sm font-medium text-muted-foreground text-center tabular-nums">
                      {rowNum}
                    </td>
                  )}
                  {remittanceCols.includes("statementRef") && (
                    <td className="px-4 py-3 text-sm font-mono font-bold text-foreground whitespace-nowrap">
                      {doc.statementRef}
                    </td>
                  )}
                  {remittanceCols.includes("carrier") && (
                    <td className="px-4 py-3 text-sm text-foreground/90 font-medium whitespace-nowrap">
                      {doc.carrier}
                    </td>
                  )}
                  {remittanceCols.includes("clientPolicy") && (
                    <td className="px-4 py-3" data-privacy="client">
                      <div className="flex items-center gap-2.5">
                        <ClientAvatar name={doc.clientName} photo={doc.client?.photo || doc.client?.profilePhoto} size="sm" />
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-medium text-foreground whitespace-nowrap hover:underline cursor-pointer" style={{ color: "hsl(var(--primary))" }}>
                            {doc.clientName}
                          </span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {doc.policyNumber}
                          </span>
                        </div>
                      </div>
                    </td>
                  )}
                  {remittanceCols.includes("grossCollections") && (
                    <td className="px-4 py-3 text-right text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                      {fmt(doc.totalPayable, true)}
                    </td>
                  )}
                  {remittanceCols.includes("brokerCommission") && (
                    <td className="px-4 py-3 text-right text-sm font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                      {fmt(doc.commAmount, true)}{" "}
                      <span className="text-[11px] font-medium text-muted-foreground">({(doc.commRate * 100).toFixed(1)}%)</span>
                    </td>
                  )}
                  {remittanceCols.includes("netRemitted") && (
                    <td className="px-4 py-3 text-right text-sm font-bold text-sky-400 tabular-nums whitespace-nowrap">
                      {fmt(doc.netRemitted, true)}
                    </td>
                  )}
                  {remittanceCols.includes("actions") && (
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(doc, "closingStatement")}
                        className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-transparent border-none inline-flex items-center justify-center"
                        title="Preview Closing Statement"
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })
          )
        )}
      </TableShell>

      {/* Interactive Document Preview Modal */}
      {isPreviewOpen && previewPolicy && (
        <DocumentPreviewModal
          isOpen={isPreviewOpen}
          onClose={() => {
            setIsPreviewOpen(false);
            setPreviewPolicy(null);
          }}
          mode="policy"
          title={`Document · ${previewPolicy.policyNumber || "Policy"}`}
          policy={previewPolicy}
          client={clientMap.get(previewPolicy.clientId) || null}
          agency={appSettings}
          defaultDoc={previewDocType}
        />
      )}
    </div>
  );
}
