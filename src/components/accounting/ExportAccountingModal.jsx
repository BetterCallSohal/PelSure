// src/components/accounting/ExportAccountingModal.jsx — PelSure
import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  X,
  FileCsv,
  DownloadSimple,
  CheckCircle,
  WarningCircle,
  CalendarBlank,
  Bank,
  Buildings,
  ShieldCheck,
  Funnel,
  CaretDown,
  Check,
  Table,
  Code,
  Globe,
} from "@phosphor-icons/react";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../SettingsContext";
import useAppStore from "../../store/useAppStore";
import { REGION_PRESETS } from "../../config/regionPresets";
import {
  formatXeroManualJournals,
  formatQuickBooksJournals,
  formatTallyJournals,
  formatAuditGlCsv,
  resolveHumanReference,
} from "../../utils/accountingExport.js";

// Real Chart of Accounts & Bank Account mapping for high-definition review
const COA_REAL_NAMES = {
  "1010": "Client Trust Bank Account (Fiduciary Escrow)",
  "1020": "Broker Operating Bank Account (Working Capital)",
  "1200": "Accounts Receivable (Client Premiums)",
  "2010": "Underwriter / Insurer Payable (Net Premium)",
  "2020": "Statutory Tax Payable (SST / GST / IPT)",
  "4010": "Brokerage Commission Revenue (Earned Income)",
  "5010": "Bank Charges & Gateway Fees",
};

// All available external accounting software formats
const ALL_FORMATS = [
  {
    id: "xero",
    name: "Xero Manual Journal",
    badge: "Official CSV",
    desc: "Pre-formatted for Xero Accounting with signed Dr/Cr amounts and statutory tax mapping.",
    regions: ["MY", "SG", "UK", "US", "AU", "NZ", "GLOBAL"],
    icon: Bank,
  },
  {
    id: "qbo",
    name: "QuickBooks Online",
    badge: "QBO General Journal",
    desc: "Intuit QuickBooks standard format with explicit Debit/Credit columns and entity allocation.",
    regions: ["MY", "SG", "US", "UK", "IN", "GLOBAL"],
    icon: Buildings,
  },
  {
    id: "tally",
    name: "Tally Prime",
    badge: "Journal Voucher",
    desc: "Standard accounting vouchers for Tally Prime with Dr/Cr allocation and Bill References.",
    regions: ["IN", "AE", "SA", "GCC"],
    icon: ShieldCheck,
  },
  {
    id: "audit",
    name: "Master GL Audit Trail",
    badge: "Auditor Master",
    desc: "Complete double-entry transaction journal with complete metadata for regulatory audit.",
    regions: ["MY", "SG", "IN", "UK", "US", "GLOBAL"],
    icon: FileCsv,
  },
];

export default function ExportAccountingModal({
  isOpen,
  onClose = () => {},
  journalEntries = [],
  clients = [],
  policies = [],
}) {
  const { fmt } = useCurrency();
  const settingsCtx = useSettings();
  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__) : null) || {};

  const regionCode = String(appSettings?.regionPreset?.code || appSettings?.regionCode || appSettings?.countryCode || "MY").toUpperCase();
  const regionPreset = REGION_PRESETS[regionCode] || REGION_PRESETS["MY"];

  // Country-specific date format settings
  const isDmy = !["US"].includes(regionCode);
  const countryDateLabel = isDmy ? "DD/MM/YYYY" : "MM/DD/YYYY";

  // Filter formats according to active region
  const [showAllGlobalFormats, setShowAllGlobalFormats] = useState(false);
  const availableFormats = useMemo(() => {
    if (showAllGlobalFormats) return ALL_FORMATS;
    const filtered = ALL_FORMATS.filter((f) => f.regions.includes(regionCode));
    return filtered.length > 0 ? filtered : ALL_FORMATS.filter((f) => f.regions.includes("GLOBAL"));
  }, [regionCode, showAllGlobalFormats]);

  // Default format based on active country
  const defaultFormatId = useMemo(() => {
    if (regionCode === "IN") return "tally";
    if (regionCode === "US") return "qbo";
    return "xero";
  }, [regionCode]);

  const [selectedFormat, setSelectedFormat] = useState(defaultFormatId);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Download confirmation feedback state
  const [downloadStatus, setDownloadStatus] = useState(null);
  const [isDownloading, setIsDownloading] = useState(false);

  // Sync selected format when region changes
  useEffect(() => {
    setSelectedFormat(defaultFormatId);
    setDownloadStatus(null);
  }, [defaultFormatId]);

  // Outside-click listener for custom dropdown
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isDropdownOpen]);

  // View mode for preview: 'table' (rich real-values) or 'csv' (raw text)
  const [previewViewMode, setPreviewViewMode] = useState("table");

  // Date filters
  const [dateFilter, setDateFilter] = useState("all"); // 'all' | 'this_month' | 'last_month' | 'custom'
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  // Map clients by ID for entity lookups
  const clientMap = useMemo(() => {
    const map = new Map();
    (clients || []).forEach((c) => {
      if (c && c.id) map.set(String(c.id), c);
    });
    return map;
  }, [clients]);

  // Map policies by ID and Policy Number for clean reference lookups
  const policyMap = useMemo(() => {
    const map = new Map();
    (policies || []).forEach((p) => {
      if (p) {
        if (p.id) map.set(String(p.id), p);
        const pNum = p.policyNumber || p.policyNo;
        if (pNum) map.set(String(pNum), p);
      }
    });
    return map;
  }, [policies]);

  // Safe date parser supporting both DD/MM/YYYY and YYYY-MM-DD
  const parseSafeCustomDate = (valStr) => {
    if (!valStr) return null;
    const s = String(valStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const d = new Date(s);
      return isNaN(d.getTime()) ? null : d;
    }
    const parts = s.split(/[\/\-.]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        const d = new Date(`${parts[0]}-${parts[1]}-${parts[2]}`);
        return isNaN(d.getTime()) ? null : d;
      }
      if (isDmy) {
        // DD/MM/YYYY
        const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        return isNaN(d.getTime()) ? null : d;
      } else {
        // MM/DD/YYYY
        const d = new Date(`${parts[2]}-${parts[0]}-${parts[1]}`);
        return isNaN(d.getTime()) ? null : d;
      }
    }
    const fallback = new Date(s);
    return isNaN(fallback.getTime()) ? null : fallback;
  };

  // Filter journal entries by date
  const filteredEntries = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const startFilterDate = customStartDate ? parseSafeCustomDate(customStartDate) : null;
    const endFilterDate = customEndDate ? parseSafeCustomDate(customEndDate) : null;
    if (endFilterDate) {
      endFilterDate.setHours(23, 59, 59, 999);
    }

    return (journalEntries || []).filter((j) => {
      if (!j.entryDate && !j.createdAt) return true;
      const d = new Date(j.entryDate || j.createdAt);
      if (isNaN(d.getTime())) return true;

      if (dateFilter === "this_month") {
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
      }
      if (dateFilter === "last_month") {
        const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
        const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
        return d.getFullYear() === lastMonthYear && d.getMonth() === lastMonth;
      }
      if (dateFilter === "custom") {
        if (startFilterDate && d < startFilterDate) return false;
        if (endFilterDate && d > endFilterDate) return false;
      }
      return true;
    });
  }, [journalEntries, dateFilter, customStartDate, customEndDate, isDmy]);

  // Financial Parity Audit
  const stats = useMemo(() => {
    let totalDr = 0;
    let totalCr = 0;
    let lineCount = 0;

    filteredEntries.forEach((entry) => {
      (entry.items || []).forEach((item) => {
        totalDr += Number(item.debit || 0);
        totalCr += Number(item.credit || 0);
        lineCount += 1;
      });
    });

    const isBalanced = Math.abs(totalDr - totalCr) < 0.01;
    return {
      entriesCount: filteredEntries.length,
      lineCount,
      totalDr: Math.round(totalDr * 100) / 100,
      totalCr: Math.round(totalCr * 100) / 100,
      isBalanced,
    };
  }, [filteredEntries]);

  // Generate CSV text
  const csvContent = useMemo(() => {
    if (selectedFormat === "xero") {
      return formatXeroManualJournals(filteredEntries, regionPreset, clientMap, policyMap);
    }
    if (selectedFormat === "qbo") {
      return formatQuickBooksJournals(filteredEntries, regionPreset, clientMap, policyMap);
    }
    if (selectedFormat === "tally") {
      return formatTallyJournals(filteredEntries, policyMap, clientMap);
    }
    return formatAuditGlCsv(filteredEntries, regionPreset, clientMap, policyMap);
  }, [selectedFormat, filteredEntries, regionPreset, clientMap, policyMap]);

  // Format date for display in the country's format
  const formatDisplayDate = (dateVal) => {
    if (!dateVal) return "—";
    const s = String(dateVal).trim();
    const d = new Date(s.includes("T") ? s : `${s}T00:00:00`);
    if (isNaN(d.getTime())) return s;
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return isDmy ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
  };

  // Rich real-values data rows for interactive preview table
  const richPreviewRows = useMemo(() => {
    const rows = [];
    filteredEntries.forEach((journal) => {
      const entryNo = journal.entryNumber || `JRN-${String(journal.id).slice(-6)}`;
      const dateFormatted = formatDisplayDate(journal.entryDate || journal.createdAt);
      const narration = (journal.description || `Journal Entry ${entryNo}`).trim();
      
      // Clean Policy Number, Carrier Underwriter Policy, and Client Name resolution
      const {
        policyNo,
        carrierPolicyNo,
        coverNoteNo,
        legalPolicyNo,
        insurerName,
        clientName,
      } = resolveHumanReference(journal, clientMap, policyMap);

      (journal.items || []).forEach((item) => {
        const debit = Number(item.debit || 0);
        const credit = Number(item.credit || 0);
        if (debit <= 0 && credit <= 0) return;

        const code = String(item.accountCode || "1010");
        const bankName = item.accountName || COA_REAL_NAMES[code] || `Account ${code}`;
        const lineDesc = item.description && item.description !== narration
          ? item.description
          : narration;

        // Xero signed amount: +Dr, -Cr
        const signedAmount = debit > 0 ? debit : -credit;

        // Statutory tax classification
        const taxCode = (code === "2020")
          ? (regionPreset?.code === "MY" ? "SST 8%" : regionPreset?.code === "SG" ? "GST 9%" : regionPreset?.code === "IN" ? "GST 18%" : regionPreset?.code === "UK" ? "IPT 12%" : "Taxable")
          : (regionPreset?.code === "MY" ? "Tax Exempt (0%)" : regionPreset?.code === "SG" ? "Zero Rated" : regionPreset?.code === "UK" ? "No VAT" : "Tax Exempt");

        rows.push({
          id: `${journal.id}-${item.id || Math.random()}`,
          entryNo,
          dateFormatted,
          code,
          bankName,
          lineDesc,
          debit,
          credit,
          signedAmount,
          taxCode,
          refId: policyNo,
          carrierPolicyNo,
          coverNoteNo,
          legalPolicyNo,
          insurerName,
          clientName,
          referenceType: journal.referenceType,
        });
      });
    });
    return rows;
  }, [filteredEntries, regionPreset, clientMap, policyMap, isDmy]);

  // Current selected format metadata
  const currentFormatMeta = useMemo(() => {
    return ALL_FORMATS.find((f) => f.id === selectedFormat) || ALL_FORMATS[0];
  }, [selectedFormat]);

  // Download Trigger with real-time visual confirmation
  const handleDownload = () => {
    setIsDownloading(true);
    try {
      const timestamp = new Date().toISOString().split("T")[0];
      const filename = `${selectedFormat.toUpperCase()}_General_Ledger_${regionCode}_${timestamp}.csv`;

      const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      setDownloadStatus({
        filename,
        time: timeStr,
        count: filteredEntries.length,
      });

      useAppStore.getState?.().showNotification?.(
        `Downloaded ${filename} successfully (${filteredEntries.length} vouchers). Saved to your Downloads folder.`,
        "success"
      );
    } catch (err) {
      console.error("[ExportAccountingModal] Download failed:", err);
      useAppStore.getState?.().showNotification?.("Failed to generate download file.", "error");
    } finally {
      setIsDownloading(false);
    }
  };

  if (!isOpen) return null;

  const ActiveIcon = currentFormatMeta.icon;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 sm:p-5 animate-in fade-in duration-150">
      <div
        className="relative w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl border border-border/80 bg-[#121b2b] text-foreground shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-border/70 bg-[#151f32] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
              <FileCsv size={20} weight="bold" className="text-white" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span>Export to External Accounting</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 font-semibold font-mono">
                  {regionPreset.code} GAAP / IFRS
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Generate regulation-compliant journal import files tailored to {regionPreset.name || regionCode} statutory requirements
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-muted/60 transition-colors cursor-pointer border-none bg-transparent"
            title="Close"
          >
            <X size={18} className="text-white" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* Top Control Bar: Format Dropdown + Filters + Parity Badge */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#162136] border border-border/70">
            {/* Left: Region-Aware Accounting System Dropdown */}
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Bank size={14} weight="bold" className="text-white" />
                <span>Format:</span>
              </span>

              {/* Custom floating popover select menu */}
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  className="flex items-center gap-2 h-9 px-3.5 rounded-lg bg-[#101827] border border-border/80 hover:border-violet-500/60 text-xs font-bold text-white transition-all cursor-pointer shadow-xs min-w-[220px] justify-between"
                >
                  <div className="flex items-center gap-2">
                    <ActiveIcon size={15} weight="bold" className="text-white" />
                    <span>{currentFormatMeta.name}</span>
                  </div>
                  <CaretDown size={14} weight="bold" className="text-white shrink-0 ml-1.5" />
                </button>

                {isDropdownOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-80 rounded-xl bg-[#131b2e] border border-border/80 shadow-2xl p-1.5 z-[120] animate-in fade-in-50 zoom-in-95">
                    <div className="px-2.5 py-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider border-b border-border/40 mb-1 flex items-center justify-between">
                      <span>Available for {regionPreset.name || regionCode}</span>
                      <span className="font-mono text-[9px] bg-violet-500/15 text-violet-300 px-1 rounded">
                        {availableFormats.length} Formats
                      </span>
                    </div>

                    <div className="space-y-0.5 max-h-60 overflow-y-auto">
                      {availableFormats.map((fmt) => {
                        const ItemIcon = fmt.icon;
                        const isSelected = selectedFormat === fmt.id;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => {
                              setSelectedFormat(fmt.id);
                              setIsDropdownOpen(false);
                            }}
                            className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer border-none ${
                              isSelected
                                ? "bg-violet-600/20 text-white font-bold"
                                : "hover:bg-muted/40 text-slate-200"
                            }`}
                          >
                            <div className="p-1.5 rounded-md bg-white/10 shrink-0 mt-0.5">
                              <ItemIcon size={14} weight="bold" className="text-white" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-white truncate">{fmt.name}</span>
                                <span className="text-[9px] font-mono px-1 rounded bg-muted/60 text-muted-foreground">
                                  {fmt.badge}
                                </span>
                              </div>
                              <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                                {fmt.desc}
                              </p>
                            </div>
                            {isSelected && (
                              <Check size={14} weight="bold" className="text-violet-400 shrink-0 mt-1" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Regional / Global toggle */}
                    <div className="pt-1.5 mt-1 border-t border-border/40">
                      <button
                        type="button"
                        onClick={() => setShowAllGlobalFormats((v) => !v)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-[11px] text-muted-foreground hover:text-white hover:bg-muted/30 transition-colors cursor-pointer border-none bg-transparent"
                      >
                        <span className="flex items-center gap-1.5">
                          <Globe size={13} className="text-white" />
                          <span>{showAllGlobalFormats ? "Show only active region" : "Show all global formats (Tally, etc.)"}</span>
                        </span>
                        <span className="text-[10px] font-mono text-violet-300">
                          {showAllGlobalFormats ? "Filtered" : "All"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Scope / Date Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-white/80 flex items-center gap-1 font-medium">
                <Funnel size={13} className="text-white" /> Scope:
              </span>
              <div className="flex items-center gap-1 bg-[#101827] border border-border/70 p-0.5 rounded-lg text-xs">
                {[
                  { id: "all", label: "All Records" },
                  { id: "this_month", label: "This Month" },
                  { id: "last_month", label: "Last Month" },
                  { id: "custom", label: "Custom Range" },
                ].map((df) => (
                  <button
                    key={df.id}
                    type="button"
                    onClick={() => setDateFilter(df.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer border-none ${
                      dateFilter === df.id
                        ? "bg-violet-600 text-white font-semibold shadow-2xs"
                        : "text-muted-foreground hover:text-white bg-transparent"
                    }`}
                  >
                    {df.label}
                  </button>
                ))}
              </div>

              {/* Localized Country Custom Date Range */}
              {dateFilter === "custom" && (
                <div className="flex items-center gap-1.5 text-xs text-white/90">
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      placeholder={`From (${countryDateLabel})`}
                      title={`Format: ${countryDateLabel}`}
                      className="bg-[#101827] border border-border/70 rounded-md pl-2 pr-7 py-1 text-xs text-white placeholder:text-muted-foreground/60 w-32 focus:border-violet-500 outline-none"
                    />
                    <CalendarBlank size={13} className="text-white absolute right-2 pointer-events-none opacity-80" />
                  </div>
                  <span className="text-muted-foreground">to</span>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      placeholder={`To (${countryDateLabel})`}
                      title={`Format: ${countryDateLabel}`}
                      className="bg-[#101827] border border-border/70 rounded-md pl-2 pr-7 py-1 text-xs text-white placeholder:text-muted-foreground/60 w-32 focus:border-violet-500 outline-none"
                    />
                    <CalendarBlank size={13} className="text-white absolute right-2 pointer-events-none opacity-80" />
                  </div>
                </div>
              )}
            </div>

            {/* Parity Badge */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="text-muted-foreground">Debits:</span>
                <span className="font-bold text-emerald-400">{fmt(stats.totalDr)}</span>
                <span className="text-muted-foreground">|</span>
                <span className="text-muted-foreground">Credits:</span>
                <span className="font-bold text-sky-400">{fmt(stats.totalCr)}</span>
              </div>

              {stats.isBalanced ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-bold shadow-2xs">
                  <CheckCircle size={14} weight="fill" className="text-emerald-400" />
                  <span>100% Balanced Parity</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-destructive/15 text-destructive border border-destructive/30 text-xs font-bold shadow-2xs">
                  <WarningCircle size={14} weight="fill" className="text-destructive" />
                  <span>Dr / Cr Mismatch</span>
                </span>
              )}
            </div>
          </div>

          {/* Table Toolbar: View Toggle & Row Stats */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[#101827] border border-border/70">
                <button
                  type="button"
                  onClick={() => setPreviewViewMode("table")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer border-none ${
                    previewViewMode === "table"
                      ? "bg-violet-600 text-white shadow-2xs"
                      : "text-muted-foreground hover:text-white bg-transparent"
                  }`}
                >
                  <Table size={13} weight="bold" className="text-white" />
                  <span>Real-Values Table</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewMode("csv")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer border-none ${
                    previewViewMode === "csv"
                      ? "bg-violet-600 text-white shadow-2xs"
                      : "text-muted-foreground hover:text-white bg-transparent"
                  }`}
                >
                  <Code size={13} weight="bold" className="text-white" />
                  <span>Raw CSV Output</span>
                </button>
              </div>

              <span className="text-xs text-muted-foreground">
                Showing {richPreviewRows.length} allocation rows ({stats.entriesCount} vouchers)
              </span>
            </div>

            <span className="text-[11px] font-mono text-muted-foreground bg-white/5 px-2 py-0.5 rounded border border-border/40">
              Tax Tag: <strong className="text-violet-300">{regionPreset.code} ({regionPreset.taxName} {regionPreset.taxRate}%)</strong>
            </span>
          </div>

          {/* View Mode 1: High-Definition Table Preview with Real Values & Bank Names */}
          {previewViewMode === "table" ? (
            <div className="overflow-x-auto rounded-xl border border-border/70 bg-[#0f1728] max-h-[50vh] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[1040px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[#152033] border-b border-border/70 text-[11px] font-bold text-white uppercase tracking-wider shadow-xs">
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Voucher No</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Date ({countryDateLabel})</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Account Code</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Bank / Ledger Name</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Line Description</th>
                    {selectedFormat === "xero" ? (
                      <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Xero Amount (Dr/Cr)</th>
                    ) : (
                      <>
                        <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Debit</th>
                        <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Credit</th>
                      </>
                    )}
                    <th className="px-3 py-2.5 whitespace-nowrap">Statutory Tax</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap min-w-[280px]">Legal Policy / Broker Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30 text-[11px]">
                  {richPreviewRows.length === 0 ? (
                    <tr>
                      <td colSpan={selectedFormat === "xero" ? 8 : 9} className="py-12 text-center text-muted-foreground font-sans">
                        No journal entries found for the selected scope ({dateFilter})
                      </td>
                    </tr>
                  ) : (
                    richPreviewRows.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/15 transition-colors">
                        <td className="px-3.5 py-2 font-mono font-bold text-violet-300 whitespace-nowrap">
                          {row.entryNo}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-300 whitespace-nowrap">
                          {row.dateFormatted}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                            row.code === "1010" ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" :
                            row.code === "1020" ? "bg-sky-500/15 text-sky-300 border-sky-500/30" :
                            row.code === "1200" ? "bg-amber-500/15 text-amber-300 border-amber-500/30" :
                            "bg-violet-500/15 text-violet-300 border-violet-500/30"
                          }`}>
                            {row.code}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 text-white font-semibold whitespace-nowrap">
                          {row.bankName}
                        </td>
                        <td className="px-3.5 py-2 text-slate-300 max-w-xs truncate" title={row.lineDesc}>
                          {row.lineDesc}
                        </td>
                        {selectedFormat === "xero" ? (
                          <td className="px-3.5 py-2 text-right font-mono font-bold whitespace-nowrap">
                            {row.signedAmount > 0 ? (
                              <span className="text-emerald-400">
                                +{fmt(row.signedAmount)} <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 ml-1">DR</span>
                              </span>
                            ) : (
                              <span className="text-amber-400">
                                {fmt(row.signedAmount)} <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 ml-1">CR</span>
                              </span>
                            )}
                          </td>
                        ) : (
                          <>
                            <td className="px-3.5 py-2 text-right font-mono text-emerald-400 font-bold whitespace-nowrap">
                              {row.debit > 0 ? fmt(row.debit) : "—"}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono text-sky-400 font-bold whitespace-nowrap">
                              {row.credit > 0 ? fmt(row.credit) : "—"}
                            </td>
                          </>
                        )}
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 border border-border/50 text-slate-300">
                            {row.taxCode}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 whitespace-nowrap min-w-[280px]">
                          <div className="flex flex-col gap-0.5">
                            {row.carrierPolicyNo ? (
                              <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-cyan-300">
                                <span>{row.carrierPolicyNo}</span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-500/30 text-cyan-200 uppercase font-sans font-semibold tracking-wide whitespace-nowrap">Underwriter Contract</span>
                              </div>
                            ) : row.coverNoteNo ? (
                              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-amber-300">
                                <span>{row.coverNoteNo}</span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-200 uppercase font-sans font-semibold tracking-wide whitespace-nowrap">Cover Note</span>
                              </div>
                            ) : (
                              <div className="font-mono text-[11px] text-slate-300 font-medium">
                                {row.refId !== "—" ? row.refId : "Pending Issuance"}
                              </div>
                            )}
                            <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 font-sans">
                              {row.refId && row.refId !== "—" && (
                                <span className="font-mono text-slate-400 font-medium">Ref: {row.refId}</span>
                              )}
                              {row.insurerName && row.insurerName !== "Underwriting Carrier" && (
                                <>
                                  <span className="text-border">·</span>
                                  <span className="text-slate-300 font-medium truncate max-w-[150px]" title={row.insurerName}>{row.insurerName}</span>
                                </>
                              )}
                              {row.clientName && row.clientName !== "Valued Client" && row.clientName !== "Underwriting Client" && (
                                <>
                                  <span className="text-border">·</span>
                                  <span className="text-slate-400 truncate max-w-[150px]" title={row.clientName}>{row.clientName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            /* View Mode 2: Raw CSV Output Monospace Box */
            <div className="rounded-xl border border-border/70 bg-[#0a0f1d] p-4 max-h-[50vh] overflow-y-auto">
              <pre className="font-mono text-[11px] text-slate-300 leading-relaxed whitespace-pre overflow-x-auto">
                {csvContent || "No CSV content generated"}
              </pre>
            </div>
          )}
        </div>

        {/* Download Success Confirmation Banner */}
        {downloadStatus && (
          <div className="mx-5 sm:mx-6 mb-3 flex items-center justify-between p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs animate-in fade-in slide-in-from-bottom-2 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                <CheckCircle size={18} weight="fill" className="text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">File Downloaded Successfully!</span>
                  <span className="font-mono text-[11px] bg-emerald-500/25 px-1.5 py-0.5 rounded text-emerald-200">
                    {downloadStatus.filename}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-300/80 mt-0.5">
                  Saved to your computer's <strong>Downloads</strong> folder · Ready to upload directly into <strong>{currentFormatMeta.name}</strong>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-emerald-400/80 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                {downloadStatus.time}
              </span>
              <button
                type="button"
                onClick={() => setDownloadStatus(null)}
                className="text-emerald-400/60 hover:text-white p-1 rounded hover:bg-emerald-500/20 transition-colors cursor-pointer border-none bg-transparent"
                title="Dismiss"
              >
                <X size={13} className="text-white" />
              </button>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-border/70 bg-[#151f32] shrink-0">
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <span>Ready for import into:</span>
            <strong className="text-white bg-white/10 px-2 py-0.5 rounded text-xs">
              {currentFormatMeta.name}
            </strong>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-8.5 px-4 rounded-lg border border-border/80 bg-background/80 hover:bg-muted text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={filteredEntries.length === 0 || isDownloading}
              className={`flex items-center gap-2 h-8.5 px-5 rounded-lg text-white text-xs font-bold transition-all cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                downloadStatus
                  ? "bg-emerald-600 hover:bg-emerald-500 ring-2 ring-emerald-400/50"
                  : "bg-violet-600 hover:bg-violet-500"
              }`}
            >
              {downloadStatus ? (
                <>
                  <CheckCircle size={15} weight="fill" className="text-white" />
                  <span>Downloaded! (Click to Re-download)</span>
                </>
              ) : isDownloading ? (
                <span>Generating CSV...</span>
              ) : (
                <>
                  <DownloadSimple size={15} weight="bold" className="text-white" />
                  <span>Download {currentFormatMeta.badge}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
