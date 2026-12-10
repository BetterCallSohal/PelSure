import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  FileText,
  CalendarBlank,
  CaretDown,
  Check,
  Export,
  MagnifyingGlass,
  Printer,
  ShieldCheck,
  Buildings,
  Receipt,
  FilePdf,
  Star,
  Eye,
} from "@phosphor-icons/react";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../SettingsContext";
import { REGION_PRESETS } from "../../config/regionPresets";
import { exportCsv } from "../../utils/exportCsv.js";
import { formatDateHuman, formatDisplayDate } from "../../utils/formatDate.js";
import { resolveDebitNoteNumber } from "../../utils/documentStudio.js";
import DocumentPreviewModal from "../documents/DocumentPreviewModal.jsx";
import { KPICard, Pagination, ClientAvatar, RowsSelect, ColumnPicker, TableShell, EmptyState } from "../ui/TableUI";
import useDebounce from "../../hooks/useDebounce";

export const TAX_INVOICE_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "invoiceNo", label: "Tax Invoice #" },
  { id: "date", label: "Date" },
  { id: "client", label: "Client & Tax ID" },
  { id: "policyRef", label: "Policy Ref" },
  { id: "underwriter", label: "Underwriter" },
  { id: "basePremium", label: "Base Premium" },
  { id: "taxAmount", label: "Tax Amount" },
  { id: "stampDuty", label: "Stamp Duty" },
  { id: "totalInvoiced", label: "Total Invoiced" },
  { id: "status", label: "Status" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_TAX_INVOICE_COLUMNS = [
  "rowNum",
  "invoiceNo",
  "client",
  "policyRef",
  "totalInvoiced",
  "status",
  "actions",
];

export const WIDE_TAX_INVOICE_COLUMNS = [
  "rowNum",
  "invoiceNo",
  "date",
  "client",
  "policyRef",
  "underwriter",
  "basePremium",
  "taxAmount",
  "stampDuty",
  "totalInvoiced",
  "status",
  "actions",
];

// ─── Custom Floating Popover Select (PelSure Design System - Portal Unclipped) ───
function CustomFilterDropdown({ id, label, value, options, onChange, minWidth }) {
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
    typeof opt === "string" ? { value: opt, label: opt, compactLabel: opt } : opt
  );
  const current = normalized.find((o) => String(o.value) === String(value)) || normalized[0];

  return (
    <div id={id} className="relative shrink-0" style={minWidth ? { minWidth } : undefined}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        className="flex items-center justify-between gap-1.5 px-2.5 h-8.5 bg-background border border-border rounded-lg text-xs font-medium text-foreground cursor-pointer hover:border-primary/60 transition-colors outline-none shadow-xs whitespace-nowrap"
      >
        <div className="flex items-center gap-1 min-w-0">
          {label && <span className="text-[11px] text-muted-foreground font-semibold shrink-0">{label}</span>}
          <span className="truncate max-w-[100px]">{current?.compactLabel || current?.label || value}</span>
        </div>
        <CaretDown
          size={12}
          className="text-muted-foreground shrink-0 transition-transform duration-200 ml-0.5"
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

export default function TaxInvoiceRegister({ isActive = true, policies = [], clients = [] }) {
  const { fmt, currency } = useCurrency();
  const settingsCtx = useSettings();
  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__) : null) || {};

  const regionCode = String(appSettings?.regionPreset?.code || appSettings?.regionCode || appSettings?.countryCode || "MY").toUpperCase();
  const regionPreset = REGION_PRESETS[regionCode] || REGION_PRESETS["MY"];

  const taxLabel = appSettings.taxLabel || regionPreset.taxLabel || "Tax";
  const taxRate = Number(appSettings.taxRate ?? regionPreset.taxRate ?? 0.08);
  const taxAuthority = appSettings.taxAuthority || regionPreset.taxAuthority || "Tax Authority";
  const defaultStampDuty = Number(regionPreset.stampDuty ?? (regionCode === "MY" ? 10.0 : regionCode === "IN" ? 20.0 : 0.0));

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [selectedYear, setSelectedYear] = useState("All");
  const [selectedQuarter, setSelectedQuarter] = useState("All");
  const [selectedCarrier, setSelectedCarrier] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_tax_invoices_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_TAX_INVOICE_COLUMNS : COMPACT_TAX_INVOICE_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    setVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_tax_invoices_visible_cols", JSON.stringify(nextCols));
    } catch (_) {}
  };

  // Document Preview Modal State
  const [previewPolicy, setPreviewPolicy] = useState(null);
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

  // Build Tax Invoices from Policies & Transactions
  const taxInvoices = useMemo(() => {
    if (!isActive) return [];

    const sourcePolicies = policies || [];

    return sourcePolicies
      .filter((p) => p && (p.id || p.policyNumber))
      .map((p, idx) => {
        const client = clientMap.get(p.clientId) || {};
        const clientName = client.displayName || client.name || client.fullName || client.businessName || p.clientName || "Valued Client";
        const clientTaxId =
          client.registrationNumber ||
          client.taxId ||
          client.idNumber ||
          client.nric ||
          client.businessRegNo ||
          client.ssm ||
          client.gstin ||
          client.uen ||
          client.tinNumber ||
          client.panNumber ||
          client.ssn ||
          client.tradeLicenseNo ||
          client.id ||
          "—";
        const policyNumber = p.policyNumber || p.policyNo || `POL-${String(idx + 1).padStart(4, "0")}`;
        const invoiceNumber = p.debitNoteNumber || p.invoiceNumber || p._debitNoteNumber || (p._debitNoteNumber = resolveDebitNoteNumber(p, appSettings));
        const issueDate = p.createdAt || p.effectiveDate || "2026-01-01";
        const basePremium = Number(p.grossPremium || p.premium || p.totalPremium || 0);
        const calcTax = p.taxAmount !== undefined && p.taxAmount !== null ? Number(p.taxAmount) : basePremium * taxRate;
        const stampDuty = p.stampDuty !== undefined && p.stampDuty !== null ? Number(p.stampDuty) : defaultStampDuty;
        const totalDue = p.totalPayable !== undefined && p.totalPayable !== null ? Number(p.totalPayable) : basePremium + calcTax + stampDuty;
        const status = p.status || (p.isCancelled ? "Cancelled" : "Active");

        return {
          id: p.id || `inv-${idx}`,
          policyId: p.id,
          policy: p,
          client,
          clientName,
          clientTaxId,
          policyNumber,
          invoiceNumber,
          issueDate,
          carrier: p.insurer || p.carrier || p.underwriter || "Underwriting Carrier",
          policyType: p.policyType || p.lineType || p.class || "General Insurance",
          basePremium,
          taxAmount: calcTax,
          stampDuty,
          totalDue,
          status,
          currency: p.currency || currency,
          _searchTokens: `${invoiceNumber} ${policyNumber} ${clientName} ${clientTaxId} ${p.insurer || p.carrier || ""}`.toLowerCase(),
        };
      });
  }, [isActive, policies, clientMap, appSettings, regionCode, taxRate, defaultStampDuty, currency]);

  // Extract available carriers & years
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

  // Filtered Tax Invoices
  const filteredInvoices = useMemo(() => {
    return taxInvoices.filter((inv) => {
      // Search
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase().trim();
        if (!inv._searchTokens?.includes(q)) return false;
      }

      // Year
      if (selectedYear !== "All") {
        const itemYear = inv.issueDate ? inv.issueDate.slice(0, 4) : "";
        if (itemYear !== selectedYear) return false;
      }

      // Quarter
      if (selectedQuarter !== "All") {
        const month = new Date(inv.issueDate).getMonth(); // 0 to 11
        const qtr = month < 3 ? "Q1" : month < 6 ? "Q2" : month < 9 ? "Q3" : "Q4";
        if (qtr !== selectedQuarter) return false;
      }

      // Carrier
      if (selectedCarrier !== "All" && inv.carrier !== selectedCarrier) {
        return false;
      }

      // Status
      if (selectedStatus !== "All") {
        if (selectedStatus === "Active" && inv.status?.toLowerCase() === "cancelled") return false;
        if (selectedStatus === "Cancelled" && inv.status?.toLowerCase() !== "cancelled") return false;
      }

      return true;
    });
  }, [taxInvoices, debouncedSearch, selectedYear, selectedQuarter, selectedCarrier, selectedStatus]);

  // Aggregate Totals
  const totals = useMemo(() => {
    return filteredInvoices.reduce(
      (acc, curr) => {
        acc.basePremium += curr.basePremium;
        acc.taxAmount += curr.taxAmount;
        acc.stampDuty += curr.stampDuty;
        acc.totalDue += curr.totalDue;
        return acc;
      },
      { basePremium: 0, taxAmount: 0, stampDuty: 0, totalDue: 0 }
    );
  }, [filteredInvoices]);

  // Export CSV Handler
  const handleExportCsv = () => {
    const rows = filteredInvoices.map((inv) => ({
      Invoice_Number: inv.invoiceNumber,
      Issue_Date: inv.issueDate ? formatDisplayDate(inv.issueDate) : "",
      Client_Name: inv.clientName,
      Tax_ID_Registration: inv.clientTaxId,
      Policy_Number: inv.policyNumber,
      Policy_Class: inv.policyType,
      Underwriting_Carrier: inv.carrier,
      Gross_Base_Premium: inv.basePremium.toFixed(2),
      Tax_Label: taxLabel,
      Tax_Rate_Pct: `${Math.round(taxRate * 100)}%`,
      Statutory_Tax_Amount: inv.taxAmount.toFixed(2),
      Stamp_Duty: inv.stampDuty.toFixed(2),
      Total_Invoice_Payable: inv.totalDue.toFixed(2),
      Currency: inv.currency,
      Status: inv.status,
      Tax_Authority: taxAuthority,
    }));

    exportCsv(`Tax_Invoices_Register_${regionCode}_${selectedYear}_${Date.now()}.csv`, rows);
  };

  useEffect(() => {
    const handleExport = () => handleExportCsv();
    window.addEventListener("pelsure-export-tax-csv", handleExport);
    return () => {
      window.removeEventListener("pelsure-export-tax-csv", handleExport);
    };
  });

  const handleOpenPreview = (inv) => {
    setPreviewPolicy(inv.policy);
    setIsPreviewOpen(true);
  };

  const totalPages = Math.ceil(filteredInvoices.length / rowsPerPage) || 1;
  const pagedInvoices = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredInvoices.slice(start, start + rowsPerPage);
  }, [filteredInvoices, page, rowsPerPage]);

  const headers = useMemo(() => {
    return TAX_INVOICE_COLUMNS
      .filter((c) => visibleColumns.includes(c.id))
      .map((c) => ({
        id: c.id,
        label: c.id === "taxAmount" ? `${taxLabel} (${Math.round(taxRate * 100)}%)` : c.label,
        align: ["basePremium", "taxAmount", "stampDuty", "totalInvoiced"].includes(c.id)
          ? "right"
          : ["status", "actions", "rowNum"].includes(c.id)
          ? "center"
          : "left",
        style: {
          width:
            c.id === "rowNum"
              ? "48px"
              : c.id === "invoiceNo"
              ? "185px"
              : c.id === "date"
              ? "130px"
              : c.id === "client"
              ? "240px"
              : c.id === "policyRef"
              ? "180px"
              : c.id === "underwriter"
              ? "180px"
              : c.id === "actions"
              ? "80px"
              : undefined,
        },
      }));
  }, [visibleColumns, taxLabel, taxRate]);

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      {/* KPI Cards (PelSure Unified Standard) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 w-full shrink-0">
        <KPICard
          label="Pre-Tax Gross Premium"
          value={fmt(totals.basePremium)}
          sub="Pre-tax gross underwritten sum"
          valueColor="text-foreground"
          dataPrivacy="amount"
        />
        <KPICard
          label={`${taxLabel} (${Math.round(taxRate * 100)}%) Collected`}
          value={fmt(totals.taxAmount)}
          sub={`Statutory ${taxAuthority} Indirect Tax Liability`}
          valueColor="text-emerald-400"
          dataPrivacy="amount"
        />
        <KPICard
          label="Stamp Duty Collected"
          value={fmt(totals.stampDuty)}
          sub="Revenue stamp duty statutory levies"
          valueColor="text-amber-400"
          dataPrivacy="amount"
        />
        <KPICard
          label="Total Invoiced Receivables"
          value={fmt(totals.totalDue)}
          sub={`${filteredInvoices.length} Registered Tax Invoices`}
          valueColor="text-primary"
          dataPrivacy="amount"
        />
      </div>

            {/* ── Table via TableShell (PelSure Enterprise Resizable & Unclipped) ── */}
      <TableShell
        selectable={false}
        search={searchQuery}
        onSearch={(v) => {
          setSearchQuery(v);
          setPage(1);
        }}
        searchPlaceholder="Search invoice, client, policy..."
        filterSlot={
          <div className="flex items-center gap-1.5 2xl:gap-2">
            <CustomFilterDropdown
              id="filter-tax-year"
              label="Year:"
              value={selectedYear}
              options={availableYears.map((yr) => ({
                value: yr,
                label: yr === "All" ? "All Fiscal Years" : `FY ${yr}`,
                compactLabel: yr === "All" ? "All" : yr,
              }))}
              onChange={(val) => {
                setSelectedYear(val);
                setPage(1);
              }}
            />
            <CustomFilterDropdown
              id="filter-tax-quarter"
              label="Qtr:"
              value={selectedQuarter}
              options={[
                { value: "All", label: "All Quarters", compactLabel: "All" },
                { value: "Q1", label: "Q1 (Jan - Mar)", compactLabel: "Q1" },
                { value: "Q2", label: "Q2 (Apr - Jun)", compactLabel: "Q2" },
                { value: "Q3", label: "Q3 (Jul - Sep)", compactLabel: "Q3" },
                { value: "Q4", label: "Q4 (Oct - Dec)", compactLabel: "Q4" },
              ]}
              onChange={(val) => {
                setSelectedQuarter(val);
                setPage(1);
              }}
            />
            <CustomFilterDropdown
              id="filter-tax-carrier"
              label="Carrier:"
              value={selectedCarrier}
              options={availableCarriers.map((c) => ({
                value: c,
                label: c === "All" ? "All Underwriters" : c,
                compactLabel: c === "All" ? "All" : c,
              }))}
              onChange={(val) => {
                setSelectedCarrier(val);
                setPage(1);
              }}
            />
            <CustomFilterDropdown
              id="filter-tax-status"
              label="Status:"
              value={selectedStatus}
              options={[
                { value: "All", label: "All Statuses", compactLabel: "All" },
                { value: "Active", label: "Settled / Active", compactLabel: "Active" },
                { value: "Cancelled", label: "Cancelled / CN", compactLabel: "Cancelled" },
              ]}
              onChange={(val) => {
                setSelectedStatus(val);
                setPage(1);
              }}
            />
          </div>
        }
        extraActions={
          <ColumnPicker
            columns={TAX_INVOICE_COLUMNS.map((c) =>
              c.id === "taxAmount"
                ? { ...c, label: `${taxLabel} (${Math.round(taxRate * 100)}%)` }
                : c
            )}
            visibleColumns={visibleColumns}
            onChange={setVisibleColumns}
            onReset={() =>
              setVisibleColumns(
                typeof window !== "undefined" && window.innerWidth >= 1600
                  ? WIDE_TAX_INVOICE_COLUMNS
                  : COMPACT_TAX_INVOICE_COLUMNS
              )
            }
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
        headers={headers}
        resultCount={filteredInvoices.length}
        entityLabel="tax invoice(s)"
      >
        {pagedInvoices.length === 0 ? (
          <EmptyState
            icon={<FileText size={32} className="text-muted-foreground/40" />}
            title="No tax invoices found"
            subtitle="Try adjusting your date or search filters"
            colSpan={headers.length}
          />
        ) : (
          pagedInvoices.map((inv, idx) => {
            const rowNum = (page - 1) * rowsPerPage + idx + 1;
            const isCancelled = inv.status?.toLowerCase() === "cancelled";

            return (
              <tr key={inv.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                {visibleColumns.includes("rowNum") && (
                  <td className="px-4 py-3 align-middle text-sm font-medium text-muted-foreground text-center tabular-nums">
                    {rowNum}
                  </td>
                )}
                {visibleColumns.includes("invoiceNo") && (
                  <td className="px-4 py-3 text-sm font-mono font-bold text-foreground whitespace-nowrap">
                    {inv.invoiceNumber}
                  </td>
                )}
                {visibleColumns.includes("date") && (
                  <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                    {inv.issueDate ? formatDateHuman(inv.issueDate) : "—"}
                  </td>
                )}
                {visibleColumns.includes("client") && (
                  <td className="px-4 py-3" data-privacy="client">
                    <div className="flex items-center gap-2.5">
                      <ClientAvatar name={inv.clientName} photo={inv.client?.photo || inv.client?.profilePhoto} size="sm" />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-medium text-foreground whitespace-nowrap hover:underline cursor-pointer" style={{ color: "hsl(var(--primary))" }}>
                            {inv.clientName}
                          </span>
                          {Boolean(inv.client?.isVip || inv.client?.vip) && (
                            <span title="VIP Priority Account" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold border border-amber-500/30 shrink-0 shadow-2xs">
                              <Star size={9} weight="fill" className="text-amber-500" /> VIP
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          ID: {inv.clientTaxId}
                        </div>
                      </div>
                    </div>
                  </td>
                )}
                {visibleColumns.includes("policyRef") && (
                  <td className="px-4 py-3 text-sm text-muted-foreground font-mono whitespace-nowrap">
                    {inv.policyNumber}
                  </td>
                )}
                {visibleColumns.includes("underwriter") && (
                  <td className="px-4 py-3 text-sm text-foreground/90 font-medium whitespace-nowrap">
                    {inv.carrier}
                  </td>
                )}
                {visibleColumns.includes("basePremium") && (
                  <td className="px-4 py-3 text-right text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                    {fmt(inv.basePremium)}
                  </td>
                )}
                {visibleColumns.includes("taxAmount") && (
                  <td className="px-4 py-3 text-right text-sm font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                    {fmt(inv.taxAmount)}
                  </td>
                )}
                {visibleColumns.includes("stampDuty") && (
                  <td className="px-4 py-3 text-right text-sm font-semibold text-amber-400 tabular-nums whitespace-nowrap">
                    {fmt(inv.stampDuty)}
                  </td>
                )}
                {visibleColumns.includes("totalInvoiced") && (
                  <td className="px-4 py-3 text-right text-sm font-bold text-foreground tabular-nums whitespace-nowrap">
                    {fmt(inv.totalDue)}
                  </td>
                )}
                {visibleColumns.includes("status") && (
                  <td className="px-4 py-3 text-center">
                    <span
                      className="text-xs font-medium px-2.5 py-1 rounded-lg border border-border flex items-center gap-1.5 w-fit whitespace-nowrap mx-auto"
                      style={{
                        background: isCancelled ? "rgba(239, 68, 68, 0.15)" : "rgba(16, 185, 129, 0.15)",
                        color: isCancelled ? "#f87171" : "#34d399",
                        borderColor: isCancelled ? "rgba(239, 68, 68, 0.3)" : "rgba(16, 185, 129, 0.3)",
                      }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      {isCancelled ? "Cancelled / CN" : "Settled"}
                    </span>
                  </td>
                )}
                {visibleColumns.includes("actions") && (
                  <td className="px-4 py-3 text-center">
                    <button
                      id={idx === 0 ? "btn-preview-tax-invoice" : undefined}
                      type="button"
                      onClick={() => handleOpenPreview(inv)}
                      className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-transparent border-none inline-flex items-center justify-center"
                      title="Preview & print official tax invoice"
                    >
                      <Eye size={14} />
                    </button>
                  </td>
                )}
              </tr>
            );
          })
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
          title={`Tax Invoice · ${previewPolicy.policyNumber || "Policy"}`}
          policy={previewPolicy}
          client={clientMap.get(previewPolicy.clientId) || null}
          agency={appSettings}
          defaultDoc="debitNote"
        />
      )}
    </div>
  );
}
