import React, { useState, useMemo, useRef, useEffect, Fragment, memo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Columns,
  AddressBook,
  ArrowCounterClockwise,
  CaretDown,
  CaretRight,
  CalendarBlank,
  PencilSimple,
  Plus,
  Trash,
  X,
  Export,
  Printer,
  FileText,
  Calculator,
  ShieldCheck,
  Check,
  MagnifyingGlass,
  Buildings,
  Car,
  House,
  FirstAid,
  Airplane,
  Heart,
  User,
  CurrencyDollar,
  Bank,
  CheckCircle,
  WarningCircle,
  FileCsv,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { useDebounce } from "../hooks/useDebounce";
import { useCurrency } from "../hooks/useCurrency";
import { Card } from "../components/ui/Card";
import DateField from "../components/ui/DateField";
import {
  dbInsertTransaction,
  dbGetAllInstallments,
  dbGetJournalEntries,
  dbGetTrialBalance,
  dbExportGeneralLedgerCsv,
} from "../db/queries";
import {
  KPICard,
  SearchBar,
  CustomSelect,
  TableCheckbox,
  ClientAvatar,
  StatusBadge,
  EmptyState,
  FilterTabs,
  Pagination,
  RowsSelect,
  TableShell,
  ColumnPicker,
} from "../components/ui/TableUI";
import { exportCsv, exportCsvStreaming, showDownloadToast, getActiveExportRegionMeta } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import {
  generateTransactionReceiptHtml,
  generateEndorsementCertificateHtml,
  calculateProRataPremium,
  openPrintDocument,
  cleanDocumentDescription,
} from "../utils/documentStudio.js";
import EndorsementModal from "../components/policies/EndorsementModal.jsx";
import PolicyQuickEditModal from "../components/policies/PolicyQuickEditModal.jsx";
import ExportAccountingModal from "../components/accounting/ExportAccountingModal.jsx";
import { formatDateHuman, formatDisplayDate, toStorageIsoDate } from "../utils/formatDate.js";
import BankStatementReconcileModal from "../components/banking/BankStatementReconcileModal.jsx";
import { formatAuditGlCsv } from "../utils/accountingExport.js";

// Custom Design-System SelectField
function SelectField({ value, onChange, options, placeholder = "Select...", disabled = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const normalized = options.map((opt) =>
    typeof opt === "string" ? { value: opt, label: opt } : opt
  );
  const selected = normalized.find((opt) => String(opt.value) === String(value));

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors hover:border-violet-500/50 focus-visible:border-violet-500 focus-visible:ring-1 focus-visible:ring-violet-500/20 cursor-pointer"
      >
        <span className={`truncate ${selected ? "text-foreground font-medium" : "text-muted-foreground"}`}>
          {selected?.label || placeholder}
        </span>
        <CaretDown
          size={14}
          className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && !disabled ? (
        <div
          className="absolute z-50 mt-1.5 max-h-60 w-full overflow-auto rounded-xl border border-border bg-card p-1 shadow-2xl"
          style={{
            backgroundColor: "hsl(var(--card, 222 47% 11%))",
            boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
          }}
        >
          {normalized.map((opt) => {
            const isActive = String(opt.value) === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                  isActive
                    ? "bg-violet-500/10 text-violet-400 font-semibold"
                    : "text-foreground hover:bg-muted"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isActive ? <Check size={12} weight="bold" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

// ─── Fast Lightweight Searchable Policy Picker (Zero Lag, <1ms response) ───
function SearchablePolicyPicker({
  value,
  onChange,
  policies = [],
  clients = [],
  placeholder = "— Search policy by number, client name, or type —",
  disabled = false,
}) {
  const { fmt } = useCurrency();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);

  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const searchInputRef = useRef(null);
  const listRef = useRef(null);

  const clientMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [clients]);

  const selectedPolicy = useMemo(() => {
    return policies.find((p) => String(p.id) === String(value));
  }, [policies, value]);

  // Fast memoized list with top matches
  const filteredPolicies = useMemo(() => {
    if (!search.trim()) return policies.slice(0, 40);
    const q = search.toLowerCase().trim();
    const matches = [];
    for (let i = 0; i < policies.length; i++) {
      const p = policies[i];
      const polNo = (p.policyNumber || p.policyNo || p.id || "").toLowerCase();
      const client = clientMap.get(String(p.clientId));
      const clientName = (p.clientName || client?.displayName || client?.fullName || client?.name || "").toLowerCase();
      const carrier = (p.carrier || p.insurer || p.insurerName || "").toLowerCase();
      const type = (p.policyType || p.lineType || p.class || "").toLowerCase();

      if (polNo.includes(q) || clientName.includes(q) || carrier.includes(q) || type.includes(q)) {
        matches.push(p);
        if (matches.length >= 50) break; // Limit DOM elements to 50 for instant 60 FPS rendering
      }
    }
    return matches;
  }, [policies, search, clientMap]);

  useEffect(() => {
    if (open) {
      setSearch("");
      setHighlightIndex(0);
      setTimeout(() => searchInputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [search]);

  // Outside click listener
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        popoverRef.current && !popoverRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((prev) => (prev < filteredPolicies.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((prev) => (prev > 0 ? prev - 1 : filteredPolicies.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredPolicies[highlightIndex]) {
        handleSelect(filteredPolicies[highlightIndex].id);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  const handleSelect = (policyId) => {
    onChange(policyId);
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange("");
  };

  const selectedClient = selectedPolicy ? clientMap.get(String(selectedPolicy.clientId)) : null;
  const selectedClientName = selectedPolicy
    ? selectedPolicy.clientName || selectedClient?.displayName || selectedClient?.fullName || selectedClient?.name || "Client"
    : "";

  return (
    <div className="relative w-full" onKeyDown={handleKeyDown}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`flex h-10 w-full items-center justify-between gap-2.5 rounded-lg border border-border bg-background px-3 text-sm transition-colors text-left ${
          disabled
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer hover:border-violet-500/60 focus:border-violet-500"
        } ${open ? "border-violet-500 ring-1 ring-violet-500/20" : ""}`}
      >
        {selectedPolicy ? (
          <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
            <span className="font-mono font-bold text-foreground text-xs shrink-0">
              {selectedPolicy.policyNumber || selectedPolicy.policyNo || selectedPolicy.id}
            </span>
            <span className="text-muted-foreground shrink-0">—</span>
            <span className="font-medium text-foreground truncate text-xs">
              {selectedClientName}
            </span>
            <span className="text-xs text-muted-foreground truncate">
              ({selectedPolicy.policyType || "General"} · {selectedPolicy.carrier || selectedPolicy.insurer || "Carrier"})
            </span>
            <span className="font-mono font-semibold text-violet-400 text-xs shrink-0 ml-auto mr-1">
              {fmt(selectedPolicy.premium || 0)}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground truncate flex-1">
            <MagnifyingGlass size={15} className="shrink-0 text-muted-foreground/70" />
            <span className="truncate text-xs font-normal">{placeholder}</span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {selectedPolicy && !disabled && (
            <span
              onClick={handleClear}
              className="p-0.5 hover:bg-muted rounded text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Clear selection"
            >
              <X size={13} />
            </span>
          )}
          <CaretDown
            size={14}
            className={`text-muted-foreground transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {/* Floating Popover Picker */}
      {open && !disabled && (
        <div
          ref={popoverRef}
          className="absolute z-[200] mt-1 w-full rounded-xl border border-border bg-card shadow-2xl p-2 flex flex-col gap-1.5 animate-in fade-in duration-75"
          style={{
            backgroundColor: "hsl(var(--card, 222 47% 11%))",
            boxShadow: "0 16px 40px -6px rgba(0, 0, 0, 0.85), 0 0 0 1px hsl(var(--border))",
          }}
        >
          {/* Search Input */}
          <div className="relative flex items-center bg-background border border-border rounded-lg px-2.5 h-8.5 focus-within:border-violet-500 focus-within:ring-1 focus-within:ring-violet-500/20">
            <MagnifyingGlass size={14} className="text-muted-foreground shrink-0 mr-2" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type policy #, client name, carrier or type..."
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="text-muted-foreground hover:text-foreground p-0.5 rounded cursor-pointer border-none bg-transparent"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Policy Results List */}
          <div
            ref={listRef}
            className="max-h-56 overflow-y-auto space-y-0.5 custom-scrollbar"
          >
            {filteredPolicies.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No policy matches &quot;{search}&quot;
              </div>
            ) : (
              filteredPolicies.map((pol, idx) => {
                const isSelected = String(pol.id) === String(value);
                const isHighlighted = idx === highlightIndex;
                const client = clientMap.get(String(pol.clientId));
                const clientName =
                  pol.clientName ||
                  client?.displayName ||
                  client?.fullName ||
                  client?.name ||
                  "Client";
                const polNo = pol.policyNumber || pol.policyNo || pol.id;
                const carrier = pol.carrier || pol.insurer || pol.insurerName || "Carrier";
                const type = pol.policyType || pol.lineType || "General";
                const premium = pol.premium || pol.grossPremium || pol.amount || 0;

                return (
                  <div
                    key={pol.id}
                    onClick={() => handleSelect(pol.id)}
                    onMouseEnter={() => setHighlightIndex(idx)}
                    className={`flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors text-xs ${
                      isSelected
                        ? "bg-violet-500/15 text-foreground font-semibold"
                        : isHighlighted
                        ? "bg-muted/70 text-foreground"
                        : "text-foreground/90 hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
                      <span className="font-mono font-bold text-foreground shrink-0">
                        {polNo}
                      </span>
                      <span className="text-muted-foreground shrink-0">—</span>
                      <span className="font-medium text-foreground truncate">
                        {clientName}
                      </span>
                      <span className="text-[11px] text-muted-foreground truncate">
                        ({type} · {carrier})
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-medium text-violet-400 text-xs">
                        {fmt(premium)}
                      </span>
                      {isSelected ? (
                        <Check size={13} weight="bold" className="text-violet-400 shrink-0" />
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Minimalist Footer */}
          <div className="flex items-center justify-between pt-1.5 border-t border-border text-[10.5px] text-muted-foreground px-1">
            <span>
              {search
                ? `Found ${filteredPolicies.length} match${filteredPolicies.length === 1 ? "" : "es"}`
                : `Showing ${filteredPolicies.length} of ${policies.length} policies`}
            </span>
            <span className="hidden sm:inline">Use ↑↓ keys & Enter</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtDate(d) {
  return formatDateHuman(d);
}

function normalizePolicyTypeLabel(value) {
  const raw = String(value || "").trim();
  if (!raw || raw === "—") return "—";
  const key = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (
    key === "commercial" ||
    key === "commercial lines" ||
    key === "commerciallines" ||
    key === "business"
  ) {
    return "Business";
  }
  if (key === "auto" || key === "personal auto" || key === "motor" || key === "motor vehicle") return "Motor Vehicle";
  if (key.includes("travel")) return "Travel Insurance";
  if (key.includes("medical") || key.includes("health")) return "Medical / Health";
  if (key.includes("personal accident") || key === "pa") return "Personal Accident";
  if (key.includes("life") || key.includes("term")) return "Life / Term";
  if (key.includes("dwelling")) return "Dwelling Insurance";
  if (/[A-Z]/.test(raw) && /[a-z]/.test(raw) && !raw.includes("_")) {
    return raw;
  }
  return raw
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => {
      if (/^\(?[A-Z0-9&]{2,}\)?$/.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

// Simple CSV export for a single policy history
function exportHistoryCsv(rows) {
  if (!rows?.length) return;
  exportCsv(
    `policy-history-${rows[0].policyId || "export"}.csv`,
    rows,
    [
      { label: "Date", get: (t) => new Date(t.createdAt).toISOString() },
      { label: "Type", get: (t) => t.txType || "" },
      { label: "Note", get: (t) => (t.note || "").replace(/[\r\n]+/g, " ") },
      { label: "Premium", get: (t) => t.premium || 0 },
    ]
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────
export function normalizeTransactionType(typeStr) {
  const norm = String(typeStr || "").trim().toLowerCase();
  if (
    norm.includes("new business") ||
    norm.includes("inception") ||
    norm === "new" ||
    norm === "policy entry" ||
    norm === "policyentry" ||
    norm === "nb"
  ) {
    return "New Business";
  }
  if (norm.includes("renewal") || norm.includes("renew") || norm === "r" || norm === "rn") {
    return "Renewal";
  }
  if (norm.includes("endorsement") || norm.includes("mta") || norm === "e" || norm === "end") {
    return "Endorsement";
  }
  if (norm.includes("refund") || norm.includes("return")) return "Refund";
  if (norm.includes("claim recovery") || norm.includes("deduction") || norm.includes("adjustment")) return "Adjustment";
  if (norm.includes("fpx") || norm.includes("settlement") || norm.includes("payment")) return "Payment";
  if (norm.includes("invoice")) return "Invoice";
  if (norm.includes("reinstatement")) return "Reinstatement";
  if (norm.includes("cancellation") || norm === "cancelled" || norm === "c" || norm === "x") return "Cancellation";
  return typeStr || "New Business";
}

export function getPaymentMethodsForRegion(countryCode = "MY") {
  const code = String(countryCode || "MY").toUpperCase();

  const regionalOptions = [];
  if (code === "MY") {
    regionalOptions.push("DuitNow / QR Pay", "FPX Online Banking", "JomPAY");
  } else if (code === "IN") {
    regionalOptions.push("UPI / QR Code", "Net Banking / IMPS / NEFT");
  } else if (code === "SG") {
    regionalOptions.push("PayNow / QR Code", "FAST / GIRO Transfer");
  } else if (code === "GB" || code === "UK") {
    regionalOptions.push("BACS / Direct Debit", "Faster Payments");
  } else if (code === "US") {
    regionalOptions.push("ACH Transfer", "Zelle / Instant Pay");
  } else {
    regionalOptions.push("QR Code / Instant Pay");
  }

  return [
    ...regionalOptions,
    "Bank Wire / Transfer",
    "Credit Card",
    "Direct Insurer Portal / Link",
    "Cheque Deposit",
    "Direct Debit",
    "Cash Payment",
  ];
}

export function normalizePaymentMethod(method) {
  const m = String(method || "").toLowerCase().trim();
  if (!m) return "Bank Wire / Transfer";
  if (m.includes("duitnow") || m.includes("duit now")) return "DuitNow / QR Pay";
  if (m.includes("upi") || m.includes("gpay") || m.includes("phonepe") || m.includes("paytm") || m.includes("bhim")) return "UPI / QR Code";
  if (m.includes("paynow") || m.includes("pay now")) return "PayNow / QR Code";
  if (m.includes("qr")) {
    if (m.includes("duit")) return "DuitNow / QR Pay";
    if (m.includes("upi")) return "UPI / QR Code";
    if (m.includes("paynow")) return "PayNow / QR Code";
    return "DuitNow / QR Pay";
  }
  if (m.includes("portal") || m.includes("carrier link") || m.includes("payment link") || m.includes("direct insurer") || m.includes("direct to carrier")) return "Direct Insurer Portal / Link";
  if (m.includes("fpx")) return "FPX Online Banking";
  if (m.includes("jompay")) return "JomPAY";
  if (m.includes("wire") || m.includes("transfer") || m.includes("bank") || m.includes("neft") || m.includes("rtgs") || m.includes("imps") || m.includes("ach") || m.includes("fast")) return "Bank Wire / Transfer";
  if (m.includes("card") || m.includes("visa") || m.includes("master") || m.includes("credit") || m.includes("debit card")) return "Credit Card";
  if (m.includes("cheque") || m.includes("check") || m.includes("demand draft") || m.includes("dd")) return "Cheque Deposit";
  if (m.includes("debit") || m.includes("giro") || m.includes("nach") || m.includes("bacs")) return "Direct Debit";
  if (m.includes("cash")) return "Cash Payment";
  return method;
}

export function normalizePaymentStatus(status) {
  const s = String(status || "").toLowerCase().trim();
  if (s === "completed" || s === "settled" || s === "paid" || s === "success" || !s) return "Settled";
  if (s.includes("pending")) return "Pending Payment";
  if (s.includes("partial")) return "Partially Paid";
  if (s.includes("refund")) return "Refunded";
  return status;
}

const WIDE_LIFECYCLE_PRIMARY_TABS = [
  "All",
  "New Business",
  "Renewal",
  "Endorsement",
  "Payment",
];
const WIDE_LIFECYCLE_MORE_TABS = [
  "Adjustment",
  "Refund",
  "Cancellation",
  "Invoice",
  "Reinstatement",
  "Rebound",
  "Requoted",
  "Correction",
];

const COMPACT_LIFECYCLE_PRIMARY_TABS = ["All"];
const COMPACT_LIFECYCLE_MORE_TABS = [
  "New Business",
  "Renewal",
  "Endorsement",
  "Payment",
  "Adjustment",
  "Refund",
  "Cancellation",
  "Invoice",
  "Reinstatement",
  "Rebound",
  "Requoted",
  "Correction",
];

const WIDE_BANKING_PRIMARY_TABS = [
  "All",
  "Settled",
  "Pending",
];
const WIDE_BANKING_MORE_TABS = [
  "Partially Paid",
  "Refunded",
  "DuitNow / QR Pay",
  "UPI / QR Code",
  "PayNow / QR Code",
  "FPX Online Banking",
  "Bank Wire / Transfer",
  "Credit Card",
  "Direct Insurer Portal / Link",
  "Cheque Deposit",
  "Direct Debit",
  "JomPAY",
];

const COMPACT_BANKING_PRIMARY_TABS = ["All"];
const COMPACT_BANKING_MORE_TABS = [
  "Settled",
  "Pending",
  "Partially Paid",
  "Refunded",
  "DuitNow / QR Pay",
  "UPI / QR Code",
  "PayNow / QR Code",
  "FPX Online Banking",
  "Bank Wire / Transfer",
  "Credit Card",
  "Direct Insurer Portal / Link",
  "Cheque Deposit",
  "Direct Debit",
  "JomPAY",
];

const WIDE_LEDGER_PRIMARY_TABS = [
  "All",
  "Policy Binds",
  "Client Payments",
  "Commission Receipts",
  "Endorsements",
];
const WIDE_LEDGER_MORE_TABS = [];

const COMPACT_LEDGER_PRIMARY_TABS = ["All"];
const COMPACT_LEDGER_MORE_TABS = [
  "Policy Binds",
  "Client Payments",
  "Commission Receipts",
  "Endorsements",
];

const BANKING_PAYMENT_MODES = [
  "All Modes",
  "DuitNow / QR Pay",
  "UPI / QR Code",
  "PayNow / QR Code",
  "FPX Online Banking",
  "Bank Wire / Transfer",
  "Credit Card",
  "Direct Insurer Portal / Link",
  "Cheque Deposit",
  "Direct Debit",
  "JomPAY",
  "Cash Payment",
];

const PRIMARY_TABS = WIDE_LIFECYCLE_PRIMARY_TABS;
const MORE_TABS = WIDE_LIFECYCLE_MORE_TABS;
const TABS = [...PRIMARY_TABS, ...MORE_TABS];

const SORT_OPTIONS = [
  "Newest First",
  "Oldest First",
  "Premium High-Low",
  "Premium Low-High",
];

const TX_BADGE = {
  "New Business": "bg-emerald-500/20 text-emerald-300",
  Renewal: "bg-teal-500/25 text-teal-300",
  Endorsement: "bg-violet-500/20 text-violet-300",
  Payment: "bg-cyan-500/20 text-cyan-300",
  Adjustment: "bg-purple-500/20 text-purple-300",
  Invoice: "bg-blue-500/20 text-blue-300",
  Refund: "bg-rose-500/20 text-rose-300",
  Rebound: "bg-sky-500/20 text-sky-300",
  Requoted: "bg-amber-500/20 text-amber-300",
  Cancellation: "bg-red-500/20 text-red-300",
  Reinstatement: "bg-orange-500/20 text-orange-300",
  Correction: "bg-zinc-500/20 text-zinc-300",
};

export const LIFECYCLE_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "txType", label: "Tx Type" },
  { id: "client", label: "Client" },
  { id: "policyClass", label: "Policy Class" },
  { id: "insurer", label: "Insurer" },
  { id: "policyNo", label: "Policy No." },
  { id: "basePremium", label: "Base Premium" },
  { id: "effectiveDate", label: "Effective Date" },
  { id: "endDate", label: "End Date" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_LIFECYCLE_COLUMNS = [
  "rowNum",
  "txType",
  "client",
  "policyClass",
  "policyNo",
  "basePremium",
  "actions",
];

export const WIDE_LIFECYCLE_COLUMNS = [
  "rowNum",
  "txType",
  "client",
  "policyClass",
  "insurer",
  "policyNo",
  "basePremium",
  "effectiveDate",
  "endDate",
  "actions",
];

export const BANKING_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "bankRef", label: "Bank Ref" },
  { id: "client", label: "Client" },
  { id: "policyNo", label: "Policy No." },
  { id: "paymentMode", label: "Payment Mode" },
  { id: "totalInvoiced", label: "Total Invoiced (Inc. Tax)" },
  { id: "paymentDate", label: "Payment Date" },
  { id: "status", label: "Status" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_BANKING_COLUMNS = [
  "rowNum",
  "bankRef",
  "client",
  "policyNo",
  "totalInvoiced",
  "status",
  "actions",
];

export const WIDE_BANKING_COLUMNS = [
  "rowNum",
  "bankRef",
  "client",
  "policyNo",
  "paymentMode",
  "totalInvoiced",
  "paymentDate",
  "status",
  "actions",
];

export const LEDGER_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "voucherNo", label: "Voucher No" },
  { id: "postingDate", label: "Posting Date" },
  { id: "refType", label: "Reference Type" },
  { id: "narrative", label: "Narrative / Description" },
  { id: "totalAmount", label: "Total Amount" },
  { id: "status", label: "Status" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_LEDGER_COLUMNS = [
  "rowNum",
  "voucherNo",
  "postingDate",
  "refType",
  "totalAmount",
  "status",
  "actions",
];

export const WIDE_LEDGER_COLUMNS = [
  "rowNum",
  "voucherNo",
  "postingDate",
  "refType",
  "narrative",
  "totalAmount",
  "status",
  "actions",
];

export function getTxMultiplier(txType) {
  const norm = String(txType || "").toLowerCase();
  if (norm.includes("refund") || norm.includes("cancellation") || norm.includes("credit")) {
    return -1;
  }
  return 1;
}

// ─── Memoized High-Performance Row Components (Zero Frame Drop Scrolling) ───
const LifecycleRow = memo(function LifecycleRow({
  tx,
  rowNum,
  isSelected,
  onToggleSelect,
  visibleColumns,
  getColStyle,
  fmt,
  onOpenReceipt,
  onOpenQuickEdit,
  onOpenEndorsement,
  onOpenHistory,
}) {
  const isEndorsement =
    tx.txType === "Endorsement" ||
    tx.canonicalType === "Endorsement" ||
    String(tx.endorsementNo || "").toUpperCase().startsWith("END-") ||
    String(tx.reference || "").toUpperCase().startsWith("END-");
  const displayTxType = tx.txType || tx.type || (isEndorsement ? "Endorsement" : "New Business");
  const badge =
    TX_BADGE[displayTxType] ||
    TX_BADGE[tx.txType] ||
    "bg-gray-500/10 text-gray-400";

  const isPayment = tx.txType === "Payment" || tx.type === "Payment" || String(tx.reference || "").includes("-INS-");
  const isPending = String(tx.status || tx.paymentStatus || "").toLowerCase().includes("pending");

  return (
    <tr
      id={`tx-row-${tx.id}`}
      data-omni-id={`tx-row-${tx.id}`}
      className="border-b border-border last:border-0 hover:bg-muted/20"
    >
      <td className="w-9 2xl:w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-center align-middle" onClick={(e) => e.stopPropagation()}>
        <TableCheckbox
          checked={isSelected}
          onChange={() => onToggleSelect(tx.id)}
        />
      </td>

      {visibleColumns.includes("rowNum") && (
        <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground tabular-nums">
          {rowNum}
        </td>
      )}

      {/* TX Type badge */}
      {visibleColumns.includes("txType") && (
        <td className="px-4 py-3 align-middle overflow-hidden" style={getColStyle("Tx Type")}>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap inline-flex items-center gap-1 w-fit ${badge}`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
            {displayTxType}
          </span>
        </td>
      )}

      {/* Client */}
      {visibleColumns.includes("client") && (
        <td className="px-4 py-3 align-middle overflow-hidden" style={getColStyle("Client")} data-privacy="client">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClientAvatar
              name={tx.clientName}
              photo={tx.clientPhoto}
            />
            <span className="text-sm font-medium truncate text-foreground" title={tx.clientName || "Unknown client"}>
              {tx.clientName || "Unknown client"}
            </span>
          </div>
        </td>
      )}

      {visibleColumns.includes("policyClass") && (
        <td className="px-4 py-3 align-middle text-sm text-foreground overflow-hidden" style={getColStyle("Policy Class")} data-privacy="policy">
          <div className="truncate" title={normalizePolicyTypeLabel(tx.policyType)}>
            {normalizePolicyTypeLabel(tx.policyType)}
          </div>
        </td>
      )}

      {visibleColumns.includes("insurer") && (
        <td className="px-4 py-3 align-middle text-sm text-muted-foreground overflow-hidden" style={getColStyle("Insurer")} data-privacy="insurer">
          <div className="truncate" title={tx.insurer || tx.carrier || "—"}>
            {tx.insurer || tx.carrier || "—"}
          </div>
        </td>
      )}

      {visibleColumns.includes("policyNo") && (
        <td className="px-4 py-3 align-middle text-sm font-mono overflow-hidden" style={getColStyle("Policy No.")} data-privacy="policy">
          <div className="flex flex-col min-w-0">
            <span className="truncate font-mono font-medium text-foreground" title={tx.policyNo || tx.policyNumber || "—"}>
              {tx.policyNo || tx.policyNumber || "—"}
            </span>
            {tx.carrierPolicyNo ? (
              <div className="flex items-center gap-1 mt-0.5 min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-primary/10 text-primary shrink-0 border border-primary/20">
                  Carrier
                </span>
                <span className="text-[11px] text-muted-foreground truncate font-mono" title={tx.carrierPolicyNo}>
                  {tx.carrierPolicyNo}
                </span>
              </div>
            ) : null}
          </div>
        </td>
      )}

      {visibleColumns.includes("basePremium") && (
        <td className={`px-4 py-3 align-middle text-sm font-semibold tabular-nums whitespace-nowrap ${getTxMultiplier(tx.txType) === -1 ? "text-rose-400" : "text-primary"}`} style={getColStyle("Base Premium")} data-privacy="amount">
          {getTxMultiplier(tx.txType) === -1 ? `-${fmt(Math.abs(isPayment ? (tx.amount ?? tx.premium ?? 0) : (tx.premium ?? tx.amount ?? 0)))}` : fmt(isPayment ? (tx.amount ?? tx.premium ?? 0) : (tx.premium ?? tx.amount ?? 0))}
        </td>
      )}

      {visibleColumns.includes("effectiveDate") && (
        <td className="px-4 py-3 align-middle text-sm text-muted-foreground whitespace-nowrap" style={getColStyle("Effective Date")} data-privacy="date">
          <span className="tabular-nums">{fmtDate(tx.date || tx.effectiveDate || tx.startDate)}</span>
        </td>
      )}

      {visibleColumns.includes("endDate") && (
        <td className="px-4 py-3 align-middle text-sm text-muted-foreground whitespace-nowrap" style={getColStyle("End Date")} data-privacy="date">
          <span className="tabular-nums">{fmtDate(tx.endDate || tx.expiryDate)}</span>
        </td>
      )}

      {/* Actions */}
      {visibleColumns.includes("actions") && (
        <td className="px-4 py-3 align-middle text-center">
          <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
            {!isPending && (
              <button
                type="button"
                onClick={() => onOpenReceipt(tx, rowNum)}
                title="Print Payment Receipt Voucher"
                className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors shadow-2xs"
              >
                <Printer size={14} />
              </button>
            )}

            {!isPending && (
              <button
                type="button"
                onClick={() => onOpenQuickEdit(tx)}
                title="Quick Policy Correction (Dates, Policy No, Typo)"
                className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-border bg-card text-muted-foreground hover:text-primary hover:border-primary/40 hover:bg-primary/5 cursor-pointer transition-colors shadow-2xs"
              >
                <PencilSimple size={14} />
              </button>
            )}

            {isEndorsement && (
              <button
                type="button"
                onClick={() => onOpenEndorsement(tx)}
                title="Print Endorsement Certificate"
                className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-violet-500/30 bg-card text-violet-400 hover:bg-violet-500/10 cursor-pointer transition-colors shadow-2xs"
              >
                <FileText size={14} />
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenHistory(tx.policyId)}
              title="View Complete Policy History"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors shadow-2xs"
            >
              <ArrowCounterClockwise size={14} />
            </button>
          </div>
        </td>
      )}
    </tr>
  );
});

const BankingRow = memo(function BankingRow({
  tx,
  rowNum,
  isSelected,
  onToggleSelect,
  bankingVisibleColumns,
  getColStyle,
  fmt,
  onOpenPaymentModal,
  onOpenReceipt,
}) {
  const isPayment = tx.txType === "Payment" || tx.type === "Payment" || String(tx.reference || "").includes("-INS-");
  const explicitAmt = Number(tx.amount || 0);
  const explicitPrem = Number(tx.premium || 0);
  const hasGrossAlready = explicitAmt > explicitPrem && explicitPrem > 0;
  const basePrem = explicitPrem > 0 ? explicitPrem : (explicitAmt > 0 ? explicitAmt : 0);
  const stampDuty = (!isPayment && !hasGrossAlready && basePrem > 0) ? (tx.stampDuty !== undefined ? Number(tx.stampDuty) : 10.00) : 0;
  const taxAmt = isPayment
    ? (hasGrossAlready ? Math.round((explicitAmt - explicitPrem) * 100) / 100 : (tx.taxAmount !== undefined ? Number(tx.taxAmount) : 0))
    : (hasGrossAlready ? Math.round((explicitAmt - explicitPrem - stampDuty) * 100) / 100 : (tx.taxAmount !== undefined ? Number(tx.taxAmount) : Math.round(basePrem * 0.08 * 100) / 100));
  const totalInvoiced = (isPayment || hasGrossAlready)
    ? (explicitAmt > 0 ? explicitAmt : basePrem)
    : (basePrem > 0 ? (basePrem + taxAmt + stampDuty) : basePrem);
  const rawBankRef = tx.reference || tx.sourceRecordId || `REF-${String(tx.id || "").slice(-6).toUpperCase()}`;
  const bankRef = String(rawBankRef).split("|")[0].replace(/^Bank Ref:\s*/i, "").replace(/Source System:.*/i, "").trim();
  const paymentMethod = normalizePaymentMethod(
    tx.paymentMethod || tx.method || (tx.txType === "Direct FPX Settlement" ? "FPX Online Banking" : "Bank Wire / Transfer")
  );
  const paymentStatus = normalizePaymentStatus(tx.status || "Settled");
  const isPending = String(paymentStatus).toLowerCase().includes("pending");

  return (
    <tr
      id={`tx-row-${tx.id}`}
      data-omni-id={`tx-row-${tx.id}`}
      className="border-b border-border last:border-0 hover:bg-muted/20"
    >
      <td className="w-9 2xl:w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-center align-middle" onClick={(e) => e.stopPropagation()}>
        <TableCheckbox
          checked={isSelected}
          onChange={() => onToggleSelect(tx.id)}
        />
      </td>

      {bankingVisibleColumns.includes("rowNum") && (
        <td className="px-4 py-3 align-middle text-sm text-muted-foreground tabular-nums">
          {rowNum}
        </td>
      )}

      {/* Bank Reference */}
      {bankingVisibleColumns.includes("bankRef") && (
        <td className="px-4 py-3 align-middle font-mono text-xs text-muted-foreground overflow-hidden" style={getColStyle("Bank Ref")}>
          <div className="truncate font-mono" title={bankRef}>
            {bankRef}
          </div>
        </td>
      )}

      {/* Client */}
      {bankingVisibleColumns.includes("client") && (
        <td className="px-4 py-3 align-middle overflow-hidden" style={getColStyle("Client")} data-privacy="client">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClientAvatar
              name={tx.clientName}
              photo={tx.clientPhoto}
            />
            <span className="text-sm font-medium truncate text-foreground" title={tx.clientName || "Unknown client"}>
              {tx.clientName || "Unknown client"}
            </span>
          </div>
        </td>
      )}

      {/* Policy No */}
      {bankingVisibleColumns.includes("policyNo") && (
        <td className="px-4 py-3 align-middle text-sm font-mono overflow-hidden" style={getColStyle("Policy No.")}>
          <div className="flex flex-col min-w-0">
            <span className="truncate font-mono font-medium text-foreground" title={tx.policyNo || tx.policyNumber || "—"}>
              {tx.policyNo || tx.policyNumber || "—"}
            </span>
            {tx.carrierPolicyNo ? (
              <div className="flex items-center gap-1 mt-0.5 min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-primary/10 text-primary shrink-0 border border-primary/20">
                  Carrier
                </span>
                <span className="text-[11px] text-muted-foreground truncate font-mono" title={tx.carrierPolicyNo}>
                  {tx.carrierPolicyNo}
                </span>
              </div>
            ) : null}
          </div>
        </td>
      )}

      {/* Payment Method */}
      {bankingVisibleColumns.includes("paymentMode") && (
        <td className="px-4 py-3 align-middle overflow-hidden" style={getColStyle("Payment Mode")}>
          <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-muted/60 text-foreground border border-border/60 inline-flex items-center gap-1.5 max-w-full" title={paymentMethod}>
            <CurrencyDollar size={13} className="text-emerald-400 shrink-0" />
            <span className="truncate">{paymentMethod}</span>
          </span>
        </td>
      )}

      {/* Total Invoiced & Paid (with Tax) */}
      {bankingVisibleColumns.includes("totalInvoiced") && (
        <td className="px-4 py-3 align-middle whitespace-nowrap" style={getColStyle("Total Invoiced (Inc. Tax)")} data-privacy="amount">
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-emerald-400 tabular-nums">
              {fmt(totalInvoiced)}
            </span>
            <span className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
              {isPayment ? (
                tx.premium && tx.amount && Math.abs(Number(tx.amount) - Number(tx.premium)) > 0.01 ? (
                  `Base: ${fmt(tx.premium)} · Tax: ${fmt(Number(tx.amount) - Number(tx.premium))}`
                ) : (
                  `Settled: ${fmt(totalInvoiced)}`
                )
              ) : (
                `Base: ${fmt(basePrem)} · Tax: ${fmt(taxAmt)}`
              )}
            </span>
          </div>
        </td>
      )}

      {/* Payment Date */}
      {bankingVisibleColumns.includes("paymentDate") && (
        <td className="px-4 py-3 align-middle text-sm text-muted-foreground whitespace-nowrap" style={getColStyle("Payment Date")} data-privacy="date">
          <span className="tabular-nums">{fmtDate(tx.date || tx.effectiveDate || tx.startDate || tx.createdAt)}</span>
        </td>
      )}

      {/* Status */}
      {bankingVisibleColumns.includes("status") && (
        <td className="px-4 py-3 align-middle whitespace-nowrap" style={getColStyle("Status")}>
          <StatusBadge status={paymentStatus === "Pending Payment" ? "Pending" : paymentStatus} />
        </td>
      )}

      {/* Action */}
      {bankingVisibleColumns.includes("actions") && (
        <td className="px-3 py-2.5 align-middle text-center whitespace-nowrap">
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenPaymentModal(tx, rowNum, totalInvoiced, taxAmt, stampDuty, bankRef, paymentMethod)}
              title="Record or Edit Client Payment Details"
              aria-label="Edit Payment Details"
              className="flex items-center justify-center w-7 h-7 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer transition-colors"
            >
              <PencilSimple size={14} weight="bold" />
            </button>

            {!isPending && (
              <button
                type="button"
                onClick={() => onOpenReceipt(tx, rowNum, totalInvoiced, taxAmt, stampDuty, bankRef, paymentMethod)}
                title="Print Official Payment Receipt"
                aria-label="Print Official Payment Receipt"
                className="flex items-center justify-center w-7 h-7 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
              >
                <Printer size={14} />
              </button>
            )}
          </div>
        </td>
      )}
    </tr>
  );
});

const LedgerRow = memo(function LedgerRow({
  journal,
  rowNum,
  isSelected,
  onToggleSelect,
  isExpanded,
  onToggleExpand,
  ledgerVisibleColumns,
  fmt,
  policyMap,
  clientMap,
  onOpenClientInstallments,
}) {
  const isBalanced =
    journal.isBalanced === 1 ||
    journal.isBalanced === true ||
    Math.abs(Number(journal.totalDebit) - Number(journal.totalCredit)) < 0.01;
  const itemsCount = (journal.items || []).length;
  const refType = journal.referenceType || "MANUAL";

  const resolvedPolicy = policyMap.get(String(journal.referenceId)) || null;
  const resolvedClientId = resolvedPolicy?.clientId || journal.clientId;
  const resolvedClient = resolvedClientId ? clientMap.get(String(resolvedClientId)) : null;
  const clientDisplayName = resolvedClient?.displayName || resolvedClient?.name || resolvedPolicy?.clientName || "Client";

  const hasInstallments = Boolean(
    resolvedClientId && (
      journal.description?.toLowerCase().includes("installment") ||
      journal.referenceId?.includes("INS-") ||
      journal.referenceType === "INSTALLMENT"
    )
  );

  return (
    <Fragment key={journal.id}>
      <tr
        onClick={() => onToggleExpand(journal.id)}
        className={`border-b border-border last:border-0 hover:bg-muted/30 text-xs cursor-pointer select-none ${
          isExpanded ? "bg-muted/20 border-border/80" : ""
        }`}
      >
        <td
          className="px-4 py-3 align-middle"
          onClick={(e) => e.stopPropagation()}
        >
          <TableCheckbox
            checked={isSelected}
            onChange={() => onToggleSelect(journal.id)}
          />
        </td>

        {ledgerVisibleColumns.includes("rowNum") && (
          <td className="px-4 py-3 align-middle text-xs text-muted-foreground tabular-nums font-mono">
            {rowNum}
          </td>
        )}

        {ledgerVisibleColumns.includes("voucherNo") && (
          <td className="px-4 py-3 align-middle whitespace-nowrap">
            <span className="font-mono text-xs font-semibold text-white tracking-wide">
              {journal.entryNumber || `JRN-${String(journal.id).slice(-6)}`}
            </span>
          </td>
        )}

        {ledgerVisibleColumns.includes("postingDate") && (
          <td className="px-4 py-3 align-middle text-muted-foreground whitespace-nowrap font-medium">
            {fmtDate(journal.entryDate || journal.createdAt)}
          </td>
        )}

        {ledgerVisibleColumns.includes("refType") && (
          <td className="px-4 py-3 align-middle whitespace-nowrap">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border tracking-wide uppercase ${
                refType === "POLICY_BIND" || refType === "POLICY_INCEPTION"
                  ? "bg-cyan-500/15 text-cyan-400 border-cyan-500/30"
                  : refType === "ENDORSEMENT"
                  ? "bg-violet-500/15 text-violet-300 border-violet-500/30"
                  : refType === "CLIENT_PAYMENT"
                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                  : refType === "COMMISSION_RECEIPT"
                  ? "bg-blue-500/15 text-blue-400 border-blue-500/30"
                  : "bg-muted text-muted-foreground border-border"
              }`}
            >
              {refType === "POLICY_BIND" || refType === "POLICY_INCEPTION"
                ? "Policy Bind"
                : refType === "ENDORSEMENT"
                ? "Endorsement"
                : refType.replace(/_/g, " ")}
            </span>
          </td>
        )}

        {ledgerVisibleColumns.includes("narrative") && (
          <td className="px-4 py-3 align-middle max-w-sm">
            <div className="flex flex-col min-w-0">
              <span className="text-foreground font-medium truncate text-xs" title={journal.description}>
                {journal.description || "General Ledger Journal Entry"}
              </span>
              {journal.referenceId && !journal.referenceId.startsWith("POL-178") && !journal.referenceId.startsWith("POL-179") && (
                <span className="text-[10px] text-muted-foreground font-mono mt-0.5 truncate">
                  Ref: {journal.referenceId}
                </span>
              )}
            </div>
          </td>
        )}

        {ledgerVisibleColumns.includes("totalAmount") && (
          <td className="px-4 py-3 align-middle text-left whitespace-nowrap" data-privacy="amount">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-emerald-400 tabular-nums font-mono">
                {fmt(journal.totalDebit || journal.totalCredit || 0)}
              </span>
              <span className="text-[10px] text-muted-foreground font-mono mt-0.5">
                {isBalanced ? "Dr = Cr Balanced" : `Dr ${fmt(journal.totalDebit)} · Cr ${fmt(journal.totalCredit)}`}
              </span>
            </div>
          </td>
        )}

        {ledgerVisibleColumns.includes("status") && (
          <td className="px-4 py-3 align-middle whitespace-nowrap text-left">
            {isBalanced ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shadow-2xs">
                <CheckCircle size={11} weight="fill" /> Balanced
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-destructive/10 text-destructive border border-destructive/25 shadow-2xs">
                <WarningCircle size={11} weight="fill" /> Mismatch
              </span>
            )}
          </td>
        )}

        {ledgerVisibleColumns.includes("actions") && (
          <td
            className="px-4 py-3 align-middle text-left whitespace-nowrap"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-start gap-1.5">
              <button
                type="button"
                onClick={() => onToggleExpand(journal.id)}
                className={`inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-semibold leading-none border transition-all cursor-pointer select-none shadow-2xs ${
                  isExpanded
                    ? "bg-violet-500/15 text-violet-300 border-violet-500/35 hover:bg-violet-500/25"
                    : "bg-muted/40 hover:bg-muted/80 text-foreground/90 border-border/80 hover:border-border hover:text-white"
                }`}
                title={isExpanded ? "Collapse ledger account lines" : "Expand double-entry ledger allocation lines"}
              >
                {isExpanded ? (
                  <CaretDown size={12} weight="bold" className="text-violet-400 shrink-0" />
                ) : (
                  <CaretRight size={12} weight="bold" className="text-muted-foreground shrink-0" />
                )}
                <span className="leading-none">{isExpanded ? "Close" : "Lines"}</span>
                <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded bg-muted/80 text-[10px] font-mono font-bold text-muted-foreground border border-border/40 leading-none">
                  {itemsCount}
                </span>
              </button>

              {hasInstallments && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenClientInstallments(resolvedClientId, resolvedPolicy);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-semibold leading-none bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-all cursor-pointer select-none shadow-2xs"
                  title={`Jump to ${clientDisplayName}'s Installments in Client Profile`}
                >
                  <CalendarBlank size={12} weight="bold" className="shrink-0" />
                  <span className="leading-none">Plan</span>
                </button>
              )}
            </div>
          </td>
        )}
      </tr>

      {isExpanded && (
        <tr className="bg-muted/15 border-b border-border">
          <td colSpan={ledgerVisibleColumns.length + 1} className="px-6 py-4 bg-muted/20">
            <div className="rounded-xl border border-border/80 bg-card p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-2.5 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-violet-500/10 text-violet-400 flex items-center justify-center border border-violet-500/20">
                    <Bank size={15} weight="bold" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-foreground flex items-center gap-2">
                      <span>General Ledger Double-Entry Allocation</span>
                      <span className="font-mono text-xs text-white font-semibold">
                        {journal.entryNumber || `JRN-${String(journal.id).slice(-6)}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {journal.description || "Double-entry allocation"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted border border-border text-muted-foreground">
                    {itemsCount} Account Lines
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                      isBalanced
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                        : "bg-destructive/10 text-destructive border-destructive/25"
                    }`}
                  >
                    {isBalanced ? <CheckCircle size={12} weight="fill" /> : <WarningCircle size={12} weight="fill" />}
                    <span>{isBalanced ? "Balanced Parity" : "Dr / Cr Mismatch"}</span>
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border/60">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/40 border-b border-border/60 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      <th className="px-3.5 py-2 w-28">Account Code</th>
                      <th className="px-3.5 py-2 w-64">Account Title</th>
                      <th className="px-3.5 py-2">Narrative / Line Item Remarks</th>
                      <th className="px-3.5 py-2 w-36 text-right">Debit (Dr)</th>
                      <th className="px-3.5 py-2 w-36 text-right">Credit (Cr)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-mono">
                    {(journal.items || []).map((it, iIdx) => {
                      const debitVal = Number(it.debit || 0);
                      const creditVal = Number(it.credit || 0);
                      const acctCode = String(it.accountCode || "");
                      const fallbackName =
                        acctCode === "1010" ? "Client Trust Bank Account" :
                        acctCode === "1020" ? "Operating Bank Account" :
                        acctCode === "1200" ? "Accounts Receivable (Client Premium)" :
                        acctCode === "2010" ? "Underwriter Payables (Gross Premium)" :
                        acctCode === "2020" ? "Insurance Premium Tax Payable" :
                        acctCode === "2030" ? "Statutory Stamp Duty Payable" :
                        acctCode === "4010" ? "Brokerage Commission Revenue" :
                        "General Ledger Account";

                      return (
                        <tr key={it.id || iIdx} className="hover:bg-muted/20">
                          <td className="px-3.5 py-2.5 font-bold text-foreground">
                            <span className="px-2 py-0.5 rounded bg-muted border border-border text-foreground font-mono">
                              {acctCode}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 font-sans font-medium text-foreground">
                            {it.accountName || fallbackName}
                          </td>
                          <td className="px-3.5 py-2.5 font-sans text-muted-foreground">
                            {it.description || journal.description || "—"}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-bold text-emerald-400 tabular-nums" data-privacy="amount">
                            {debitVal > 0 ? fmt(debitVal) : <span className="text-muted-foreground/40 font-normal">—</span>}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-bold text-blue-400 tabular-nums" data-privacy="amount">
                            {creditVal > 0 ? fmt(creditVal) : <span className="text-muted-foreground/40 font-normal">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/50 border-t-2 border-border font-mono text-xs font-bold">
                      <td colSpan={3} className="px-3.5 py-2.5 text-right uppercase tracking-wider font-sans text-[11px] text-muted-foreground">
                        Voucher Settlement Total:
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-emerald-400 underline decoration-double underline-offset-4" data-privacy="amount">
                        {fmt(journal.totalDebit || 0)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-blue-400 underline decoration-double underline-offset-4" data-privacy="amount">
                        {fmt(journal.totalCredit || 0)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
});

// ─── Main Component ───────────────────────────────────────────────────────────
export default function PolicyTransactions({
  isActive = true,
  setActivePage,
  setViewingClient,
  setSelectedClient,
  setClientBreadcrumbSource,
  setClientViewTab,
  initialViewMode = "lifecycle",
}) {
  const { fmt, symbol } = useCurrency();
  const { settings, regionPreset } = useSettings();
  const regionMeta = useMemo(() => getActiveExportRegionMeta(settings, regionPreset), [settings, regionPreset]);
  const countryCode = regionMeta.code;
  const storeTxnsRaw = useAppStore((s) => s.transactions);
  const policiesRaw = useAppStore((s) => s.policies);
  const clientsRaw = useAppStore((s) => s.clients);
  const addTransaction = useAppStore((s) => s.addTransaction);
  const updatePolicy = useAppStore((s) => s.updatePolicy);
  const setActivityFocus = useAppStore((s) => s.setActivityFocus);

  // Installment entities tracking for instantaneous 1-click jumps
  const [installmentClientIds, setInstallmentClientIds] = useState(new Set());
  const [installmentPolicyIds, setInstallmentPolicyIds] = useState(new Set());
  const [allInstallments, setAllInstallments] = useState([]);
  const [showExportModal, setShowExportModal] = useState(false);
  const [isCustomExportModalOpen, setIsCustomExportModalOpen] = useState(false);
  const [showReconcileModal, setShowReconcileModal] = useState(false);

  const storeTxns = useMemo(
    () => (storeTxnsRaw ?? []).filter((t) => t && t.id),
    [storeTxnsRaw]
  );
  const policies = useMemo(
    () => {
      if (!isActive) return [];
      return (policiesRaw ?? []).filter((p) => p && p.id);
    },
    [policiesRaw, isActive]
  );
  const clients = useMemo(
    () => {
      if (!isActive) return [];
      return (clientsRaw ?? []).filter((c) => c && c.id);
    },
    [clientsRaw, isActive]
  );

  const reloadAllData = async (force = false) => {
    try {
      const state = useAppStore.getState();
      const needsTransactions = force || !state.transactions || state.transactions.length === 0;

      const promises = [];
      const { dbGetTransactions, dbGetAllInstallments } = await import("../db/queries");

      if (needsTransactions) promises.push(dbGetTransactions().then((txs) => ({ type: "transactions", data: txs })));
      promises.push(dbGetAllInstallments().then((insts) => ({ type: "installments", data: insts })));

      const results = await Promise.all(promises);
      const updates = {};
      let insts = null;
      for (const res of results) {
        if (res.type === "transactions" && Array.isArray(res.data) && res.data.length > 0) updates.transactions = res.data;
        if (res.type === "installments") insts = res.data;
      }

      if (Object.keys(updates).length > 0) {
        useAppStore.setState(updates);
      }

      if (Array.isArray(insts)) {
        setAllInstallments(insts);
        const cIds = new Set();
        const pIds = new Set();
        insts.forEach((inst) => {
          if (inst?.clientId) cIds.add(String(inst.clientId));
          if (inst?.policyId) pIds.add(String(inst.policyId));
        });
        setInstallmentClientIds(cIds);
        setInstallmentPolicyIds(pIds);
      }

      if (viewMode === "ledger") {
        await loadLedgerData();
      }
    } catch (err) {
      console.warn("[PolicyTransactions] failed to reload data:", err);
    }
  };

  // 1-Click Direct Jump to Client's Installments Tab in ClientView
  const handleOpenClientInstallments = (clientOrId, policyOrId) => {
    if (!clientOrId && !policyOrId) return;

    let targetClientId = typeof clientOrId === "object" ? clientOrId?.id : clientOrId;
    let targetClient = typeof clientOrId === "object" ? clientOrId : null;

    if (!targetClientId && policyOrId) {
      const polId = typeof policyOrId === "object" ? policyOrId?.id : policyOrId;
      const foundPol = policies.find((p) => p.id === polId || p.policyNumber === polId || p.policyNo === polId);
      if (foundPol) {
        targetClientId = foundPol.clientId;
      }
    }

    if (!targetClient && targetClientId) {
      targetClient = clients.find((c) => String(c.id) === String(targetClientId) || String(c.clientNumber) === String(targetClientId));
    }

    if (targetClientId) {
      if (typeof setClientViewTab === "function") {
        setClientViewTab("installments");
      }
      if (typeof setClientBreadcrumbSource === "function") {
        setClientBreadcrumbSource(
          viewMode === "banking" ? "CashReceipts" : viewMode === "ledger" ? "GeneralLedger" : "PolicyLifecycle"
        );
      }
      if (typeof setSelectedClient === "function" && targetClient) {
        setSelectedClient(targetClient);
      }
      if (typeof setViewingClient === "function") {
        setViewingClient(targetClient || targetClientId);
      }
      useAppStore.getState().setActiveClientId?.(targetClientId);
      if (typeof setActivePage === "function") {
        setActivePage("ClientView");
      } else {
        useAppStore.getState().setActivePage?.("ClientView");
      }
    }
  };

  const [lifecycleTab, setLifecycleTab] = useState("All");
  const [bankingTab, setBankingTab] = useState(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_subtab) {
      const s = String(window.__pelsure_target_subtab).toLowerCase();
      if (s.includes("settled")) return "Settled";
      if (s.includes("pending")) return "Pending";
      if (s.includes("all")) return "All";
    }
    return "All";
  });
  const [bankingPaymentMode, setBankingPaymentMode] = useState("All Modes");
  const [ledgerTab, setLedgerTab] = useState(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_subtab) {
      const s = String(window.__pelsure_target_subtab).toLowerCase();
      if (s.includes("binds")) return "Policy Binds";
      if (s.includes("payments")) return "Client Payments";
      if (s.includes("endorsements")) return "Endorsements";
      if (s.includes("all")) return "All";
    }
    return "All";
  });
  const viewMode = initialViewMode || "lifecycle"; // "lifecycle" | "banking" | "ledger"

  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1920
  );

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isSmallScreen = windowWidth < 1600;

  const activeTab = viewMode === "lifecycle" ? lifecycleTab : viewMode === "banking" ? bankingTab : ledgerTab;
  const currentTabs = isSmallScreen
    ? (viewMode === "lifecycle" ? COMPACT_LIFECYCLE_PRIMARY_TABS : viewMode === "banking" ? COMPACT_BANKING_PRIMARY_TABS : COMPACT_LEDGER_PRIMARY_TABS)
    : (viewMode === "lifecycle" ? WIDE_LIFECYCLE_PRIMARY_TABS : viewMode === "banking" ? WIDE_BANKING_PRIMARY_TABS : WIDE_LEDGER_PRIMARY_TABS);
  const currentMoreTabs = isSmallScreen
    ? (viewMode === "lifecycle" ? COMPACT_LIFECYCLE_MORE_TABS : viewMode === "banking" ? COMPACT_BANKING_MORE_TABS : COMPACT_LEDGER_MORE_TABS)
    : (viewMode === "lifecycle" ? WIDE_LIFECYCLE_MORE_TABS : viewMode === "banking" ? WIDE_BANKING_MORE_TABS : WIDE_LEDGER_MORE_TABS);

  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_policy_tx_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_LIFECYCLE_COLUMNS : COMPACT_LIFECYCLE_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    setVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_policy_tx_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("policyTransactions", nextCols);
    } catch (_) {}
  };

  const [bankingVisibleColumns, setBankingVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_banking_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_BANKING_COLUMNS : COMPACT_BANKING_COLUMNS;
  });

  const setBankingVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(bankingVisibleColumns) : cols;
    setBankingVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_banking_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("bankingTransactions", nextCols);
    } catch (_) {}
  };

  const [ledgerVisibleColumns, setLedgerVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_ledger_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_LEDGER_COLUMNS : COMPACT_LEDGER_COLUMNS;
  });

  const setLedgerVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(ledgerVisibleColumns) : cols;
    setLedgerVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_ledger_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("ledgerEntries", nextCols);
    } catch (_) {}
  };

  const [journalEntries, setJournalEntries] = useState([]);
  const [trialBalance, setTrialBalance] = useState(null);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const getJournalEntries = useAppStore((s) => s.getJournalEntries);
  const getTrialBalance = useAppStore((s) => s.getTrialBalance);
  const exportGeneralLedgerCsv = useAppStore((s) => s.exportGeneralLedgerCsv);
  const showNotification = useAppStore((s) => s.showNotification);
  const handleExportGlCsvRef = useRef(null);

  const loadLedgerData = async () => {
    setLoadingLedger(true);
    try {
      try {
        const { dbSyncMissingCommissionJournals } = await import("../db/queries");
        await dbSyncMissingCommissionJournals();
      } catch (syncErr) {
        console.warn("[PolicyTransactions] dbSyncMissingCommissionJournals warning:", syncErr);
      }

      const [entries, tb] = await Promise.all([
        typeof getJournalEntries === "function" ? getJournalEntries(200) : dbGetJournalEntries(200),
        typeof getTrialBalance === "function" ? getTrialBalance() : dbGetTrialBalance(),
      ]);
      setJournalEntries(Array.isArray(entries) ? entries : []);
      setTrialBalance(tb);
    } catch (err) {
      console.error("[PolicyTransactions] Load ledger error, falling back to direct db queries:", err);
      try {
        const [directEntries, directTb] = await Promise.all([
          dbGetJournalEntries(200),
          dbGetTrialBalance(),
        ]);
        setJournalEntries(Array.isArray(directEntries) ? directEntries : []);
        setTrialBalance(directTb);
      } catch (fbErr) {
        console.error("[PolicyTransactions] Direct db queries also failed:", fbErr);
      }
    } finally {
      setLoadingLedger(false);
    }
  };

  // Initial load of all transaction, policy, and installment data on mount
  useEffect(() => {
    if (!isActive) return;
    reloadAllData();
  }, [isActive]);

  useEffect(() => {
    if (!isActive) return;
    if (viewMode === "ledger") {
      loadLedgerData();
    }
  }, [isActive, viewMode]);

  // Listen for Omni-Search quick triggers and subtab switches
  useEffect(() => {
    if (!isActive) return;
    if (typeof window !== "undefined" && window.__pelsure_target_subtab) {
      const sub = String(window.__pelsure_target_subtab).toLowerCase();
      window.__pelsure_target_subtab = null;
      if (viewMode === "banking") {
        if (sub.includes("settled")) setBankingTab("Settled");
        else if (sub.includes("pending")) setBankingTab("Pending");
        else if (sub.includes("all")) setBankingTab("All");
      } else if (viewMode === "ledger") {
        if (sub.includes("binds")) setLedgerTab("Policy Binds");
        else if (sub.includes("payments")) setLedgerTab("Client Payments");
        else if (sub.includes("commission")) setLedgerTab("Commission Receipts");
        else if (sub.includes("endorsements")) setLedgerTab("Endorsements");
        else if (sub.includes("all")) setLedgerTab("All");
      }
    }

    const handleOpenPayment = () => {
      setPaymentModalTx({
        id: "",
        policyId: "",
        clientId: "",
        policyNo: "",
        clientName: "",
        premium: 0,
        amount: 0,
        paymentMethod: "FPX Online Banking",
        reference: "",
        effectiveDate: new Date().toISOString().split("T")[0],
        status: "Settled",
      });
    };
    const handleOpenReconcile = () => setShowReconcileModal(true);
    const handleOpenExport = () => setShowExportModal(true);
    const handleExportGl = () => {
      if (typeof handleExportGlCsvRef.current === "function") {
        handleExportGlCsvRef.current();
      } else if (typeof exportGeneralLedgerCsv === "function") {
        exportGeneralLedgerCsv();
      }
    };
    const handleSubtabSwitch = (e) => {
      const sub = e.detail?.subtabId;
      if (!sub) return;
      if (viewMode === "banking") {
        if (sub.includes("settled")) setBankingTab("Settled");
        else if (sub.includes("pending")) setBankingTab("Pending");
        else if (sub.includes("all")) setBankingTab("All");
      } else if (viewMode === "ledger") {
        if (sub.includes("binds")) setLedgerTab("Policy Binds");
        else if (sub.includes("payments")) setLedgerTab("Client Payments");
        else if (sub.includes("commission")) setLedgerTab("Commission Receipts");
        else if (sub.includes("endorsements")) setLedgerTab("Endorsements");
        else if (sub.includes("all")) setLedgerTab("All");
      }
    };

    window.addEventListener("pelsure-open-payment-modal", handleOpenPayment);
    window.addEventListener("pelsure-open-reconcile-modal", handleOpenReconcile);
    window.addEventListener("pelsure-open-export-modal", handleOpenExport);
    window.addEventListener("pelsure-export-gl-csv", handleExportGl);
    window.addEventListener("pelsure-subtab-switch", handleSubtabSwitch);

    return () => {
      window.removeEventListener("pelsure-open-payment-modal", handleOpenPayment);
      window.removeEventListener("pelsure-open-reconcile-modal", handleOpenReconcile);
      window.removeEventListener("pelsure-open-export-modal", handleOpenExport);
      window.removeEventListener("pelsure-export-gl-csv", handleExportGl);
      window.removeEventListener("pelsure-subtab-switch", handleSubtabSwitch);
    };
  }, [isActive, viewMode, exportGeneralLedgerCsv]);

  const ledgerMetrics = useMemo(() => {
    let trustDebits = 0;
    let commissionCredits = 0;
    for (const j of journalEntries) {
      for (const it of (j.items || [])) {
        if (String(it.accountCode) === "1010") {
          trustDebits += Number(it.debit || 0);
        }
        if (String(it.accountCode) === "4010") {
          commissionCredits += Number(it.credit || 0);
        }
      }
    }
    return {
      totalVouchers: journalEntries.length,
      trustDebits,
      commissionCredits,
      isBalanced: trialBalance ? trialBalance.isBalanced : true,
    };
  }, [journalEntries, trialBalance]);

  const regionalStandards = useMemo(() => {
    switch (countryCode) {
      case "MY":
        return {
          trustBadge: "BNM Trust Account",
          trustDesc: "Segregated fiduciary trust (BNM)",
          operatingBadge: "Office Operating",
          complianceBadge: "BNM & MFRS Compliant",
          statutoryNote: "Bank Negara MFRS",
        };
      case "SG":
        return {
          trustBadge: "MAS Insurance Trust",
          trustDesc: "Segregated insurance trust (MAS)",
          operatingBadge: "Office Operating",
          complianceBadge: "MAS & SFRS Compliant",
          statutoryNote: "MAS Ins. Act & SFRS",
        };
      case "IN":
        return {
          trustBadge: "IRDAI Client Escrow",
          trustDesc: "Designated client account (IRDAI)",
          operatingBadge: "Office Operating",
          complianceBadge: "IRDAI & Ind AS Compliant",
          statutoryNote: "IRDAI & Ind AS Rules",
        };
      case "UK":
      case "GB":
        return {
          trustBadge: "FCA Client Money Trust",
          trustDesc: "Segregated CASS 5 trust",
          operatingBadge: "Office Operating",
          complianceBadge: "FCA & FRS 102 Compliant",
          statutoryNote: "CASS 5 & FRS 102",
        };
      case "AE":
        return {
          trustBadge: "CBUAE Client Escrow",
          trustDesc: "Segregated broker escrow (CBUAE)",
          operatingBadge: "Office Operating",
          complianceBadge: "CBUAE & IFRS Compliant",
          statutoryNote: "CBUAE / DIFC Rules",
        };
      case "US":
        return {
          trustBadge: "Fiduciary Escrow Account",
          trustDesc: "Segregated premium escrow",
          operatingBadge: "Operating Account",
          complianceBadge: "US GAAP Compliant",
          statutoryNote: "DOI & GAAP Standard",
        };
      default:
        return {
          trustBadge: "Fiduciary Trust",
          trustDesc: "Segregated fiduciary trust account",
          operatingBadge: "Office Operating",
          complianceBadge: "IFRS & GAAP Compliant",
          statutoryNote: "Double-Entry Standard",
        };
    }
  }, [countryCode]);

  const handleExportXeroQuickBooks = () => {
    setShowExportModal(true);
  };

  const handleReconcileSuccess = async (result) => {
    await reloadAllData();
    showNotification?.(
      `Reconciled ${result?.clearedInstallmentIds?.length || 0} installments with ${fmt(result?.totalAmountReconciled || 0)} into Trust Account (1010).`,
      "success"
    );
  };
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [selected, setSelected] = useState([]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [sortBy, setSortBy] = useState("Newest First");
  const [historyPolicyId, setHistoryPolicyId] = useState(null);

  // Endorsement Modal State
  const [showEndorseModal, setShowEndorseModal] = useState(false);

  // Record Payment Modal State
  const [paymentModalTx, setPaymentModalTx] = useState(null);

  // Quick Policy Edit (In-Place Admin Correction) Modal State
  const [quickEditState, setQuickEditState] = useState(null);

  const handleOpenQuickEdit = (tx) => {
    if (!tx) return;
    const pol = policies.find((p) => p.id === tx.policyId) || {
      id: tx.policyId,
      policyNumber: tx.policyNo,
      carrierPolicyNo: tx.carrierPolicyNo || tx.policyNo,
      effectiveDate: tx.effectiveDate,
      expiryDate: tx.expiryDate,
      insurer: tx.insurer,
      carrier: tx.carrier || tx.insurer,
      premium: tx.premium,
      grossPremium: tx.premium,
      policyType: tx.policyType,
      clientId: tx.clientId,
    };
    const client = clients.find((c) => c.id === tx.clientId) || {
      displayName: tx.clientName,
      name: tx.clientName,
    };
    setQuickEditState({ policy: pol, transaction: tx, client });
  };

  const handleSaveQuickEdit = async (payload, targetTx) => {
    if (!quickEditState?.policy) return;
    const policyId = quickEditState.policy.id;

    // 1. In-place SQLite policy update (zero new transaction rows added)
    await useAppStore.getState().updatePolicy(policyId, {
      ...payload,
      _skipTransaction: true,
      _administrative: true,
      _isAdministrativeCorrection: true,
    });

    // 2. Also update target transaction if its dates or carrier numbers were corrected
    if (targetTx?.id) {
      await useAppStore.getState().updateTransaction({
        id: targetTx.id,
        effectiveDate: payload.effectiveDate,
        expiryDate: payload.expiryDate,
        carrierPolicyNo: payload.carrierPolicyNo || targetTx.carrierPolicyNo,
        insurer: payload.insurer || targetTx.insurer,
        carrier: payload.carrier || targetTx.carrier,
        note: payload.notes || targetTx.note,
      });
    }

    showNotification?.(`Policy ${quickEditState.policy.policyNumber || "record"} corrected successfully.`, "success");
    setQuickEditState(null);
  };

  const handleDeleteTransaction = async (txId) => {
    try {
      await useAppStore.getState().deleteTransaction(txId);
      showNotification?.("Transaction record removed from ledger.", "info");
    } catch (err) {
      console.error("[PolicyTransactions] Failed to delete transaction:", err);
      showNotification?.("Failed to remove transaction record.", "error");
    }
  };

  // Expanded Journal Voucher Breakdown Rows
  const [expandedJournalIds, setExpandedJournalIds] = useState(() => new Set());
  const toggleJournalExpand = useCallback((id) => {
    setExpandedJournalIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const comparisonDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date;
  }, []);

  const clientMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [clients]);

  const policyMap = useMemo(() => {
    const map = new Map();
    for (const p of policies) {
      if (p && p.id) map.set(String(p.id), p);
    }
    return map;
  }, [policies]);

  // ALL transactions + synthesized fallback for policies missing transaction log
  const allTxns = useMemo(() => {
    if (!isActive || viewMode === "ledger") return [];

    const recordedPolicyIds = new Set(
      storeTxns.map((t) => String(t.policyId || "")).filter(Boolean)
    );

    const mappedTxns = storeTxns.map((t) => {
      const pol = policyMap.get(String(t.policyId));
      const client = clientMap.get(String(t.clientId || pol?.clientId));

      const clientName =
        t.clientName ||
        client?.displayName ||
        client?.fullName ||
        client?.name ||
        pol?.clientName ||
        "Unknown";

      const clientPhoto = client?.photo || client?.profilePhoto || null;
      const insurer =
        t.insurer ||
        t.carrier ||
        pol?.insurer ||
        pol?.carrier ||
        pol?.insurerName ||
        "—";

      const policyNo =
        t.policyNo ||
        t.policyNumber ||
        pol?.policyNo ||
        pol?.policyNumber ||
        "—";

      const carrierPolicyNo =
        t.carrierPolicyNo ||
        t.carrier_policy_no ||
        pol?.carrierPolicyNo ||
        pol?.carrier_policy_no ||
        pol?.data?.carrierPolicyNo ||
        "";

      const policyType =
        t.policyType || pol?.policyType
          ? normalizePolicyTypeLabel(t.policyType || pol?.policyType)
          : "—";

      const paymentDate = t.date || t.effectiveDate || null;
      const startDate =
        paymentDate || pol?.effectiveDate || pol?.startDate || null;
      const endDate =
        t.expiryDate || pol?.expiryDate || pol?.endDate || null;
      const rawPrem = Number(t.premium);
      const rawAmt = Number(t.amount);
      const rawGross = Number(t.grossPremium);
      const rawNet = Number(t.netPremium);
      const polPrem = Number(pol?.premium);
      const premium =
        rawPrem > 0
          ? rawPrem
          : rawAmt > 0
          ? rawAmt
          : rawGross > 0
          ? rawGross
          : rawNet > 0
          ? rawNet
          : polPrem > 0
          ? polPrem
          : 0;

      const noteStr = String(t.note || t.description || "");
      const rawType = t.txType || t.type || t.event;
      let canonicalType = normalizeTransactionType(rawType);
      if (
        canonicalType === "Debit Note" ||
        canonicalType === "New Business" ||
        canonicalType === "Adjustment" ||
        !rawType
      ) {
        if (
          String(t.reference || "").toUpperCase().startsWith("END-") ||
          String(t.sourceRecordId || "").toUpperCase().startsWith("END-") ||
          String(t.endorsementNo || "").toUpperCase().startsWith("END-") ||
          noteStr.startsWith("Endorsement:") ||
          noteStr.startsWith("Endorsement applied:")
        ) {
          canonicalType = "Endorsement";
        }
      }

      let parsedMode = null;
      if (noteStr.includes("Payment Mode:")) {
        parsedMode = noteStr.split("Payment Mode:")[1]?.split("|")[0]?.trim();
      } else if (noteStr.includes("Mode:")) {
        parsedMode = noteStr.split("Mode:")[1]?.split("|")[0]?.trim();
      }

      let parsedRef = null;
      if (noteStr.includes("Bank Ref:")) {
        parsedRef = noteStr.split("Bank Ref:")[1]?.split("|")[0]?.trim();
      } else if (noteStr.includes("Ref:")) {
        parsedRef = noteStr.split("Ref:")[1]?.split("|")[0]?.trim();
      }

      let rawRef = t.reference || t.sourceRecordId || parsedRef || "";
      if (rawRef.includes("|")) {
        rawRef = rawRef.split("|")[0].trim();
      }
      if (rawRef.toLowerCase().startsWith("bank ref:")) {
        rawRef = rawRef.replace(/^bank ref:\s*/i, "").trim();
      }

      const reference = rawRef || (t.id ? `REF-${String(t.id).slice(-6).toUpperCase()}` : "REF-AUTO");
      const paymentMethod = t.paymentMethod || parsedMode || (canonicalType === "Payment" ? "FPX Online Banking" : "Bank Wire / Transfer");
      const _ts = Date.parse(paymentDate || t.createdAt || startDate || "") || 0;
      const _prem = Number(premium) || 0;

      return {
        ...t,
        txType: canonicalType,
        clientName,
        clientPhoto,
        insurer,
        policyNo,
        carrierPolicyNo,
        policyType,
        date: paymentDate || startDate,
        effectiveDate: paymentDate || startDate,
        startDate,
        endDate,
        premium: _prem,
        amount: Number(t.amount || premium || 0),
        reference,
        sourceRecordId: t.sourceRecordId || reference,
        endorsementNo: String(reference).startsWith("END-") ? reference : (t.endorsementNo || null),
        paymentMethod,
        note: cleanDocumentDescription(t.note || t.description || t.notes, pol?.data?._rawExtra || t._rawExtra, t.note || t.description || "Policy transaction record."),
        description: cleanDocumentDescription(t.description || t.note || t.notes, pol?.data?._rawExtra || t._rawExtra, t.description || t.note || "Policy transaction record."),
        rawNotes: t.note || t.description || t.notes,
        _rawExtra: pol?.data?._rawExtra || t._rawExtra,
        _ts,
        _prem,
      };
    });

    // Auto-synthesize New Business ledger entry for any policy in store that doesn't have an explicit transaction record
    let unrecordedPolicies = policies.filter((p) => p && p.id && !recordedPolicyIds.has(String(p.id)));

    // Synthesize New Business transactions for all policies without an explicit ledger row

    const missingTxns = unrecordedPolicies.map((p) => {
        const client = clientMap.get(String(p.clientId));
        const clientName =
          p.clientName ||
          client?.displayName ||
          client?.fullName ||
          client?.name ||
          "Unknown";

        const plan = String(p.paymentPlan || p.payment_plan || (p.data && typeof p.data === "object" ? p.data.paymentPlan : "") || "").toUpperCase();
        const isMultiPay = plan !== "" && plan !== "LUMP_SUM" && plan !== "ANNUAL" && plan !== "FULL UPFRONT" && !plan.includes("LUMP");
        const inceptionAmt = Number(p.inceptionAmount || p.inception_amount || (p.data && typeof p.data === "object" ? p.data.inceptionAmount : 0) || 0);
        const gross = Number(p.grossPremium ?? p.premium ?? p.annualPremium ?? 0) || 0;
        const totalDue = Number(p.totalDue ?? p.totalPayable ?? gross);
        const settledAmt = isMultiPay && inceptionAmt > 0 ? inceptionAmt : totalDue;
        const defaultRef = isMultiPay ? `${p.policyNumber || p.policyNo || 'POL'}-INS-01` : (p.policyNumber || p.policyNo || 'REF-AUTO');
        const paymentMethod = p.paymentMethod || "Bank Wire / Transfer";
        const paymentStatus = p.paymentStatus || "Settled";
        const polDate = p.effectiveDate || p.startDate || null;
        const _ts = Date.parse(polDate || p.createdAt || "") || 0;
        const _prem = isMultiPay && inceptionAmt > 0 ? inceptionAmt : gross;

        let derivedTxType = "New Business";
        if (viewMode === "banking") {
          derivedTxType = "Payment";
        } else {
          // Lifecycle mode - derive true lifecycle contract event
          const data = p.data && typeof p.data === "object" ? p.data : {};
          const status = String(p.status || "").toLowerCase();
          const rawTxType = String(data.transactionType || p.businessType || p.business_type || data.business_type || data.process_type || "").trim().toLowerCase();
          const nature = String(data.policyNature || "").trim().toUpperCase();
          const mode = String(p.policy_mode || data.policy_mode || data._rawExtra?.policy_mode || "").trim().toUpperCase();
          const rawExtra = data._rawExtra || {};
          const docNum = String(data.documentNumber || rawExtra.document_number || "");
          const endNo = String(p.endorsementNo || p.endorsement_no || data.endorsementNo || data.endorsement_no || rawExtra.endorsement_no || "");
          const prevPol = String(data.previousPolicyNo || rawExtra.previous_policy_no || "").trim();

          if (status === "cancelled" || p.isCancelled || nature === "C" || nature === "X") {
            derivedTxType = "Cancellation";
          } else if (
            rawTxType === "endorsement" ||
            nature === "E" ||
            docNum.toUpperCase().startsWith("END-") ||
            endNo.toUpperCase().startsWith("END-")
          ) {
            derivedTxType = "Endorsement";
          } else if (
            rawTxType === "renewal" ||
            rawTxType.includes("renew") ||
            mode === "R" ||
            (prevPol && prevPol !== "0" && prevPol !== "—")
          ) {
            derivedTxType = "Renewal";
          } else {
            derivedTxType = "New Business";
          }
        }

        const defaultNote = derivedTxType === "Renewal"
          ? `Policy renewed / Recurring Renewal${isMultiPay ? ` (${plan} Installments)` : ""}`
          : derivedTxType === "Endorsement"
          ? `Policy endorsement applied${isMultiPay ? ` (${plan} Installments)` : ""}`
          : derivedTxType === "Cancellation"
          ? `Policy cancelled / Terminated`
          : `Policy incepted / New Business${isMultiPay ? ` (${plan} Installments)` : ""}`;

        const cleanNote = cleanDocumentDescription(p.notes, p.data?._rawExtra, defaultNote);

        return {
          id: `syn_tx_${p.id}`,
          policyId: p.id,
          clientId: p.clientId,
          txType: derivedTxType,
          type: derivedTxType,
          event: derivedTxType,
          clientName,
          clientPhoto: client?.photo || client?.profilePhoto || null,
          insurer: p.insurer || p.carrier || p.insurerName || "—",
          policyNo: p.policyNumber || p.policyNo || "—",
          carrierPolicyNo: p.carrierPolicyNo || p.carrier_policy_no || p.data?.carrierPolicyNo || "",
          policyType: normalizePolicyTypeLabel(p.policyType),
          date: polDate,
          effectiveDate: polDate,
          startDate: polDate,
          endDate: p.expiryDate || p.endDate || null,
          premium: _prem,
          amount: settledAmt,
          reference: defaultRef,
          sourceRecordId: defaultRef,
          endorsementNo: derivedTxType === "Endorsement" ? (p.endorsementNo || p.endorsement_no || defaultRef) : null,
          paymentMethod,
          status: paymentStatus,
          taxAmount: Number(p.taxAmount || 0),
          stampDuty: Number(p.stampDuty || 0),
          note: cleanNote,
          description: cleanNote,
          rawNotes: p.notes,
          _rawExtra: p.data?._rawExtra,
          createdAt: p.createdAt || new Date().toISOString(),
          updatedAt: p.updatedAt || new Date().toISOString(),
          _ts,
          _prem,
        };
      });

    return [...mappedTxns, ...missingTxns];
  }, [isActive, viewMode, storeTxns, policies, clientMap, policyMap, debouncedSearch]);

  const transactions = allTxns;

  const trendStats = useMemo(() => {
    if (viewMode === "ledger") {
      return {
        total: { label: "0%", tone: "neutral" },
        newBusiness: { label: "0%", tone: "neutral" },
        endorsements: { label: "0%", tone: "neutral" },
        premium: { label: "0%", tone: "neutral" },
        currentNew: 0,
        currentEndorse: 0,
        currentPrem: 0,
      };
    }

    const toTrend = (currentValue, previousValue) => {
      if (previousValue === 0) {
        if (currentValue === 0) return { label: "0%", tone: "neutral" };
        return { label: "+100%", tone: "positive" };
      }
      const change = ((currentValue - previousValue) / previousValue) * 100;
      return {
        label: `${change >= 0 ? "+" : ""}${Math.abs(change).toFixed(Math.abs(change) >= 10 ? 0 : 1)}%`,
        tone: change >= 0 ? "positive" : "negative",
      };
    };

    const compDateMs = comparisonDate.getTime();
    const compStartMs = compDateMs - (30 * 24 * 60 * 60 * 1000);

    let prevCount = 0;
    let prevNew = 0;
    let prevRenew = 0;
    let prevEndorse = 0;
    let prevPrem = 0;

    let currentNew = 0;
    let currentRenew = 0;
    let currentEndorse = 0;
    let currentCancel = 0;
    let currentPrem = 0;

    const len = transactions.length;
    for (let i = 0; i < len; i++) {
      const t = transactions[i];
      const isNew = t.txType === "New Business";
      const isRenew = t.txType === "Renewal";
      const isEndorse = t.txType === "Endorsement";
      const isCancel = t.txType === "Cancellation";
      const mult = getTxMultiplier(t.txType);
      const premVal = (Number(t.premium) || 0) * mult;

      if (isNew) currentNew++;
      if (isRenew) currentRenew++;
      if (isEndorse) currentEndorse++;
      if (isCancel) currentCancel++;
      currentPrem += premVal;

      const dMs = t._ts;
      if (dMs && dMs > compStartMs && dMs <= compDateMs) {
        prevCount++;
        if (isNew) prevNew++;
        if (isRenew) prevRenew++;
        if (isEndorse) prevEndorse++;
        prevPrem += premVal;
      }
    }

    return {
      total: toTrend(len, prevCount),
      newBusiness: toTrend(currentNew, prevNew),
      renewals: toTrend(currentRenew, prevRenew),
      endorsements: toTrend(currentEndorse, prevEndorse),
      premium: toTrend(currentPrem, prevPrem),
      currentNew,
      currentRenew,
      currentEndorse,
      currentCancel,
      currentPrem,
    };
  }, [transactions, comparisonDate, viewMode]);

  const bankingKpis = useMemo(() => {
    if (viewMode !== "banking") {
      return {
        totalReceipts: 0,
        settledCount: 0,
        pendingCount: 0,
        totalGrossVolume: 0,
      };
    }

    const totalReceipts = transactions.length;
    let settledCount = 0;
    let pendingCount = 0;
    let totalGrossVolume = 0;

    for (let i = 0; i < totalReceipts; i++) {
      const t = transactions[i];
      const normStatus = normalizePaymentStatus(t.status);
      if (normStatus === "Settled") {
        settledCount++;
      } else if (normStatus === "Pending Payment") {
        pendingCount++;
      }

      const isPayment = t.txType === "Payment" || t.type === "Payment";
      const explicitAmt = Number(t.amount || 0);
      const explicitPrem = Number(t.premium || 0);
      const hasGrossAlready = explicitAmt > explicitPrem && explicitPrem > 0;
      const basePrem = explicitPrem > 0 ? explicitPrem : (explicitAmt > 0 ? explicitAmt : 0);

      if (isPayment || hasGrossAlready) {
        totalGrossVolume += (explicitAmt > 0 ? explicitAmt : basePrem);
      } else {
        const taxAmt = Math.round(basePrem * 0.08 * 100) / 100;
        const stampDuty = basePrem > 0 ? 10.00 : 0;
        totalGrossVolume += (basePrem > 0 ? (basePrem + taxAmt + stampDuty) : basePrem);
      }
    }

    return {
      totalReceipts,
      settledCount,
      pendingCount,
      totalGrossVolume,
    };
  }, [transactions, viewMode]);

  // Filter + Sort
  const filtered = useMemo(() => {
    if (viewMode === "ledger") {
      return [];
    }

    let list = [...transactions];

    if (viewMode === "banking") {
      // 1. Tab filter for Cash & Receipts
      if (bankingTab !== "All") {
        const targetStatus = bankingTab === "Pending" ? "Pending Payment" : bankingTab;
        if (["Settled", "Pending Payment", "Partially Paid", "Refunded"].includes(targetStatus)) {
          list = list.filter((t) => normalizePaymentStatus(t.status) === targetStatus);
        } else {
          // Tab selected is a payment method (e.g. from More tabs)
          list = list.filter((t) => normalizePaymentMethod(t.paymentMethod || t.method) === bankingTab);
        }
      }

      // 2. Secondary payment mode dropdown filter
      if (bankingPaymentMode !== "All Modes" && bankingPaymentMode !== "All Payment Modes") {
        list = list.filter((t) => normalizePaymentMethod(t.paymentMethod || t.method) === bankingPaymentMode);
      }
    } else {
      // Lifecycle mode
      if (lifecycleTab !== "All") {
        list = list.filter((t) => t.txType === lifecycleTab);
      }
    }

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((t) =>
        [
          t.clientName,
          t.insurer,
          t.policyNo,
          t.policyType,
          t.reference,
          t.paymentMethod,
          t.sourceRecordId,
          t.status,
          normalizePaymentMethod(t.paymentMethod),
          normalizePaymentStatus(t.status),
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    if (sortBy === "Newest First")
      list.sort((a, b) => (b._ts || 0) - (a._ts || 0));
    else if (sortBy === "Oldest First")
      list.sort((a, b) => (a._ts || 0) - (b._ts || 0));
    else if (sortBy === "Premium High-Low")
      list.sort((a, b) => (b._prem || 0) - (a._prem || 0));
    else if (sortBy === "Premium Low-High")
      list.sort((a, b) => (a._prem || 0) - (b._prem || 0));

    return list;
  }, [transactions, viewMode, lifecycleTab, bankingTab, bankingPaymentMode, debouncedSearch, sortBy]);

  const filteredJournals = useMemo(() => {
    let list = [...journalEntries];
    if (ledgerTab === "Policy Binds") {
      list = list.filter((j) => j.referenceType === "POLICY_BIND" || j.referenceType === "POLICY_INCEPTION");
    } else if (ledgerTab === "Client Payments") {
      list = list.filter((j) => j.referenceType === "CLIENT_PAYMENT");
    } else if (ledgerTab === "Commission Receipts") {
      list = list.filter((j) => j.referenceType === "COMMISSION_RECEIPT");
    } else if (ledgerTab === "Endorsements") {
      list = list.filter((j) => j.referenceType === "ENDORSEMENT");
    }

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((j) =>
        [
          j.entryNumber,
          j.description,
          j.referenceType,
          j.entryDate,
          ...(j.items?.map((i) => `${i.accountCode} ${i.accountName}`) || []),
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }
    return list;
  }, [journalEntries, ledgerTab, debouncedSearch]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);
  const totalPages = Math.max(1, Math.ceil((viewMode === "ledger" ? filteredJournals.length : filtered.length) / rowsPerPage));

  const [colWidths, setColWidths] = useState(() => {
    try {
      const saved = localStorage.getItem("pelsure_col_widths_transaction_s_");
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      Client: 180,
      Insurer: 160,
      "Payment Mode": 190,
      "Bank Ref": 160,
      "Total Invoiced (Inc. Tax)": 165,
    };
  });

  const handleColWidthsChange = (next) => {
    setColWidths(next);
    try {
      localStorage.setItem("pelsure_col_widths_transaction_s_", JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const getColStyle = (colKey) => {
    const defaultWidths = isSmallScreen
      ? {
          Client: 150,
          "Policy Class": 120,
          "Policy No.": 120,
          "Tx Type": 105,
          "Base Premium": 110,
          Insurer: 130,
          "Payment Mode": 150,
          "Bank Ref": 130,
          "Total Invoiced (Inc. Tax)": 135,
        }
      : {
          Client: 180,
          Insurer: 160,
          "Payment Mode": 190,
          "Bank Ref": 160,
          "Total Invoiced (Inc. Tax)": 165,
        };
    const width =
      colWidths?.[colKey] ??
      defaultWidths[colKey] ??
      (typeof colKey === "string"
        ? (isSmallScreen ? colKey.length * 8 + 30 : colKey.length * 10 + 40)
        : 120);
    return {
      width: `${width}px`,
      minWidth: `${width}px`,
      maxWidth: `${width}px`,
    };
  };

  const colStylesMap = useMemo(() => {
    const keys = [
      "Tx Type", "Client", "Policy Class", "Insurer", "Policy No.",
      "Base Premium", "Effective Date", "End Date", "Bank Ref",
      "Payment Mode", "Total Invoiced (Inc. Tax)", "Payment Date", "Status"
    ];
    const map = {};
    for (const k of keys) {
      map[k] = getColStyle(k);
    }
    return map;
  }, [colWidths, isSmallScreen]);

  const getCachedColStyle = useCallback((colKey) => {
    return colStylesMap[colKey] || getColStyle(colKey);
  }, [colStylesMap, isSmallScreen, colWidths]);
  const paginated = useMemo(() => {
    const sourceList = viewMode === "ledger" ? filteredJournals : filtered;
    const start = (page - 1) * rowsPerPage;
    return sourceList.slice(start, start + rowsPerPage);
  }, [viewMode, filteredJournals, filtered, page, rowsPerPage]);

  const toggleSelect = useCallback((id) => {
    setSelectAllMatching(false);
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id]
    );
  }, []);
  const toggleAll = () => {
    if (selected.length === paginated.length) {
      setSelectAllMatching(false);
      setSelected([]);
    } else {
      setSelected(paginated.map((t) => t.id));
    }
  };

  const tabCounts = useMemo(() => {
    const counts = { All: transactions.length };
    if (viewMode === "ledger") {
      counts.All = journalEntries.length;
      counts["Policy Binds"] = 0;
      counts["Client Payments"] = 0;
      counts["Commission Receipts"] = 0;
      counts["Endorsements"] = 0;
      for (let i = 0; i < journalEntries.length; i++) {
        const j = journalEntries[i];
        if (j.referenceType === "POLICY_BIND" || j.referenceType === "POLICY_INCEPTION") counts["Policy Binds"]++;
        else if (j.referenceType === "CLIENT_PAYMENT") counts["Client Payments"]++;
        else if (j.referenceType === "COMMISSION_RECEIPT") counts["Commission Receipts"]++;
        else if (j.referenceType === "ENDORSEMENT") counts["Endorsements"]++;
      }
      return counts;
    }
    if (viewMode === "banking") {
      counts.Pending = 0;
      counts.Settled = 0;
      counts["Partially Paid"] = 0;
      counts.Refunded = 0;
      for (let i = 0; i < transactions.length; i++) {
        const t = transactions[i];
        const st = normalizePaymentStatus(t.status);
        if (st === "Pending Payment") counts.Pending++;
        if (counts[st] !== undefined) counts[st]++;
        const meth = normalizePaymentMethod(t.paymentMethod || t.method);
        counts[meth] = (counts[meth] || 0) + 1;
      }
      return counts;
    }
    for (let i = 0; i < transactions.length; i++) {
      const type = transactions[i].txType || "Other";
      counts[type] = (counts[type] || 0) + 1;
    }
    return counts;
  }, [viewMode, journalEntries, transactions]);

  const tabCount = useCallback((tab) => {
    return tabCounts[tab] ?? 0;
  }, [tabCounts]);

  const historyTxns = useMemo(
    () =>
      historyPolicyId
        ? allTxns
            .filter((t) => t.policyId === historyPolicyId)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        : [],
    [allTxns, historyPolicyId]
  );

  // ── Indexed O(1) Maps for instantaneous transaction export resolution ──
  const policyByNoMap = useMemo(() => {
    const map = new Map();
    for (const pol of policies) {
      if (!pol) continue;
      if (pol.policyNo) map.set(String(pol.policyNo).toLowerCase(), pol);
      if (pol.policyNumber) map.set(String(pol.policyNumber).toLowerCase(), pol);
      if (pol.carrierPolicyNo) map.set(String(pol.carrierPolicyNo).toLowerCase(), pol);
    }
    return map;
  }, [policies]);

  const clientByNameMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) {
      if (!c) continue;
      if (c.displayName) map.set(String(c.displayName).toLowerCase().trim(), c);
      if (c.name) map.set(String(c.name).toLowerCase().trim(), c);
      if (c.fullName) map.set(String(c.fullName).toLowerCase().trim(), c);
      const composite = [c.firstName, c.lastName].filter(Boolean).join(" ").toLowerCase().trim();
      if (composite) map.set(composite, c);
    }
    return map;
  }, [clients]);

  const resolveClientForTxFast = (t) => {
    let c = t.clientId ? clientMap.get(String(t.clientId)) : null;
    if (!c && t.policyId) {
      const pol = policyMap.get(String(t.policyId));
      if (pol?.clientId) c = clientMap.get(String(pol.clientId));
    }
    if (!c && t.policyNo) {
      const pol = policyByNoMap.get(String(t.policyNo).toLowerCase());
      if (pol?.clientId) c = clientMap.get(String(pol.clientId));
    }
    if (!c && t.clientName) {
      c = clientByNameMap.get(String(t.clientName).toLowerCase().trim());
    }
    return c || {};
  };

  const resolvePolicyForTxFast = (t) => {
    let pol = t.policyId ? policyMap.get(String(t.policyId)) : null;
    if (!pol && t.policyNo) {
      pol = policyByNoMap.get(String(t.policyNo).toLowerCase());
    }
    return pol || {};
  };

  const policyTxnExportColumns = useMemo(() => [
    // ── Transaction & Banking Ledger Details ──
    { id: "sourceRecordId", label: "Transaction ID / Source ID", category: "Transaction & Banking", defaultSelected: true, get: (t) => t.sourceRecordId || t.reference || t.id || "" },
    { id: "txType", label: "Transaction Type", category: "Transaction & Banking", defaultSelected: true, get: (t) => t.txType || t.type || "New Business" },
    { id: "reference", label: "Bank Reference / Voucher No", category: "Transaction & Banking", defaultSelected: true, get: (t) => {
      const raw = t.reference || t.sourceRecordId || ("REF-" + String(t.id || "").slice(-6).toUpperCase());
      return String(raw).split("|")[0].replace(/^Bank Ref:\s*/i, "").replace(/Source System:.*/i, "").trim();
    }},
    { id: "paymentMethod", label: "Payment Mode / Channel", category: "Transaction & Banking", defaultSelected: true, get: (t) => normalizePaymentMethod(t.paymentMethod || t.method) },
    { id: "txDate", label: "Transaction / Payment Date", category: "Transaction & Banking", defaultSelected: true, get: (t) => fmtDate(t.date || t.effectiveDate || t.startDate || t.createdAt) },
    { id: "settlementStatus", label: "Settlement Status", category: "Transaction & Banking", defaultSelected: true, get: (t) => normalizePaymentStatus(t.status) },
    { id: "premium", label: "Base Transaction Premium (" + symbol + ")", category: "Financials & Brokerage", defaultSelected: true, get: (t) => Number(t.premium ?? t.amount ?? 0) },
    { id: "tax", label: "Statutory Tax / " + regionMeta.taxLabel + " (" + symbol + ")", category: "Financials & Brokerage", defaultSelected: true, get: (t) => Math.round(Number(t.premium ?? t.amount ?? 0) * (regionPreset?.taxRate || 0.08) * 100) / 100 },
    { id: "stampDuty", label: "Statutory Stamp Duty (" + symbol + ")", category: "Financials & Brokerage", defaultSelected: true, get: (t) => (Number(t.premium ?? t.amount ?? 0) > 0 ? regionMeta.stampDuty : 0) },
    { id: "totalInvoiced", label: "Total Invoiced / Collected (" + symbol + ")", category: "Financials & Brokerage", defaultSelected: true, get: (t) => {
      const p = Number(t.premium ?? t.amount ?? 0);
      const rate = regionPreset?.taxRate || 0.08;
      const stamp = regionMeta.stampDuty;
      return p > 0 ? Math.round((p + p * rate + stamp) * 100) / 100 : p;
    }},

    // ── Parent Policy Master Details ──
    { id: "policyNo", label: "System Policy No", category: "Policy Identifiers & Terms", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return t.policyNo || pol.policyNo || pol.policyNumber || "";
    }},
    { id: "carrierPolicyNo", label: "Carrier Policy No", category: "Policy Identifiers & Terms", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return t.carrierPolicyNo || pol.carrierPolicyNo || pol.data?.carrierPolicyNo || "";
    }},
    { id: "insurer", label: "Insurer / Underwriter", category: "Policy Identifiers & Terms", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return t.insurer || pol.insurer || pol.carrier || pol.insurerName || "";
    }},
    { id: "policyType", label: "Policy Class / Line of Business", category: "Policy Identifiers & Terms", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return normalizePolicyTypeLabel(t.policyType || pol.policyType);
    }},
    { id: "policyStatus", label: "Policy Status", category: "Policy Identifiers & Terms", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return pol.status || "Active";
    }},
    { id: "effectiveDate", label: "Policy Inception Date", category: "Policy Identifiers & Terms", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return fmtDate(pol.effectiveDate || pol.startDate || t.startDate);
    }},
    { id: "expiryDate", label: "Policy Expiry Date", category: "Policy Identifiers & Terms", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return fmtDate(pol.expiryDate || pol.endDate || t.endDate);
    }},
    { id: "annualPremium", label: "Policy Annual Gross Premium", category: "Financials & Brokerage", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return Number(pol.premium ?? pol.annualPremium ?? t.premium ?? 0);
    }},
    { id: "commissionRate", label: "Broker Commission Rate (%)", category: "Financials & Brokerage", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return pol.commissionRate ? String(pol.commissionRate) + "%" : "";
    }},
    { id: "commissionAmount", label: "Broker Commission Amount", category: "Financials & Brokerage", defaultSelected: true, get: (t) => {
      const pol = resolvePolicyForTxFast(t);
      return pol.commissionAmount ? Number(pol.commissionAmount) : "";
    }},

    // ── Full Client Master Dossier Details ──
    { id: "clientNumber", label: "Client Number", category: "Client Master Identity", defaultSelected: true, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.clientNumber || c.clientNo || c.sourceRecordId || "";
    }},
    { id: "clientName", label: "Client Legal Name / Company Name", category: "Client Master Identity", defaultSelected: true, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.displayName || c.name || c.fullName || t.clientName || "Unknown";
    }},
    { id: "clientType", label: "Client Entity Type", category: "Client Master Identity", defaultSelected: true, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.clientType || c.type || c.category || (c.ssmNumber || c.incorporationDate ? "Commercial" : "Individual");
    }},
    { id: "idNumber", label: `${regionMeta.personalIdType} / ${regionMeta.commercialIdType} Reg No`, category: "Client Master Identity", defaultSelected: true, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.idNumber || c.panNumber || c.nric || c.ssmNumber || c.data?.idNumber || c.data?.rawSourceData?.["NRIC / SSM Reg No"] || "";
    }},
    { id: "gender", label: "Gender", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.gender || c.data?.gender || c.data?.rawSourceData?.["Gender"] || "";
    }},
    { id: "dob", label: "Date of Birth", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      const raw = c.dob || c.dateOfBirth || c.data?.dateOfBirth || c.data?.dob || "";
      return raw ? String(raw).split("T")[0] : "";
    }},
    { id: "incorporationDate", label: "Date of Incorporation", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      const raw = c.incorporationDate || c.data?.incorporationDate || "";
      return raw ? String(raw).split("T")[0] : "";
    }},
    { id: "phone", label: "Primary Phone Number", category: "Client Contact & Address", defaultSelected: true, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.phone || c.mobile || "";
    }},
    { id: "whatsapp", label: "WhatsApp Number", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.whatsapp || c.data?.whatsapp || "";
    }},
    { id: "email", label: "Primary Email Address", category: "Client Contact & Address", defaultSelected: true, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.email || "";
    }},
    { id: "altEmail", label: "Billing / Accounts Email", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.altEmail || c.alternateEmail || c.data?.altEmail || "";
    }},
    { id: "taxId", label: `Tax ID / ${regionMeta.taxLabel} Reg Number`, category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.sstRegNo || c.taxId || c.data?.taxId || c.data?.rawSourceData?.["Tax ID / SST Reg No"] || "";
    }},
    { id: "industry", label: "Industry / Sector", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.industry || c.data?.industry || c.data?.rawSourceData?.["Industry / Occupation"] || "";
    }},
    { id: "occupation", label: "Occupation / Designation", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.designation || c.occupation || c.data?.occupation || "";
    }},
    { id: "contactPerson", label: "Contact Person", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.contactPerson || c.data?.contactPerson || "";
    }},
    { id: "addressLine1", label: "Street Address", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.addressLine1 || c.address || "";
    }},
    { id: "addressLine2", label: "Address Line 2", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.addressLine2 || c.data?.addressLine2 || "";
    }},
    { id: "city", label: "City", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.city || "";
    }},
    { id: "stateProvince", label: "State / Province", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.stateProvince || c.state || "";
    }},
    { id: "postalCode", label: "Postal Code", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.postalCode || c.postal_code || "";
    }},
    { id: "country", label: "Country", category: "Client Contact & Address", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      if (c.country && c.country !== "Malaysia") return c.country;
      if (regionMeta.name !== "Malaysia") return regionMeta.name;
      return c.country || regionMeta.name;
    }},
    { id: "clientStatus", label: "Client Account Status", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.status || "Active";
    }},
    { id: "vip", label: "VIP Client Account", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return (c.isVip || c.vip) ? "Yes" : "No";
    }},
    { id: "producer", label: "Servicing Broker / Producer", category: "Client Master Identity", defaultSelected: false, get: (t) => {
      const c = resolveClientForTxFast(t);
      return c.producer || c.data?.producer || "Principal Broker";
    }},
    { id: "note", label: "Audit Notes / Operative Clause", category: "Transaction & Banking", defaultSelected: true, get: (t) => (t.note || t.description || "").replace(/[\r\n]+/g, " ") },
  ], [policies, clients, clientMap, policyMap, policyByNoMap, clientByNameMap, symbol, regionPreset, countryCode, regionMeta]);

  const handlePerformExportAll = async (chosenColumns, targetFilename, progressCb) => {
    await exportCsvStreaming({
      filename: targetFilename,
      rows: filtered,
      columns: chosenColumns,
      chunkSize: 1000,
      onProgress: (pct) => progressCb?.(pct),
    });
  };

  const handleExportAllCsv = () => {
    setIsCustomExportModalOpen(true);
  };

  const handleExportGlCsv = () => {
    try {
      const entriesToExport = filteredJournals && filteredJournals.length > 0 ? filteredJournals : journalEntries;
      if (!entriesToExport || entriesToExport.length === 0) {
        showNotification?.("No general ledger journal entries available to export.", "warning");
        return;
      }
      const csvString = formatAuditGlCsv(entriesToExport, regionPreset, clientMap, policyMap);
      const safeRegion = (regionPreset?.code || settings?.countryCode || "MY").toUpperCase();
      const safeDate = new Date().toISOString().split("T")[0];
      const filename = `General_Ledger_Audit_${safeRegion}_${safeDate}.csv`;

      const blob = new Blob(["\uFEFF" + csvString], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", filename);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 250);

      showDownloadToast(filename);
      showNotification?.(`Exported ${entriesToExport.length} General Ledger vouchers to ${filename}`, "success");
    } catch (err) {
      console.error("[PolicyTransactions] Failed to export GL CSV:", err);
      showNotification?.("Failed to generate General Ledger CSV export.", "error");
    }
  };
  handleExportGlCsvRef.current = handleExportGlCsv;

  useEffect(() => {
    if (!historyPolicyId) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setHistoryPolicyId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [historyPolicyId]);

  // ── Handle Save Client Payment ──
  const handleSavePayment = async (updatedData, shouldPrintReceipt = false) => {
    try {
      const txId = updatedData.id;
      const basePrem = Number(updatedData.premium) || 0;
      const tax = Math.round(basePrem * 0.08 * 100) / 100;
      const stampDuty = basePrem > 0 ? 10.0 : 0;
      const totalDue = Number(updatedData.totalDue) || (basePrem + tax + stampDuty);
      const paymentMethod = updatedData.paymentMethod || "Bank Wire / Transfer";
      const reference = (updatedData.reference || "").trim() || `REF-${Date.now().toString(36).toUpperCase()}`;
      const rawDate = updatedData.paymentDate || updatedData.effectiveDate || updatedData.date;
      const paymentDate = toStorageIsoDate(rawDate) || (rawDate ? String(rawDate).slice(0, 10) : new Date().toISOString().split("T")[0]);
      const status = updatedData.status || "Settled";
      const note = `Mode: ${paymentMethod} | Ref: ${reference}`;

      const txPayload = {
        ...updatedData,
        amount: totalDue,
        premium: basePrem,
        date: paymentDate,
        effectiveDate: paymentDate,
        startDate: paymentDate,
        paymentMethod,
        reference,
        sourceRecordId: reference,
        note,
        description: note,
        updatedAt: new Date().toISOString(),
      };

      // 1. Update Zustand store
      useAppStore.setState((s) => ({
        transactions: (s.transactions || []).map((t) =>
          t.id === txId ? { ...t, ...txPayload } : t
        ),
      }));

      // 2. Persist to SQLite
      const { dbUpdateTransaction, dbUpdatePolicy, dbInsertTransaction } = await import("../db/queries");
      if (txId && !txId.startsWith("syn_tx_")) {
        await dbUpdateTransaction(txId, {
          clientId: updatedData.clientId,
          policyId: updatedData.policyId,
          amount: totalDue,
          premium: basePrem,
          date: paymentDate,
          effectiveDate: paymentDate,
          paymentMethod,
          reference,
          status,
          note,
          description: note,
          sourceRecordId: reference,
        });
      } else {
        const newId = `tx_${Date.now()}`;
        const newRecord = {
          id: newId,
          policyId: updatedData.policyId,
          clientId: updatedData.clientId,
          type: "Payment",
          txType: "Payment",
          amount: totalDue,
          premium: basePrem,
          date: paymentDate,
          effectiveDate: paymentDate,
          paymentMethod,
          reference,
          status,
          note,
          description: note,
          sourceRecordId: reference,
          sourceSystem: "PelSure Manual Payment",
        };
        await dbInsertTransaction(newRecord);
        useAppStore.setState((s) => ({
          transactions: [newRecord, ...(s.transactions || []).filter((t) => t.id !== txId)],
        }));
      }

      // 3. Sync to associated policy in SQLite if policyId exists
      if (updatedData.policyId) {
        try {
          await dbUpdatePolicy(updatedData.policyId, {
            paymentStatus: status,
            paymentMethod,
            carrierTxnId: reference,
          });
          useAppStore.setState((s) => ({
            policies: (s.policies || []).map((p) =>
              p.id === updatedData.policyId
                ? {
                    ...p,
                    paymentStatus: status,
                    paymentMethod,
                    carrierTxnId: reference,
                    data: {
                      ...(p.data || {}),
                      paymentStatus: status,
                      paymentMethod,
                      carrierTxnId: reference,
                    },
                  }
                : p
            ),
          }));
        } catch (polErr) {
          console.warn("[handleSavePayment] Failed to sync policy status:", polErr);
        }
      }

      // 3.5 Auto-post to Double-Entry General Ledger if settled
      if (status === "Settled") {
        try {
          const { dbAutoPostPaymentJournal } = await import("../db/queries");
          await dbAutoPostPaymentJournal({
            clientId: updatedData.clientId,
            policyId: updatedData.policyId,
            amount: totalDue,
            paymentMethod,
            description: `Payment Receipt (${paymentMethod}) - Ref: ${reference}`,
          });
          await loadLedgerData();
        } catch (jErr) {
          console.warn("[handleSavePayment] Auto-post payment journal warning:", jErr);
        }
      }

      setPaymentModalTx(null);

      // 4. Print receipt if requested
      if (shouldPrintReceipt) {
        const client =
          clients.find((c) => String(c?.id) === String(updatedData.clientId)) || {
            displayName: updatedData.clientName || "Valued Client",
          };
        const pol = policies.find(
          (p) =>
            String(p.id) === String(updatedData.policyId) ||
            p.policyNo === updatedData.policyNo ||
            p.policyNumber === updatedData.policyNo
        );
        const carrierPolicyNo =
          updatedData.carrierPolicyNo || pol?.carrierPolicyNo || pol?.data?.carrierPolicyNo || "";
        const html = generateTransactionReceiptHtml(
          { ...txPayload, totalDue, taxAmount: tax, stampDuty, carrierPolicyNo },
          client,
          settings || {}
        );
        openPrintDocument(html, `Payment Receipt - ${updatedData.policyNo || reference}`);
      }
    } catch (err) {
      console.error("[handleSavePayment] Error saving payment transaction:", err);
    }
  };

  const handleOpenReceipt = useCallback((tx, rowNum, precomputedTotalInvoiced, precomputedTaxAmt, precomputedStampDuty, precomputedBankRef, precomputedPaymentMethod) => {
    const isPayment = tx.txType === "Payment" || tx.type === "Payment" || String(tx.reference || "").includes("-INS-");
    const explicitAmt = Number(tx.amount || 0);
    const explicitPrem = Number(tx.premium || 0);
    const hasGrossAlready = explicitAmt > explicitPrem && explicitPrem > 0;
    const basePrem = explicitPrem > 0 ? explicitPrem : (explicitAmt > 0 ? explicitAmt : 0);
    const stampDuty = precomputedStampDuty !== undefined ? precomputedStampDuty : ((!isPayment && !hasGrossAlready && basePrem > 0) ? (tx.stampDuty !== undefined ? Number(tx.stampDuty) : 10.00) : 0);
    const taxAmt = precomputedTaxAmt !== undefined ? precomputedTaxAmt : (isPayment
      ? (hasGrossAlready ? Math.round((explicitAmt - explicitPrem) * 100) / 100 : (tx.taxAmount !== undefined ? Number(tx.taxAmount) : 0))
      : (hasGrossAlready ? Math.round((explicitAmt - explicitPrem - stampDuty) * 100) / 100 : (tx.taxAmount !== undefined ? Number(tx.taxAmount) : Math.round(basePrem * 0.08 * 100) / 100)));
    const totalInvoiced = precomputedTotalInvoiced !== undefined ? precomputedTotalInvoiced : ((isPayment || hasGrossAlready)
      ? (explicitAmt > 0 ? explicitAmt : basePrem)
      : (basePrem > 0 ? (basePrem + taxAmt + stampDuty) : basePrem));
    const rawBankRef = tx.reference || tx.sourceRecordId || `REF-${String(tx.id || "").slice(-6).toUpperCase()}`;
    const bankRef = precomputedBankRef || String(rawBankRef).split("|")[0].replace(/^Bank Ref:\s*/i, "").replace(/Source System:.*/i, "").trim();
    const paymentMethod = precomputedPaymentMethod || normalizePaymentMethod(
      tx.paymentMethod || tx.method || (tx.txType === "Direct FPX Settlement" ? "FPX Online Banking" : "Bank Wire / Transfer")
    );

    const client = clientMap.get(String(tx.clientId)) || { displayName: tx.clientName || "Valued Client" };
    const pol = policyMap.get(String(tx.policyId));
    const txCarrierPolicyNo = tx.carrierPolicyNo || pol?.carrierPolicyNo || "";

    const txPayload = {
      ...tx,
      rowNum,
      totalDue: totalInvoiced,
      taxAmount: taxAmt,
      stampDuty,
      reference: bankRef,
      paymentMethod,
      carrierPolicyNo: txCarrierPolicyNo,
    };
    const html = generateTransactionReceiptHtml(txPayload, client, settings || {});
    openPrintDocument(html, `Payment Receipt - ${tx.policyNo || "Transaction"}`);
  }, [clientMap, policyMap, settings]);

  const handleOpenEndorsement = useCallback((tx) => {
    const pol = policyMap.get(String(tx.policyId)) || {
      policyNumber: tx.policyNo,
      insurer: tx.insurer,
      policyType: tx.policyType,
    };
    const client = clientMap.get(String(tx.clientId)) || {
      displayName: tx.clientName,
    };
    const html = generateEndorsementCertificateHtml(tx, pol, client, settings || {});
    openPrintDocument(html, `Endorsement-${tx.endorsementNo || tx.reference || tx.policyNo}`);
  }, [policyMap, clientMap, settings]);

  const handleOpenHistory = useCallback((policyId) => {
    setHistoryPolicyId(policyId);
  }, []);

  const handleOpenPaymentModal = useCallback((tx, rowNum, totalInvoiced, taxAmt, stampDuty, bankRef, paymentMethod) => {
    setPaymentModalTx({
      ...tx,
      rowNum,
      totalDue: totalInvoiced,
      taxAmount: taxAmt,
      stampDuty,
      reference: bankRef,
      paymentMethod,
    });
  }, []);

  const tableHeaders = useMemo(() => {
    if (viewMode === "ledger") {
      return LEDGER_COLUMNS.filter((c) => ledgerVisibleColumns.includes(c.id)).map((c) => {
        if (c.id === "rowNum") return "#";
        const styles = {
          voucherNo: { minWidth: "135px" },
          postingDate: { minWidth: "100px" },
          refType: { minWidth: "115px" },
          narrative: { minWidth: "200px" },
          totalAmount: { minWidth: "125px" },
          status: { minWidth: "90px" },
          actions: { minWidth: "135px" },
        };
        return {
          id: c.id,
          label: c.label,
          key: c.id,
          style: styles[c.id] || {},
          className: c.id === "actions" || c.id === "status" || c.id === "totalAmount" ? "text-left" : undefined,
        };
      });
    }
    if (viewMode === "lifecycle") {
      return LIFECYCLE_COLUMNS.filter((c) => visibleColumns.includes(c.id)).map((c) => ({
        id: c.id,
        label: c.label,
        key: c.label,
        className: c.id === "actions" ? "text-center" : undefined,
      }));
    }
    return BANKING_COLUMNS.filter((c) => bankingVisibleColumns.includes(c.id)).map((c) => {
      if (c.id === "rowNum") return "#";
      const styles = {
        bankRef: { minWidth: "150px" },
        client: { minWidth: "150px" },
        policyNo: { minWidth: "140px" },
        paymentMode: { minWidth: "160px" },
        totalInvoiced: { minWidth: "150px" },
        paymentDate: { minWidth: "115px" },
        status: { minWidth: "90px" },
        actions: { minWidth: "90px" },
      };
      return {
        id: c.id,
        label: c.label,
        key: c.label,
        style: styles[c.id] || {},
        className: c.id === "actions" ? "text-center" : undefined,
      };
    });
  }, [viewMode, ledgerVisibleColumns, visibleColumns, bankingVisibleColumns]);

  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">
      {/* Fixed KPI Cards Header */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full shrink-0">
        {viewMode === "ledger" ? (
          (() => {
            const rawAr = trialBalance?.accounts?.find((a) => a.code === "1200")?.netBalance ?? trialBalance?.arClients ?? 0;
            const isArCredit = rawAr < -0.005;
            const trustBal = trialBalance?.accounts?.find((a) => a.code === "1010")?.netBalance ?? trialBalance?.clientTrust ?? 0;
            const opBal = trialBalance?.accounts?.find((a) => a.code === "1020")?.netBalance ?? trialBalance?.operatingBank ?? 0;
            const isBalanced = trialBalance?.isBalanced !== false;

            return (
              <>
                <div id="card-chart-of-accounts" className="contents">
                  <div
                    onClick={() => { setLedgerTab("All"); setPage(1); }}
                    className={`cursor-pointer transition-all rounded-xl ${ledgerTab === "All" ? "ring-2 ring-emerald-500/50" : "hover:opacity-95"}`}
                    title="View all trust bank journal records"
                  >
                    <KPICard
                      label="1010 Client Trust Bank"
                      value={fmt(trustBal)}
                      sub={regionalStandards.trustDesc}
                      trend={regionalStandards.trustBadge}
                      trendTone="positive"
                      trendNote="fiduciary escrow"
                      valueColor="text-emerald-400"
                      dataPrivacy="amount"
                    />
                  </div>
                  <div
                    onClick={() => { setLedgerTab("Commission Receipts"); setPage(1); }}
                    className={`cursor-pointer transition-all rounded-xl ${ledgerTab === "Commission Receipts" ? "ring-2 ring-sky-500/50" : "hover:opacity-95"}`}
                    title="View commission operating bank vouchers"
                  >
                    <KPICard
                      label="1020 Operating Bank"
                      value={fmt(opBal)}
                      sub="Broker operational working capital"
                      trend={regionalStandards.operatingBadge}
                      trendTone="neutral"
                      trendNote="office ops"
                      valueColor="text-sky-400"
                      dataPrivacy="amount"
                    />
                  </div>
                  <div>
                    {isArCredit ? (
                      <KPICard
                        label="2010 Client Held Deposits"
                        value={fmt(Math.abs(rawAr))}
                        sub="Client overpayments & advance held"
                        trend="Held in Fiduciary Trust"
                        trendTone="neutral"
                        trendNote="advance float"
                        valueColor="text-cyan-400"
                        dataPrivacy="amount"
                      />
                    ) : (
                      <KPICard
                        label="1200 Accounts Receivable"
                        value={fmt(rawAr)}
                        sub="Client uncollected premiums"
                        trend="A/R Outstanding"
                        trendTone={rawAr > 0.005 ? "warning" : "positive"}
                        trendNote={rawAr > 0.005 ? "pending collection" : "all collected"}
                        valueColor={rawAr > 0.005 ? "text-amber-400" : "text-emerald-400"}
                        dataPrivacy="amount"
                      />
                    )}
                  </div>
                </div>
                <div id="card-trial-balance">
                  <KPICard
                    label="Trial Balance Parity"
                    value={isBalanced ? "100% Balanced" : "Unbalanced"}
                    sub={`Debits: ${fmt(trialBalance?.totalDebits || 0)} · Credits: ${fmt(trialBalance?.totalCredits || 0)}`}
                    trend={isBalanced ? regionalStandards.complianceBadge : "Audit Discrepancy"}
                    trendTone={isBalanced ? "positive" : "negative"}
                    trendNote={regionalStandards.statutoryNote}
                    valueColor={isBalanced ? "text-emerald-400" : "text-destructive"}
                  />
                </div>
              </>
            );
          })()
        ) : viewMode === "lifecycle" ? (
          <>
            <div
              onClick={() => { setLifecycleTab("All"); setPage(1); }}
              className={`cursor-pointer transition-all rounded-xl ${lifecycleTab === "All" ? "ring-2 ring-primary/50" : "hover:opacity-95"}`}
              title="View all transactions"
            >
              <KPICard
                label="Total Ledger Records"
                value={transactions.length}
                sub="Audited transaction logs"
                trend={trendStats.total.label}
                trendTone={trendStats.total.tone}
                trendNote="vs last 30d"
                valueColor="text-foreground"
              />
            </div>
            <div
              onClick={() => { setLifecycleTab("New Business"); setPage(1); }}
              className={`cursor-pointer transition-all rounded-xl ${lifecycleTab === "New Business" ? "ring-2 ring-emerald-500/50" : "hover:opacity-95"}`}
              title="Filter New Business"
            >
              <KPICard
                label="New Business"
                value={trendStats.currentNew ?? 0}
                sub="Newly issued policies"
                trend={trendStats.newBusiness.label}
                trendTone={trendStats.newBusiness.tone}
                trendNote="vs last 30d"
                valueColor="text-emerald-400"
              />
            </div>
            <div
              onClick={() => { setLifecycleTab("Renewal"); setPage(1); }}
              className={`cursor-pointer transition-all rounded-xl ${lifecycleTab === "Renewal" ? "ring-2 ring-teal-500/50" : "hover:opacity-95"}`}
              title="Filter Renewals"
            >
              <KPICard
                label="Renewals & Edits"
                value={trendStats.currentRenew ?? 0}
                sub={`${trendStats.currentEndorse ?? 0} endorsements · ${trendStats.currentCancel ?? 0} cancelled`}
                trend={trendStats.renewals?.label || "+100%"}
                trendTone="positive"
                trendNote="recurring book"
                valueColor="text-teal-400"
              />
            </div>
            <div>
              <KPICard
                label="Net Transacted Volume"
                value={fmt(trendStats.currentPrem ?? 0)}
                sub="Net audited ledger flow"
                trend={trendStats.premium.label}
                trendTone={trendStats.premium.tone}
                trendNote="vs last 30d"
                valueColor="text-primary"
                dataPrivacy="amount"
              />
            </div>
          </>
        ) : viewMode === "banking" ? (
          <>
            <div
              onClick={() => { setBankingTab("All"); setBankingPaymentMode("All Modes"); setPage(1); }}
              className={`cursor-pointer transition-all rounded-xl ${bankingTab === "All" && (bankingPaymentMode === "All Modes" || bankingPaymentMode === "All Payment Modes") ? "ring-2 ring-primary/50" : "hover:opacity-95"}`}
              title="View all receipts"
            >
              <KPICard
                label="Total Receipts"
                value={bankingKpis.totalReceipts}
                sub="Audited payment logs"
                trend={trendStats.total.label}
                trendTone={trendStats.total.tone}
                trendNote="vs last 30d"
                valueColor="text-foreground"
              />
            </div>
            <div
              onClick={() => { setBankingTab("Settled"); setPage(1); }}
              className={`cursor-pointer transition-all rounded-xl ${bankingTab === "Settled" ? "ring-2 ring-emerald-500/50" : "hover:opacity-95"}`}
              title="Filter Settled Payments"
            >
              <KPICard
                label="Settled Collections"
                value={bankingKpis.settledCount}
                sub="Reconciled client deposits"
                trend="+100%"
                trendTone="positive"
                trendNote="vs last 30d"
                valueColor="text-emerald-400"
              />
            </div>
            <div
              onClick={() => { setBankingTab("Pending"); setPage(1); }}
              className={`cursor-pointer transition-all rounded-xl ${bankingTab === "Pending" ? "ring-2 ring-amber-500/50" : "hover:opacity-95"}`}
              title="Filter Pending Clearance"
            >
              <KPICard
                label="Pending Clearance"
                value={bankingKpis.pendingCount}
                sub="Awaiting bank clearing"
                trend={bankingKpis.pendingCount > 0 ? "Action" : "Clear"}
                trendTone={bankingKpis.pendingCount > 0 ? "warning" : "neutral"}
                trendNote="open radar"
                valueColor={bankingKpis.pendingCount > 0 ? "text-amber-400" : "text-emerald-400"}
              />
            </div>
            <div>
              <KPICard
                label="Gross Volume"
                value={fmt(bankingKpis.totalGrossVolume)}
                sub="Gross with 8% SST + duty"
                trend={trendStats.premium.label}
                trendTone={trendStats.premium.tone}
                trendNote="vs last 30d"
                valueColor="text-emerald-400"
                dataPrivacy="amount"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <KPICard
                label="Total Journal Vouchers"
                value={ledgerMetrics.totalVouchers}
                sub="Audited GL transactions"
                trend={ledgerMetrics.isBalanced ? "Balanced" : "Review"}
                trendTone={ledgerMetrics.isBalanced ? "positive" : "warning"}
                trendNote="GL parity"
                valueColor="text-foreground"
              />
            </div>
            <div>
              <KPICard
                label="Trial Balance Parity"
                value={ledgerMetrics.isBalanced ? "Balanced" : "Unbalanced"}
                sub={`Dr ${fmt(trialBalance?.totalDebits || 0)} = Cr ${fmt(trialBalance?.totalCredits || 0)}`}
                trend={ledgerMetrics.isBalanced ? "100%" : "Alert"}
                trendTone={ledgerMetrics.isBalanced ? "positive" : "destructive"}
                trendNote="Dr = Cr"
                valueColor={ledgerMetrics.isBalanced ? "text-emerald-400" : "text-destructive"}
              />
            </div>
            <div>
              <KPICard
                label="Client Trust Inflow"
                value={fmt(ledgerMetrics.trustDebits)}
                sub="Segregated fiduciary trust funds (1010)"
                trend="Trust Fund"
                trendTone="positive"
                trendNote="active balance"
                valueColor="text-emerald-400"
                dataPrivacy="amount"
              />
            </div>
            <div>
              <KPICard
                label="Earned Commission Revenue"
                value={fmt(ledgerMetrics.commissionCredits)}
                sub="Accrued brokerage commission (4010)"
                trend="Earned Fee"
                trendTone="positive"
                trendNote="revenue recognized"
                valueColor="text-violet-400"
                dataPrivacy="amount"
              />
            </div>
          </>
        )}
      </div>

      {/* Table via TableShell */}
      <div id={viewMode === "ledger" ? "table-gl-journal-entries" : "table-policy-transactions"} className="w-full flex-1 min-h-0 flex flex-col">
        <TableShell
        search={search}
        onSearch={(v) => { setSearch(v); setPage(1); setSelectAllMatching(false); }}
        searchPlaceholder={
          viewMode === "lifecycle"
            ? "Search client, policy, insurer..."
            : viewMode === "banking"
            ? "Search client, bank ref, mode..."
            : "Search journal, account, code..."
        }
        tabs={currentTabs}
        moreTabs={currentMoreTabs}
        activeTab={activeTab}
        onTabChange={(tab) => {
          if (viewMode === "lifecycle") {
            setLifecycleTab(tab);
          } else if (viewMode === "banking") {
            setBankingTab(tab);
          } else {
            setLedgerTab(tab);
          }
          setPage(1);
          setSelectAllMatching(false);
        }}
        getCount={tabCount}
        sortOptions={SORT_OPTIONS}
        sortBy={sortBy}
        onSortChange={setSortBy}
        resultCount={viewMode === "ledger" ? filteredJournals.length : filtered.length}
        totalCount={tabCount(activeTab)}
        entityLabel={viewMode === "lifecycle" ? "transaction(s)" : viewMode === "banking" ? "receipt(s)" : "journal entry(ies)"}
        filterSlot={
          viewMode === "banking" ? (
            <div id="filter-banking-payment-mode" className="w-28 sm:w-36 shrink-0">
              <CustomSelect
                value={bankingPaymentMode}
                onChange={(v) => {
                  setBankingPaymentMode(v);
                  setPage(1);
                }}
                options={BANKING_PAYMENT_MODES}
                small
              />
            </div>
          ) : null
        }
        primaryAction={
          viewMode === "ledger" ? (
            <button
              id="btn-export-xero"
              type="button"
              onClick={() => setShowExportModal(true)}
              className="flex items-center justify-center gap-1.5 h-8 px-3.5 bg-primary text-primary-foreground font-semibold rounded-md text-xs hover:opacity-90 transition-opacity cursor-pointer shadow-xs whitespace-nowrap"
            >
              <FileCsv size={14} weight="bold" /> Export to Xero / QB
            </button>
          ) : viewMode === "lifecycle" ? (
            <button
              type="button"
              onClick={() => setShowEndorseModal(true)}
              className="flex items-center justify-center gap-1.5 h-8 px-3.5 bg-primary text-primary-foreground font-semibold rounded-md text-xs hover:opacity-90 transition-opacity cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Plus size={14} weight="bold" /> New Endorsement (MTA)
            </button>
          ) : (
            <button
              id="btn-record-payment"
              type="button"
              onClick={() => {
                setPaymentModalTx({
                  id: "",
                  policyId: "",
                  clientId: "",
                  policyNo: "",
                  clientName: "",
                  premium: 0,
                  amount: 0,
                  paymentMethod: "FPX Online Banking",
                  reference: "",
                  effectiveDate: new Date().toISOString().split("T")[0],
                  status: "Settled",
                });
              }}
              className="flex items-center justify-center gap-1.5 h-8 px-2.5 sm:px-3.5 bg-emerald-600 text-white font-semibold rounded-md text-xs hover:bg-emerald-700 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Plus size={14} weight="bold" />
              <span className="hidden sm:inline">Record Payment</span>
              <span className="sm:hidden">Record</span>
            </button>
          )
        }
        extraActions={
          viewMode === "banking" ? (
            <>
              <ColumnPicker
                columns={BANKING_COLUMNS}
                visibleColumns={bankingVisibleColumns}
                onChange={setBankingVisibleColumns}
                onReset={() =>
                  setBankingVisibleColumns(
                    typeof window !== "undefined" && window.innerWidth >= 1600
                      ? WIDE_BANKING_COLUMNS
                      : COMPACT_BANKING_COLUMNS
                  )
                }
              />
              <button
                id="btn-reconcile-statement"
                type="button"
                onClick={() => setShowReconcileModal(true)}
                className="flex items-center gap-1.5 h-8 px-2.5 2xl:px-3 rounded-md border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                title="Reconcile bank statement with unallocated deposits"
              >
                <Bank size={14} weight="bold" className="text-emerald-400 shrink-0" />
                <span className="hidden sm:inline">Reconcile</span>
              </button>
              <button
                type="button"
                onClick={handleExportAllCsv}
                className="flex items-center gap-1.5 h-8 px-2.5 2xl:px-3 rounded-md border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                title="Export cash receipts to CSV"
              >
                <Export size={14} weight="bold" />
                <span className="hidden sm:inline">Export CSV</span>
                <span className="sm:hidden">Export</span>
              </button>
            </>
          ) : viewMode === "ledger" ? (
            <>
              <ColumnPicker
                columns={LEDGER_COLUMNS}
                visibleColumns={ledgerVisibleColumns}
                onChange={setLedgerVisibleColumns}
                onReset={() =>
                  setLedgerVisibleColumns(
                    typeof window !== "undefined" && window.innerWidth >= 1600
                      ? WIDE_LEDGER_COLUMNS
                      : COMPACT_LEDGER_COLUMNS
                  )
                }
              />
              <button
                type="button"
                onClick={() => setShowReconcileModal(true)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                title="Reconcile bank statement with trust accounts"
              >
                <Bank size={14} weight="bold" className="text-emerald-400 shrink-0" /> Reconcile
              </button>
              <button
                id="btn-export-gl-csv"
                type="button"
                onClick={handleExportGlCsv}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                title="Export double-entry general ledger to CSV"
              >
                <Export size={14} weight="bold" /> Export CSV
              </button>
            </>
          ) : (
            <>
              <ColumnPicker
                columns={LIFECYCLE_COLUMNS}
                visibleColumns={visibleColumns}
                onChange={setVisibleColumns}
                onReset={() =>
                  setVisibleColumns(
                    typeof window !== "undefined" && window.innerWidth >= 1600
                      ? WIDE_LIFECYCLE_COLUMNS
                      : COMPACT_LIFECYCLE_COLUMNS
                  )
                }
              />
              <button
                type="button"
                onClick={handleExportAllCsv}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                title="Export policy lifecycle audit ledger to CSV"
              >
                <Export size={14} weight="bold" /> Export CSV
              </button>
            </>
          )
        }
        headers={tableHeaders}
        selectedCount={selected.length}
        allChecked={selected.length === paginated.length && paginated.length > 0}
        someChecked={selected.length > 0 && selected.length < paginated.length}
        onSelectAll={toggleAll}
        selectAllMatching={selectAllMatching}
        onSelectAllMatching={(v) => {
          setSelectAllMatching(v);
          if (!v) setSelected([]);
        }}
        page={page}
        totalPages={totalPages}
        onPageChange={(p) => { setPage(p); setSelectAllMatching(false); }}
        rowsPerPage={rowsPerPage}
        onRowsChange={(n) => { setRowsPerPage(n); setPage(1); setSelectAllMatching(false); }}
        colWidths={colWidths}
        onColWidthsChange={handleColWidthsChange}
      >
        {paginated.length === 0 ? (
          <EmptyState
            icon={viewMode === "ledger" ? <Bank size={40} /> : <AddressBook size={40} />}
            title={viewMode === "ledger" ? "No journal entries found" : "No policy transactions found"}
            subtitle={
              viewMode === "ledger"
                ? "Bind policies or record client payments to automatically generate double-entry journals"
                : "Bind a policy or create an endorsement to see records here"
            }
            colSpan={
              viewMode === "ledger"
                ? LEDGER_COLUMNS.filter((c) => ledgerVisibleColumns.includes(c.id)).length + 1
                : viewMode === "lifecycle"
                ? LIFECYCLE_COLUMNS.filter((c) => visibleColumns.includes(c.id)).length + 1
                : BANKING_COLUMNS.filter((c) => bankingVisibleColumns.includes(c.id)).length + 1
            }
          />
        ) : (
          paginated.map((item, idx) => {
            const rowNum = (page - 1) * rowsPerPage + idx + 1;
            const isSelected = selectedSet.has(item.id);

            if (viewMode === "ledger") {
              return (
                <LedgerRow
                  key={item.id}
                  journal={item}
                  rowNum={rowNum}
                  isSelected={isSelected}
                  onToggleSelect={toggleSelect}
                  isExpanded={expandedJournalIds.has(item.id)}
                  onToggleExpand={toggleJournalExpand}
                  ledgerVisibleColumns={ledgerVisibleColumns}
                  fmt={fmt}
                  policyMap={policyMap}
                  clientMap={clientMap}
                  onOpenClientInstallments={handleOpenClientInstallments}
                />
              );
            }

            if (viewMode === "banking") {
              return (
                <BankingRow
                  key={item.id}
                  tx={item}
                  rowNum={rowNum}
                  isSelected={isSelected}
                  onToggleSelect={toggleSelect}
                  bankingVisibleColumns={bankingVisibleColumns}
                  getColStyle={getCachedColStyle}
                  fmt={fmt}
                  onOpenPaymentModal={handleOpenPaymentModal}
                  onOpenReceipt={handleOpenReceipt}
                />
              );
            }

            return (
              <LifecycleRow
                key={item.id}
                tx={item}
                rowNum={rowNum}
                isSelected={isSelected}
                onToggleSelect={toggleSelect}
                visibleColumns={visibleColumns}
                getColStyle={getCachedColStyle}
                fmt={fmt}
                onOpenReceipt={handleOpenReceipt}
                onOpenQuickEdit={handleOpenQuickEdit}
                onOpenEndorsement={handleOpenEndorsement}
                onOpenHistory={handleOpenHistory}
              />
            );
          })
        )}
      </TableShell>
      </div>

      {/* ── Mid-Term Policy Endorsement Modal (Pure SQL) ── */}
      <EndorsementModal
        isOpen={showEndorseModal}
        onClose={() => setShowEndorseModal(false)}
        policies={policies}
        clients={clients}
        onSuccess={async () => {
          setShowEndorseModal(false);
          if (viewMode === "ledger") {
            await loadLedgerData();
          }
        }}
      />

      {/* Policy History Modal */}
      {historyPolicyId && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => e.target === e.currentTarget && setHistoryPolicyId(null)}
        >
          <div className="w-full max-w-4xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-border">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Policy Transaction History
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Complete audit trail and endorsement progression
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryPolicyId(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-muted text-muted-foreground cursor-pointer border-none bg-transparent"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/20">
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                      When
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                      Type
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                      Insurer
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                      Policy No.
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                      Description / Note
                    </th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">
                      Amount
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground w-12">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {historyTxns.map((t) => (
                    <tr key={t.id} className="border-b border-border last:border-0 hover:bg-muted/10">
                      <td className="px-4 py-2 text-xs text-muted-foreground whitespace-nowrap">
                        {fmtDate(t.createdAt)}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            TX_BADGE[t.txType] || ""
                          }`}
                        >
                          {t.txType}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-xs text-muted-foreground whitespace-nowrap">
                        {t.insurer || "—"}
                      </td>
                      <td className="px-4 py-2 text-xs text-muted-foreground font-mono whitespace-nowrap">
                        {t.policyNo || "—"}
                      </td>
                      <td className="px-4 py-2 text-xs text-muted-foreground">
                        {t.note || t.description || "—"}
                      </td>
                      <td className="px-4 py-2 text-xs text-right text-foreground font-semibold whitespace-nowrap">
                        {fmt(t.premium)}
                      </td>
                      <td className="px-3 py-2 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteTransaction(t.id)}
                          title="Remove Accidental / Duplicate Transaction"
                          className="inline-flex items-center justify-center h-6 w-6 rounded hover:bg-rose-500/15 text-muted-foreground hover:text-rose-400 cursor-pointer border-none bg-transparent transition-colors"
                        >
                          <Trash size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-t border-border bg-muted/10">
              <button
                type="button"
                onClick={() => setHistoryPolicyId(null)}
                className="inline-flex items-center h-8 px-3 rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                Close
              </button>

              <button
                type="button"
                onClick={() => exportHistoryCsv(historyTxns)}
                className="inline-flex items-center h-8 px-3 rounded-lg bg-primary text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer"
              >
                Export CSV
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Record / Edit Client Payment Modal */}
      {paymentModalTx && (
        <RecordPaymentModal
          tx={paymentModalTx}
          policies={policies}
          clients={clients}
          settings={settings}
          countryCode={countryCode}
          fmt={fmt}
          onClose={() => setPaymentModalTx(null)}
          onSave={handleSavePayment}
        />
      )}

      {/* Quick Policy Correction Modal (Pure in-place SQLite overwrite) */}
      {quickEditState && (
        <PolicyQuickEditModal
          isOpen={Boolean(quickEditState)}
          onClose={() => setQuickEditState(null)}
          policy={quickEditState.policy}
          client={quickEditState.client}
          transaction={quickEditState.transaction}
          onSave={handleSaveQuickEdit}
          onOpenFullWizard={(pol) => {
            const editPage = pol?.policyType?.toLowerCase()?.includes("commercial") ? "CommercialLines" : "AutoQuote";
            useAppStore.getState().setActiveClientId?.(pol.clientId);
            useAppStore.getState().setActivePage?.(editPage);
          }}
        />
      )}

      {/* Export to Xero / QuickBooks / Tally Modal */}
      <ExportAccountingModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        journalEntries={journalEntries}
        clients={clients}
        policies={policies}
      />

      {/* Smart Bank Statement Reconciliation Modal */}
      <BankStatementReconcileModal
        isOpen={showReconcileModal}
        onClose={() => setShowReconcileModal(false)}
        policies={policies}
        clients={clients}
        installments={allInstallments}
        onReconcileSuccess={handleReconcileSuccess}
      />

      {/* ── Enterprise Export Customizer Modal ── */}
      <ExportCustomizerModal
        isOpen={isCustomExportModalOpen}
        onClose={() => setIsCustomExportModalOpen(false)}
        title={viewMode === "banking" ? "Export Cash & Receipts to CSV" : "Export Policy Transactions Audit to CSV"}
        entityKey={viewMode === "banking" ? "cash_receipts" : "policy_transactions"}
        recordCount={filtered.length}
        isAllMatching={true}
        defaultFilename={
          viewMode === "banking"
            ? "cash-and-receipts-complete-ledger-" + new Date().toISOString().split("T")[0] + ".csv"
            : "policy-transactions-complete-audit-" + new Date().toISOString().split("T")[0] + ".csv"
        }
        columns={policyTxnExportColumns}
        sampleRows={filtered.slice(0, 50)}
        onExport={handlePerformExportAll}
      />
    </div>
  );
}

// ─── RECORD / EDIT CLIENT PAYMENT MODAL ──────────────────────────────────────
const RecordPaymentModal = React.memo(function RecordPaymentModal({ tx, policies = [], clients = [], settings = {}, countryCode: countryCodeProp, fmt = (v) => `$${v}`, onClose, onSave }) {
  const countryCode = countryCodeProp || String(settings?.countryCode || settings?.region || "MY").toUpperCase();
  const PAYMENT_METHODS = useMemo(() => getPaymentMethodsForRegion(countryCode), [countryCode]);
  const [selectedPolicyId, setSelectedPolicyId] = useState(tx.policyId || "");
  const [paymentMethod, setPaymentMethod] = useState(
    tx.paymentMethod || (tx.txType === "Payment" || tx.txType === "Direct FPX Settlement" ? (countryCode === "IN" ? "UPI / QR Code" : "FPX Online Banking") : "Bank Wire / Transfer")
  );
  const [reference, setReference] = useState(tx.reference || tx.sourceRecordId || "");
  const [paymentDate, setPaymentDate] = useState(() => {
    const raw = tx.date || tx.effectiveDate || tx.startDate;
    return raw ? String(raw).slice(0, 10) : new Date().toISOString().slice(0, 10);
  });
  const paymentDateRef = useRef(paymentDate);
  const handlePaymentDateChange = (val) => {
    paymentDateRef.current = val;
    setPaymentDate(val);
  };
  const [status, setStatus] = useState(tx.status || "Settled");
  const [basePremium, setBasePremium] = useState(Number(tx.premium ?? tx.amount ?? 0));
  const [notes, setNotes] = useState(tx.note || tx.description || "");
  const [saving, setSaving] = useState(false);

  // Sync policy selection if created from new
  const selectedPolicy = useMemo(() => {
    return policies.find((p) => String(p.id) === String(selectedPolicyId)) || null;
  }, [policies, selectedPolicyId]);

  useEffect(() => {
    if (selectedPolicy && !tx.id) {
      setBasePremium(Number(selectedPolicy.premium ?? selectedPolicy.annualPremium ?? 0));
    }
  }, [selectedPolicy, tx.id]);

  const clientName = tx.clientName || selectedPolicy?.clientName || "Valued Client";
  const policyNo = tx.policyNo || tx.policyNumber || selectedPolicy?.policyNumber || selectedPolicy?.policyNo || "—";
  const insurer = tx.insurer || selectedPolicy?.insurer || selectedPolicy?.carrier || "—";
  const policyType = tx.policyType || selectedPolicy?.policyType || "General Insurance";

  // Auto tax & stamp calculations
  const taxAmount = Math.round(basePremium * 0.08 * 100) / 100;
  const stampDuty = basePremium > 0 ? 10.0 : 0;
  const totalInvoiced = basePremium > 0 ? basePremium + taxAmount + stampDuty : basePremium;

  const handleSubmit = async (shouldPrint = false) => {
    if (saving) return;
    setSaving(true);
    try {
      const activeRaw = paymentDateRef.current || paymentDate;
      const cleanDate = toStorageIsoDate(activeRaw) || (activeRaw ? String(activeRaw).slice(0, 10) : new Date().toISOString().slice(0, 10));

      await onSave(
        {
          ...tx,
          policyId: selectedPolicyId || tx.policyId || selectedPolicy?.id,
          clientId: tx.clientId || selectedPolicy?.clientId,
          policyNo,
          policyNumber: policyNo,
          clientName,
          insurer,
          policyType,
          premium: basePremium,
          amount: totalInvoiced,
          totalDue: totalInvoiced,
          taxAmount,
          stampDuty,
          paymentMethod,
          reference: reference.trim() || `REF-${Date.now().toString(36).toUpperCase()}`,
          paymentDate: cleanDate,
          effectiveDate: cleanDate,
          date: cleanDate,
          startDate: cleanDate,
          status,
          notes,
          note: notes || `Mode: ${paymentMethod} | Ref: ${reference}`,
        },
        shouldPrint
      );
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const STATUS_OPTIONS = [
    "Settled",
    "Pending Payment",
    "Partially Paid",
    "Refunded",
  ];

  const modalJsx = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <CurrencyDollar size={18} weight="bold" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Record & Confirm Client Payment</h3>
              <p className="text-[11px] text-muted-foreground">
                Policy: <span className="font-mono text-foreground font-semibold">{policyNo}</span> · Client:{" "}
                <span className="text-foreground font-semibold">{clientName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors border-none bg-transparent cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6 space-y-4 flex-1 text-xs">
          {/* If creating new payment transaction, allow policy selection */}
          {!tx.id && (
            <div>
              <label className="block text-muted-foreground font-medium mb-1">Select Associated Policy *</label>
              <SearchablePolicyPicker
                value={selectedPolicyId}
                onChange={setSelectedPolicyId}
                policies={policies}
                clients={clients}
                placeholder="Search policy by number, client, carrier..."
              />
            </div>
          )}

          {/* Card 1: Amount & Tax Calculation Summary */}
          <div className="rounded-xl border border-border/80 bg-background p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Underwritten Base Premium:</span>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-mono font-bold text-foreground">{fmt(basePremium)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between text-muted-foreground text-[11px]">
              <span>+ Statutory SST (8%):</span>
              <span className="font-mono">{fmt(taxAmount)}</span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground text-[11px]">
              <span>+ Statutory Stamp Duty:</span>
              <span className="font-mono">{fmt(stampDuty)}</span>
            </div>
            <div className="border-t border-border pt-2 flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">Total Invoiced Amount (Collected from Client):</span>
              <span className="text-sm font-mono font-bold text-emerald-400">{fmt(totalInvoiced)}</span>
            </div>
          </div>

          {/* Card 2: Payment Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-muted-foreground font-medium mb-1">Payment Method / Mode *</label>
              <SelectField
                value={paymentMethod}
                onChange={setPaymentMethod}
                options={PAYMENT_METHODS}
              />
            </div>

            <div>
              <label className="block text-muted-foreground font-medium mb-1">Bank Reference / Voucher No. *</label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. REF-764274 or Bank Ref ID"
                className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm font-mono text-foreground outline-none focus:border-violet-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-muted-foreground font-medium mb-1">Payment Received Date *</label>
              <DateField value={paymentDate} onChange={handlePaymentDateChange} />
            </div>

            <div>
              <label className="block text-muted-foreground font-medium mb-1">Settlement Status *</label>
              <SelectField
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
              />
            </div>
          </div>

          <div>
            <label className="block text-muted-foreground font-medium mb-1">Memo / Accounting Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Client deposited via Maybank2u FPX online transfer..."
              className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-violet-500"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/20 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-border bg-background text-foreground hover:bg-muted cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className="px-4 py-2 text-xs font-bold rounded-lg border border-border bg-background text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              {saving ? "Saving..." : "Save Payment"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(true)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer shadow-sm"
            >
              <Printer size={15} /> Save & Issue Receipt
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
});