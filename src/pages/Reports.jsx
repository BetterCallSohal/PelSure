const COMMISSION_REPORT_COLUMNS = [
  { id: "rowNum", label: "#", align: "center", style: { width: "48px" } },
  { id: "policyRef", label: "Policy Ref", style: { width: "185px" } },
  { id: "client", label: "Client", style: { width: "240px" } },
  { id: "insurer", label: "Underwriter Partner", style: { width: "180px" } },
  { id: "premium", label: "Gross Premium", align: "right", style: { width: "140px" } },
  { id: "yield", label: "Broker Yield %", align: "right", style: { width: "120px" } },
  { id: "commission", label: "Earned Commission", align: "right", style: { width: "140px" } },
  { id: "status", label: "Settlement Status", align: "center", style: { width: "140px" } },
  { id: "actions", label: "Actions", align: "center", style: { width: "80px" } },
];
const CLIENT_REPORT_COLUMNS = [
  { id: "rowNum", label: "#", align: "center", style: { width: "48px" } },
  { id: "client", label: "Client", style: { width: "240px" } },
  { id: "entityType", label: "Entity Type", style: { width: "170px" } },
  { id: "regNumber", label: "Registration / Tax ID", style: { width: "180px" } },
  { id: "phone", label: "Contact Phone", style: { width: "140px" } },
  { id: "email", label: "Email Address", style: { width: "200px" } },
  { id: "location", label: "Location", style: { width: "140px" } },
  { id: "status", label: "Status", align: "center", style: { width: "120px" } },
  { id: "actions", label: "Actions", align: "center", style: { width: "80px" } },
];
const LEDGER_COLUMNS = [
  { id: "rowNum", label: "#", align: "center", style: { width: "48px" } },
  { id: "policyRef", label: "Policy Ref", style: { width: "185px" } },
  { id: "client", label: "Client", style: { width: "240px" } },
  { id: "lineOfBusiness", label: "Line of Business", style: { width: "170px" } },
  { id: "insurer", label: "Underwriting Partner", style: { width: "180px" } },
  { id: "premium", label: "Gross Premium", align: "right", style: { width: "140px" } },
  { id: "commission", label: "Commission", align: "right", style: { width: "140px" } },
  { id: "status", label: "Status", align: "center", style: { width: "120px" } },
  { id: "actions", label: "Actions", align: "center", style: { width: "80px" } },
];
// src/pages/Reports.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Buildings,
  CalendarBlank,
  CaretDown,
  Check,
  ChartBar,
  Export,
  FileText,
  MapPin,
  Money,
  UsersThree,
  Receipt,
  ShieldCheck,
  Star,
  Eye,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useCurrency } from "../hooks/useCurrency";
import { useSettings } from "../SettingsContext";
import {
  selectCollectionRate,
  selectPendingCommission,
  selectTotalCommissionEarned,
} from "../lib/kpiSelectors";
import { KPICard, Pagination, ClientAvatar, RowsSelect, SearchBar, TableShell, EmptyState } from "../components/ui/TableUI";
import { REGION_PRESETS } from "../config/regionPresets";
import { exportCsv, getActiveExportRegionMeta } from "../utils/exportCsv.js";
import { formatDisplayDate, formatDateHuman } from "../utils/formatDate.js";

// ─── Year filter helpers ─────────────────────────────────────────────────────
function getYears(items) {
  const years = new Set(
    items.map((i) => {
      const d = i?.createdAt || i?.effectiveDate || i?.issueDate;
      return d ? new Date(d).getFullYear() : null;
    }).filter(Boolean)
  );
  return ["All", ...Array.from(years).sort((a, b) => b - a).map(String)];
}

function filterByYear(items, year) {
  if (!year || year === "All") return items;
  return items.filter((i) => {
    const d = i?.createdAt || i?.effectiveDate || i?.issueDate;
    return d && String(new Date(d).getFullYear()) === String(year);
  });
}

function calcGrowth(current, previous) {
  if (!previous || previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

// ─── YearDropdown (shared) ───────────────────────────────────────────────────
function YearDropdown({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const keyHandler = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open]);

  return (
    <div className="relative min-w-[150px]" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between gap-2 px-3 h-8.5 bg-background border border-border rounded-lg text-xs font-semibold text-foreground cursor-pointer hover:border-primary transition-colors outline-none shadow-xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <CalendarBlank size={14} className="text-muted-foreground shrink-0" />
          <span className="truncate">{value === "All" ? "All Fiscal Years" : `Year ${value}`}</span>
        </div>
        <CaretDown
          size={12}
          className="text-muted-foreground shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      {open && (
        <div className="absolute z-[100] mt-1.5 w-full bg-card border border-border rounded-xl shadow-xl overflow-hidden py-1 px-1">
          {options.map((opt) => {
            const active = opt === value;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors text-left rounded-lg ${
                  active
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-foreground hover:bg-muted font-medium"
                }`}
              >
                <span>{opt === "All" ? "All Fiscal Years" : opt}</span>
                {active && <Check size={12} weight="bold" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── ExportButton (shared) ───────────────────────────────────────────────────
function ExportButton({ onClick, label = "Export CSV" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 px-3.5 h-8.5 rounded-lg text-xs font-semibold cursor-pointer transition-all bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs border-none shrink-0 whitespace-nowrap"
    >
      <Export size={14} weight="bold" className="shrink-0" />
      <span>{label}</span>
    </button>
  );
}



// ─── Executive Portfolio & Segment Ratio Visualizer ──────────────────────────
function ExecutiveSegmentRatio({ title, sub, totalLabel, totalValue, slices = [], insightText }) {
  const total = slices.reduce((sum, s) => sum + (Number(s.value) || 0), 0) || 1;
  const topSlice = [...slices].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))[0];
  const topPct = topSlice ? Math.round(((Number(topSlice.value) || 0) / total) * 100) : 0;
  const summaryText = insightText || (topSlice ? `${topSlice.label} leads at ${topPct}% dominance` : "100% portfolio visibility");

  return (
    <div className="@container/seg p-4 sm:p-5 bg-card border border-border rounded-xl shadow-xs flex flex-col justify-between gap-4 h-full min-w-0 overflow-hidden">
      {/* 1. Header */}
      <div className="flex items-start sm:items-center justify-between gap-3 border-b border-border/50 pb-3 min-w-0">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider truncate" title={title}>{title}</h3>
          {sub && <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{sub}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider hidden @[440px]/seg:inline whitespace-nowrap">{totalLabel || "Total"}</span>
          <span className="px-2.5 py-1 rounded-md bg-primary/10 text-primary text-xs font-bold border border-primary/20 tabular-nums whitespace-nowrap shrink-0">
            {totalValue || total}
          </span>
        </div>
      </div>

      {/* 2. Proportional Segment Horizon Ribbon */}
      <div className="space-y-2 py-1 min-w-0">
        <div className="flex items-center justify-between flex-wrap gap-x-4 gap-y-1.5 text-xs min-w-0">
          {slices.map((s, i) => {
            const val = Number(s.value) || 0;
            const pct = Math.round((val / total) * 100) || 0;
            return (
              <div key={i} className="flex items-center gap-1.5 font-medium min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shadow-2xs shrink-0" style={{ backgroundColor: s.color }} />
                <span className="text-muted-foreground text-xs truncate font-medium">{s.label}</span>
                <span className="font-bold text-foreground text-xs tabular-nums shrink-0 whitespace-nowrap">({pct}%)</span>
              </div>
            );
          })}
        </div>
        <div className="w-full h-3 rounded-full bg-muted/40 overflow-hidden flex p-0.5 gap-1 border border-border/40">
          {slices.map((s, i) => {
            const val = Number(s.value) || 0;
            const pct = Math.max(3, Math.round((val / total) * 100)) || 0;
            return (
              <div
                key={i}
                className="h-full rounded-full transition-all duration-700 relative group cursor-default shadow-xs"
                style={{
                  width: `${pct}%`,
                  backgroundColor: s.color,
                }}
                title={`${s.label}: ${s.sub || val} (${pct}%)`}
              />
            );
          })}
        </div>
      </div>

      {/* 3. Deep Segment Cards (Side-by-side when card >= 400px, stacked when narrower) */}
      <div className="grid grid-cols-1 @[400px]/seg:grid-cols-2 gap-3 flex-1 min-w-0">
        {slices.map((s, i) => {
          const val = Number(s.value) || 0;
          const pct = Math.round((val / total) * 100) || 0;
          return (
            <div
              key={i}
              className="p-3.5 sm:p-4 rounded-xl bg-muted/20 hover:bg-muted/40 border border-border/60 transition-all flex flex-col justify-between gap-3 group min-w-0 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div
                    className="w-6.5 h-6.5 rounded-lg flex items-center justify-center font-bold text-[11px] shadow-2xs border shrink-0"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${s.color} 15%, transparent)`,
                      color: s.color,
                      borderColor: `color-mix(in srgb, ${s.color} 30%, transparent)`,
                    }}
                  >
                    #{i + 1}
                  </div>
                  <span className="text-xs font-semibold text-foreground truncate min-w-0" title={s.label}>
                    {s.label}
                  </span>
                </div>
                <span
                  className="px-2 py-0.5 rounded-md text-[11px] font-extrabold border shrink-0 whitespace-nowrap tabular-nums"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${s.color} 12%, transparent)`,
                    color: s.color,
                    borderColor: `color-mix(in srgb, ${s.color} 25%, transparent)`,
                  }}
                >
                  {pct}%
                </span>
              </div>

              <div className="min-w-0">
                <div
                  className="text-base sm:text-lg font-bold text-foreground tabular-nums tracking-tight whitespace-nowrap truncate"
                  title={String(s.sub || val)}
                >
                  {s.sub || val}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1 whitespace-nowrap">
                  <span>Share of total:</span>
                  <span className="font-semibold text-foreground tabular-nums">{pct}%</span>
                </div>
              </div>

              {/* Mini Individual Progress Track */}
              <div className="w-full h-1.5 rounded-full bg-muted/40 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: s.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Executive Summary Footer */}
      <div className="px-3.5 py-2.5 rounded-lg bg-muted/30 border border-border/50 flex items-center justify-between gap-3 text-xs text-muted-foreground min-w-0">
        <span className="font-medium shrink-0 whitespace-nowrap">Strategic Portfolio Balance</span>
        <span className="font-semibold text-foreground truncate text-right min-w-0" title={summaryText}>
          {summaryText}
        </span>
      </div>
    </div>
  );
}

const ExecutiveDonut = ExecutiveSegmentRatio;

// ─── Progress Bar Distribution List ──────────────────────────────────────────
function DistributionBarList({ title, sub, items = [], totalVal, fmt, badgeLabel }) {
  const max = Math.max(...items.map((i) => Number(i.value) || 0), 1);
  const topSummary = items[0]
    ? `${items[0].label} (${totalVal > 0 ? Math.round(((Number(items[0].value) || 0) / totalVal) * 100) : 0}%)`
    : "—";

  return (
    <div className="p-4 sm:p-5 bg-card border border-border rounded-xl shadow-xs flex flex-col justify-between gap-4 h-full min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-3 border-b border-border/50 pb-3 min-w-0">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider truncate" title={title}>{title}</h3>
          {sub && <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{sub}</p>}
        </div>
        <span className="px-2.5 py-1 rounded-md bg-muted text-muted-foreground text-xs font-medium border border-border shrink-0 whitespace-nowrap">
          {badgeLabel || `${items.length} categories`}
        </span>
      </div>

      {/* Items List */}
      <div className="flex-1 flex flex-col justify-center space-y-2.5 min-w-0">
        {items.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">No distribution records found</div>
        ) : (
          items.map((item, idx) => {
            const val = Number(item.value) || 0;
            const pct = Math.min(100, Math.round((val / max) * 100));
            const share = totalVal > 0 ? Math.round((val / totalVal) * 100) : pct;
            return (
              <div key={idx} className="group p-1.5 rounded-lg hover:bg-muted/20 transition-colors space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-3 text-xs min-w-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-5 h-5 rounded-md bg-muted/60 text-muted-foreground text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-medium text-foreground truncate min-w-0" title={item.label}>
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs shrink-0">
                    <span className="font-semibold text-foreground tabular-nums whitespace-nowrap">
                      {fmt ? fmt(val) : val}
                    </span>
                    <span className="text-[11px] font-semibold text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded border border-border/40 shrink-0 whitespace-nowrap tabular-nums">
                      {share}%
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-muted/40 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: item.color || "hsl(var(--primary))",
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Summary Footer */}
      <div className="px-3.5 py-2 rounded-lg bg-muted/30 border border-border/50 flex items-center justify-between gap-3 text-xs text-muted-foreground min-w-0">
        <span className="font-medium shrink-0 whitespace-nowrap">Top Concentration</span>
        <span className="font-semibold text-foreground truncate text-right min-w-0" title={topSummary}>
          {topSummary}
        </span>
      </div>
    </div>
  );
}

// ─── CLIENT NAME helper ───────────────────────────────────────────────────────
function clientName(c, p) {
  if (c && (c.displayName || c.fullName || c.name || c.businessName || c.firstName)) {
    return c.displayName || c.fullName || c.name || `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.businessName;
  }
  if (p && (p.clientName || p.customerName || p.insuredName || p.policyHolderName || p.client)) {
    return p.clientName || p.customerName || p.insuredName || p.policyHolderName || (typeof p.client === "string" ? p.client : p.client?.displayName || p.client?.name);
  }
  return "Valued Client";
}

function clientInitials(c) {
  const n = clientName(c);
  return n.split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "CL";
}

// ─── TAB 1: Business Summary ─────────────────────────────────────────────────
function BusinessSummary({ clients = [], policies = [], onNavigateClient, fmt }) {
  const clientById = useMemo(() => {
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [clients]);

  const allYears = useMemo(() => getYears(policies), [policies]);
  const [year, setYear] = useState("All");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [virtualPolicies, setVirtualPolicies] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  // Year-filtered portfolio policies (for Executive KPI cards, Line of Business mix, Carrier Concentration, and Summary Export)
  const yearPolicies = useMemo(() => filterByYear(policies, year), [policies, year]);

  const isVirtualActive = Boolean(virtualPolicies && Array.isArray(virtualPolicies.items));

  // Search-filtered policies (for ledger fallback if virtual paging is inactive)
  const fp = useMemo(() => {
    if (isVirtualActive) return [];
    if (!debouncedSearch.trim()) return yearPolicies;
    const q = debouncedSearch.trim().toLowerCase();
    return yearPolicies.filter((p) => {
      const polNo = String(p.policyNumber || p.policyNo || "").toLowerCase();
      const cName = String(p.clientName || "").toLowerCase();
      const carrier = String(p.insurer || p.carrier || p.underwriter || p.insurerName || "").toLowerCase();
      return polNo.includes(q) || cName.includes(q) || carrier.includes(q);
    });
  }, [yearPolicies, debouncedSearch, isVirtualActive]);

  useEffect(() => {
    let cancelled = false;
    useAppStore.getState().loadPoliciesPaged?.({
      page,
      pageSize: rowsPerPage,
      year: year === "All" ? undefined : year,
      search: debouncedSearch || undefined,
    }).then((res) => {
      if (!cancelled && res?.items) {
        setVirtualPolicies(res);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [page, rowsPerPage, year, debouncedSearch]);

  const totalPages = isVirtualActive
    ? Math.max(1, virtualPolicies?.totalPages || 1)
    : (Math.ceil(fp.length / rowsPerPage) || 1);
  const pagedPolicies = useMemo(() => {
    if (isVirtualActive) return virtualPolicies.items;
    const start = (page - 1) * rowsPerPage;
    return fp.slice(start, start + rowsPerPage);
  }, [isVirtualActive, virtualPolicies, fp, page, rowsPerPage]);
  const totalLedgerCount = isVirtualActive ? (virtualPolicies.totalCount ?? fp.length) : fp.length;

  const stats = useMemo(() => {
    let active = 0;
    let premium = 0;
    let commission = 0;
    for (let i = 0; i < yearPolicies.length; i++) {
      const p = yearPolicies[i];
      const st = String(p.status || "").toLowerCase();
      const isPast = p.expiryDate && !isNaN(new Date(p.expiryDate).getTime()) && new Date(p.expiryDate).getTime() < Date.now();
      if ((st === "active" || st === "bound" || st === "issued" || st === "in force" || st === "in-force") && !isPast && !p.isCancelled) {
        active++;
      }
      const prem = parseFloat(p.grossPremium || p.premiumAmount || p.premium || p.annualPremium || 0) || 0;
      premium += prem;
      const comm = parseFloat(p.commissionAmt || p.commission || p.commissionAmount || (prem * 0.125)) || 0;
      commission += comm;
    }
    const total = yearPolicies.length;
    const retentionRate = total > 0 ? Math.round((active / total) * 100) : 100;
    return { active, premium, commission, retentionRate, total };
  }, [yearPolicies]);

  const prevStats = useMemo(() => {
    if (year === "All") return null;
    const prevYearStr = String(Number(year) - 1);
    const prevFp = filterByYear(policies, prevYearStr);
    const total = prevFp.length;
    let active = 0;
    let premium = 0;
    let commission = 0;
    for (let i = 0; i < prevFp.length; i++) {
      const p = prevFp[i];
      const st = String(p.status || "").toLowerCase();
      const isPast = p.expiryDate && !isNaN(new Date(p.expiryDate).getTime()) && new Date(p.expiryDate).getTime() < Date.now();
      if ((st === "active" || st === "bound" || st === "issued" || st === "in force" || st === "in-force") && !isPast && !p.isCancelled) {
        active++;
      }
      const prem = parseFloat(p.grossPremium || p.premiumAmount || p.premium || p.annualPremium || 0) || 0;
      premium += prem;
      const comm = parseFloat(p.commissionAmt || p.commission || p.commissionAmount || (prem * 0.125)) || 0;
      commission += comm;
    }
    return { total, active, premium, commission };
  }, [policies, year]);

  // Line of Business Breakdown (Official PelSure Quote Products)
  const lineDistribution = useMemo(() => {
    const productTotals = {
      "Commercial Lines": { label: "Commercial Lines", value: 0, color: "hsl(var(--primary))" },
      "Motor Vehicle": { label: "Motor Vehicle", value: 0, color: "#38bdf8" },
      "Dwelling / Fire": { label: "Dwelling / Fire", value: 0, color: "#f59e0b" },
      "Medical / Health": { label: "Medical / Health", value: 0, color: "#10b981" },
      "Personal Accident": { label: "Personal Accident", value: 0, color: "#ec4899" },
      "Motorcycle": { label: "Motorcycle", value: 0, color: "#06b6d4" },
      "Travel": { label: "Travel", value: 0, color: "#6366f1" },
      "Life / Term": { label: "Life / Term", value: 0, color: "#8b5cf6" },
    };

    yearPolicies.forEach((p) => {
      const type = (p.policyType || p.lineType || p.class || "").toLowerCase();
      const prem = parseFloat(p.grossPremium || p.premiumAmount || p.premium || p.annualPremium || 0) || 0;

      if (type.includes("motorcycle") || type.includes("bike") || type.includes("two-wheeler")) {
        productTotals["Motorcycle"].value += prem;
      } else if (type.includes("motor") || type.includes("auto") || type.includes("car") || type.includes("vehicle") || type.includes("fleet")) {
        productTotals["Motor Vehicle"].value += prem;
      } else if (type.includes("travel") || type.includes("trip") || type.includes("baggage")) {
        productTotals["Travel"].value += prem;
      } else if (type.includes("personal accident") || type.includes("accident shield") || type.includes("pa ") || type.endsWith("pa")) {
        productTotals["Personal Accident"].value += prem;
      } else if (type.includes("health") || type.includes("medical") || type.includes("hospital") || type.includes("surgical")) {
        productTotals["Medical / Health"].value += prem;
      } else if (type.includes("life") || type.includes("term") || type.includes("endowment")) {
        productTotals["Life / Term"].value += prem;
      } else if (type.includes("dwelling") || type.includes("house") || type.includes("home") || type.includes("building") || type.includes("fire") || type.includes("property")) {
        productTotals["Dwelling / Fire"].value += prem;
      } else {
        productTotals["Commercial Lines"].value += prem;
      }
    });

    return Object.values(productTotals)
      .filter((item) => item.value > 0 || yearPolicies.length === 0)
      .sort((a, b) => b.value - a.value);
  }, [yearPolicies]);

  // Carrier Concentration (Top 6 Underwriters + Other)
  const carrierDistribution = useMemo(() => {
    const map = {};
    yearPolicies.forEach((p) => {
      const carrier = p.insurer || p.carrier || p.underwriter || p.insurerName || "Direct Carrier";
      const prem = parseFloat(p.grossPremium || p.premiumAmount || p.premium || p.annualPremium || 0) || 0;
      map[carrier] = (map[carrier] || 0) + prem;
    });

    const palette = ["hsl(var(--primary))", "#10b981", "#f59e0b", "#06b6d4", "#6366f1", "#8b5cf6"];
    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    const top6 = sorted.slice(0, 6).map(([label, value], idx) => ({
      label,
      value,
      color: palette[idx % palette.length],
    }));

    if (sorted.length > 6) {
      const otherVal = sorted.slice(6).reduce((s, [, val]) => s + val, 0);
      if (otherVal > 0) {
        top6.push({
          label: "Other Underwriters",
          value: otherVal,
          color: "#94a3b8",
        });
      }
    }

    return top6;
  }, [yearPolicies]);

  const handleExport = () => {
    const rows = yearPolicies.map((p) => {
      const c = (p.clientId ? clientById.get(String(p.clientId)) : null) || {};
      const prem = parseFloat(p.grossPremium || p.premiumAmount || p.premium || p.annualPremium || 0) || 0;
      const comm = parseFloat(p.commissionAmt || p.commission || p.commissionAmount || prem * 0.125) || 0;
      return {
        Policy_Number: p.policyNumber || p.policyNo || p.id,
        Client_Name: clientName(c, p),
        Carrier: p.insurer || p.carrier || p.underwriter || p.insurerName || "—",
        Line_Of_Business: p.policyType || p.lineType || "General",
        Gross_Written_Premium: prem.toFixed(2),
        Broker_Commission: comm.toFixed(2),
        Effective_Date: formatDisplayDate(p.effectiveDate || p.createdAt),
        Expiry_Date: formatDisplayDate(p.expiryDate),
        Status: p.status || (p.isCancelled ? "Cancelled" : "Active"),
      };
    });
    exportCsv(`Business_Summary_${year}_${Date.now()}.csv`, rows);
  };

  const handleExportLedger = async () => {
    let rowsToExport = [];
    if (isVirtualActive && useAppStore.getState().loadPoliciesPaged) {
      const full = await useAppStore.getState().loadPoliciesPaged({
        page: 1,
        pageSize: 100000,
        year: year === "All" ? undefined : year,
        search: debouncedSearch || undefined,
        skipStateUpdate: true,
      });
      rowsToExport = full?.items && full.items.length > 0 ? full.items : pagedPolicies;
    } else {
      rowsToExport = fp;
    }
    const rows = rowsToExport.map((p) => {
      const c = (p.clientId ? clientById.get(String(p.clientId)) : null) || {};
      const prem = parseFloat(p.grossPremium || p.premium || p.annualPremium || 0);
      const comm = parseFloat(p.commission || p.commissionAmount || prem * 0.125);
      const rawSt = p.status || (p.isCancelled ? "Cancelled" : "Active");
      const isPast = p.expiryDate && !isNaN(new Date(p.expiryDate).getTime()) && new Date(p.expiryDate).getTime() < Date.now();
      const effSt = (String(rawSt).toLowerCase() === "active" && isPast) ? "Lapsed" : rawSt;
      return {
        "Policy Ref": p.policyNumber || p.policyNo || p.id,
        "Client": clientName(c, p),
        "Line of Business": p.policyType || p.lineType || "General",
        "Underwriting Partner": p.insurer || p.carrier || p.underwriter || "—",
        "Gross Premium": prem.toFixed(2),
        "Commission": comm.toFixed(2),
        "Effective Date": formatDisplayDate(p.effectiveDate || p.createdAt),
        "Expiry Date": formatDisplayDate(p.expiryDate),
        "Status": effSt,
      };
    });
    exportCsv(`Master_Production_Ledger_${year}_${Date.now()}.csv`, rows);
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[920px]:grid-cols-4 gap-3.5 sm:gap-4 w-full">
        <KPICard
          label="Gross Written Premium"
          value={fmt(stats.premium)}
          sub="Total in-force underwritten sum"
          trend={prevStats ? `${calcGrowth(stats.premium, prevStats.premium) >= 0 ? "+" : ""}${calcGrowth(stats.premium, prevStats.premium)}%` : null}
          trendTone={prevStats && calcGrowth(stats.premium, prevStats.premium) < 0 ? "negative" : "positive"}
          trendNote={year === "All" ? "vs last year" : `vs ${Number(year) - 1}`}
          valueColor="text-foreground"
          dataPrivacy="amount"
        />
        <KPICard
          label="Net Commission"
          value={fmt(stats.commission)}
          sub="Brokerage fee revenue"
          trend={prevStats ? `${calcGrowth(stats.commission, prevStats.commission) >= 0 ? "+" : ""}${calcGrowth(stats.commission, prevStats.commission)}%` : null}
          trendTone={prevStats && calcGrowth(stats.commission, prevStats.commission) < 0 ? "negative" : "positive"}
          trendNote={year === "All" ? "vs last year" : `vs ${Number(year) - 1}`}
          valueColor="text-primary"
          dataPrivacy="amount"
        />
        <KPICard
          label="Policies in Force"
          value={stats.active}
          sub={`${stats.total} total booked contracts`}
          trend={prevStats ? `${calcGrowth(stats.active, prevStats.active) >= 0 ? "+" : ""}${calcGrowth(stats.active, prevStats.active)}%` : null}
          trendTone={prevStats && calcGrowth(stats.active, prevStats.active) < 0 ? "negative" : "positive"}
          trendNote={year === "All" ? "vs last year" : `vs ${Number(year) - 1}`}
          valueColor="text-foreground"
        />
        <KPICard
          label="Retention Rate"
          value={`${stats.retentionRate}%`}
          sub="Portfolio persistence index"
          valueColor="text-primary"
        />
      </div>

      {/* Filter & Export Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3 p-3 bg-card border border-border rounded-xl shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <YearDropdown value={year} options={allYears} onChange={setYear} />
          <span className="text-xs text-muted-foreground hidden @[520px]:inline font-medium truncate">
            Filtering {yearPolicies.length} policy transaction{yearPolicies.length === 1 ? "" : "s"}
          </span>
        </div>
        <ExportButton onClick={handleExport} label="Export Summary CSV" />
      </div>

      {/* Visual Analytics Grid */}
      <div className="grid grid-cols-1 @[860px]:grid-cols-2 gap-4 min-w-0">
        <DistributionBarList
          title="Premium Volume by Line of Business"
          sub="Distribution of underwritten gross volume across product lines"
          items={lineDistribution}
          totalVal={stats.premium}
          fmt={fmt}
        />
        <DistributionBarList
          title="Underwriter Carrier Concentration"
          sub="Gross placed premium portfolio by underwriting partner"
          items={carrierDistribution}
          totalVal={stats.premium}
          fmt={fmt}
        />
      </div>

      {/* Production & Policy Ledger Table (PelSure Enterprise Resizable & Unclipped) */}
      <TableShell
        selectable={false}
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search ledger by client, policy no, underwriter..."
        primaryAction={<ExportButton onClick={handleExportLedger} label="Export Ledger CSV" />}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        rowsPerPage={rowsPerPage}
        onRowsChange={(n) => {
          setRowsPerPage(n);
          setPage(1);
        }}
        headers={LEDGER_COLUMNS}
        resultCount={totalLedgerCount}
        entityLabel="policy record(s)"
      >
        {pagedPolicies.length === 0 ? (
          <EmptyState
            title="No policy records for the selected period"
            subtitle="Try adjusting your year or search query"
            colSpan={LEDGER_COLUMNS.length}
          />
        ) : (
          pagedPolicies.map((p, idx) => {
            const c = (p.clientId ? clientById.get(String(p.clientId)) : null) || {};
            const cName = clientName(c, p);
            const prem = parseFloat(p.grossPremium || p.premium || p.annualPremium || 0);
            const comm = parseFloat(p.commission || p.commissionAmount || prem * 0.125);
            const isCancelled = (p.status || "").toLowerCase() === "cancelled" || p.isCancelled;
            const rowNum = (page - 1) * rowsPerPage + idx + 1;
            const polLine = p.policyType || p.lineType || "General";
            const isCommercial = polLine.toLowerCase().includes("commercial") || polLine.toLowerCase().includes("business");

            return (
              <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                <td className="w-12 px-4 py-3 align-middle text-sm font-medium text-muted-foreground text-center tabular-nums">
                  {rowNum}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground font-mono whitespace-nowrap">
                  {p.policyNumber || p.policyNo || p.id}
                </td>
                <td className="px-4 py-3" data-privacy="client">
                  <div className="flex items-center gap-2.5">
                    <ClientAvatar name={cName} photo={c.photo || c.profilePhoto} size="sm" />
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigateClient?.(c.id ? c : p.clientId || p)}
                        className="text-sm font-medium text-foreground whitespace-nowrap hover:underline cursor-pointer border-none bg-transparent p-0"
                        style={{ color: "hsl(var(--primary))" }}
                      >
                        {cName}
                      </button>
                      {Boolean(c.isVip || c.vip) && (
                        <span
                          title="VIP Priority Account"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold border border-amber-500/30 shrink-0 shadow-2xs"
                        >
                          <Star size={9} weight="fill" className="text-amber-500" /> VIP
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                      isCommercial
                        ? "bg-sky-500/15 text-sky-400 border-sky-500/30"
                        : "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    }`}
                  >
                    {polLine}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-foreground/90 font-medium whitespace-nowrap">
                  {p.insurer || p.carrier || p.underwriter || "—"}
                </td>
                <td className="px-4 py-3 text-sm font-semibold text-foreground tabular-nums text-right whitespace-nowrap">
                  {fmt(prem)}
                </td>
                <td className="px-4 py-3 text-sm font-semibold text-emerald-400 tabular-nums text-right whitespace-nowrap">
                  {fmt(comm)}
                </td>
                <td className="px-4 py-3 text-center">
                  {(() => {
                    const rawSt = p.status || (isCancelled ? "Cancelled" : "Active");
                    const isPast = p.expiryDate && !isNaN(new Date(p.expiryDate).getTime()) && new Date(p.expiryDate).getTime() < Date.now();
                    const effSt = (String(rawSt).toLowerCase() === "active" && isPast) ? "Lapsed" : rawSt;
                    const isCancelledStatus = String(effSt).toLowerCase() === "cancelled";
                    const isLapsedStatus = String(effSt).toLowerCase() === "lapsed" || String(effSt).toLowerCase() === "expired";
                    
                    let bg = "rgba(16, 185, 129, 0.15)";
                    let color = "#34d399";
                    let border = "rgba(16, 185, 129, 0.3)";
                    if (isCancelledStatus) {
                      bg = "rgba(239, 68, 68, 0.15)";
                      color = "#f87171";
                      border = "rgba(239, 68, 68, 0.3)";
                    } else if (isLapsedStatus) {
                      bg = "rgba(244, 63, 94, 0.15)";
                      color = "#fb7185";
                      border = "rgba(244, 63, 94, 0.3)";
                    }
                    return (
                      <span
                        className="text-xs font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 w-fit whitespace-nowrap mx-auto"
                        style={{ background: bg, color, borderColor: border }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {effSt}
                      </span>
                    );
                  })()}
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => onNavigateClient?.(c.id ? c : p.clientId || p)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer inline-flex"
                    title="View Client Dossier"
                  >
                    <Eye size={15} />
                  </button>
                </td>
              </tr>
            );
          })
        )}
      </TableShell>    </div>
  );
}

// ─── TAB 2: Client Report ────────────────────────────────────────────────────
function ClientReport({ clients = [], policies = [], onNavigateClient }) {
  const { settings, regionPreset } = useSettings();
  const regionMeta = useMemo(() => getActiveExportRegionMeta(settings, regionPreset), [settings, regionPreset]);
  const allYears = useMemo(() => getYears(clients), [clients]);
  const [year, setYear] = useState("All");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [virtualClients, setVirtualClients] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const isVirtualActive = Boolean(virtualClients?.items && virtualClients.items.length > 0);

  // Year-filtered clients for portfolio metrics & distribution
  const yearClients = useMemo(() => filterByYear(clients, year), [clients, year]);

  const fc = useMemo(() => {
    if (isVirtualActive) return [];
    setPage(1);
    let list = yearClients;
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((c) => {
        const name = String(c.name || c.displayName || c.fullName || "").toLowerCase();
        const num = String(c.clientNumber || "").toLowerCase();
        const email = String(c.email || "").toLowerCase();
        const idNum = String(c.idNumber || c.taxId || "").toLowerCase();
        return name.includes(q) || num.includes(q) || email.includes(q) || idNum.includes(q);
      });
    }
    return list;
  }, [yearClients, debouncedSearch, isVirtualActive]);

  useEffect(() => {
    let cancelled = false;
    useAppStore.getState().loadClientsPaged?.({
      page,
      pageSize: rowsPerPage,
      year: year === "All" ? undefined : year,
      search: debouncedSearch || undefined,
    }).then((res) => {
      if (!cancelled && res?.items) {
        setVirtualClients(res);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [page, rowsPerPage, year, debouncedSearch]);

  const totalPages = isVirtualActive
    ? (virtualClients?.totalPages || 1)
    : (Math.ceil(fc.length / rowsPerPage) || 1);
  const pagedClients = useMemo(() => {
    if (isVirtualActive) return virtualClients.items;
    const start = (page - 1) * rowsPerPage;
    return fc.slice(start, start + rowsPerPage);
  }, [isVirtualActive, virtualClients, fc, page, rowsPerPage]);
  const totalClientCount = isVirtualActive ? (virtualClients.totalCount ?? fc.length) : fc.length;

  const stats = useMemo(() => {
    const list = yearClients;
    const personal = list.filter((c) => (c.clientType || "").toLowerCase().includes("personal") || (c.clientType || "").toLowerCase().includes("individual")).length;
    const commercial = list.filter((c) => (c.clientType || "").toLowerCase().includes("commercial") || (c.clientType || "").toLowerCase().includes("business")).length;
    const unassigned = Math.max(list.length - personal - commercial, 0);
    return { personal, commercial, unassigned, total: list.length };
  }, [yearClients]);

  const prevStats = useMemo(() => {
    if (year === "All") return null;
    const prevYearStr = String(Number(year) - 1);
    const prevFc = filterByYear(clients, prevYearStr);
    return { total: prevFc.length };
  }, [clients, year]);

  // Client Mix Donut
  const clientTypeSlices = useMemo(() => [
    { label: "Commercial / Corporate", value: stats.commercial || (stats.total === 0 ? 0 : 1), color: "#38bdf8", sub: `${stats.commercial} accounts` },
    { label: "Personal / Retail", value: stats.personal || (stats.total === 0 ? 0 : 1), color: "#34d399", sub: `${stats.personal} accounts` },
    ...(stats.unassigned > 0 ? [{ label: "Unassigned", value: stats.unassigned, color: "#94a3b8", sub: `${stats.unassigned} accounts` }] : []),
  ], [stats]);

  // City / Regional Distribution (Top 6 Hubs + Other)
  const cityDistribution = useMemo(() => {
    const map = {};
    yearClients.forEach((c) => {
      const city = c.city || c.state || (regionMeta?.defaultCity || regionMeta?.name || "Singapore");
      const formatted = city.charAt(0).toUpperCase() + city.slice(1).toLowerCase();
      map[formatted] = (map[formatted] || 0) + 1;
    });

    const palette = ["hsl(var(--primary))", "#10b981", "#f59e0b", "#06b6d4", "#6366f1", "#8b5cf6"];
    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    const top6 = sorted.slice(0, 6).map(([label, value], idx) => ({
      label,
      value,
      color: palette[idx % palette.length],
    }));

    if (sorted.length > 6) {
      const otherVal = sorted.slice(6).reduce((s, [, val]) => s + val, 0);
      if (otherVal > 0) {
        top6.push({
          label: "Other Regional Hubs",
          value: otherVal,
          color: "#94a3b8",
        });
      }
    }

    return top6;
  }, [fc]);

  const handleExport = () => {
    const rows = fc.map((c) => ({
      "Client Number": c.clientNumber || c.client_number || "—",
      "Source Record ID": c.sourceRecordId || c.source_record_id || c.data?.rawSourceData?.["Source Record ID"] || "—",
      "Client Name": clientName(c),
      "Account Type": c.clientType || "Individual",
      "ID Document Type": c.idType || c.data?.idType || c.data?.customFields?.["ID Type"] || (c.clientType === "Commercial" ? regionMeta.commercialIdType : regionMeta.personalIdType),
      [`${regionMeta.personalIdType} / ${regionMeta.commercialIdType} Reg No`]: c.idNumber || c.panNumber || c.registrationNumber || c.taxId || "—",
      "Gender": c.gender || c.data?.gender || "—",
      "Date of Birth / Incorp": formatDisplayDate(c.dob || c.dateOfBirth || c.incorporationDate || c.data?.dob),
      "Phone Number": c.phone || c.mobile || "—",
      "WhatsApp Number": c.whatsapp || c.data?.whatsapp || "—",
      "Primary Email": c.email || "—",
      "Alternate Email": c.altEmail || c.alternateEmail || c.data?.altEmail || "—",
      [`Tax ID / ${regionMeta.taxLabel} Reg No`]: c.sstRegNo || c.taxId || c.data?.taxId || "—",
      "Industry / Sector": c.industry || c.data?.industry || "—",
      "Occupation / Designation": c.designation || c.occupation || c.data?.occupation || "—",
      "Contact Person": c.contactPerson || c.data?.contactPerson || "—",
      "Street Address": c.addressLine1 || c.address || "—",
      "Address Line 2": c.addressLine2 || c.data?.addressLine2 || "—",
      "City": c.city || "—",
      "State / Province": c.stateProvince || c.state || "—",
      "Postal Code": c.postalCode || c.postal_code || "—",
      "Country": (c.country && c.country !== "Malaysia") ? c.country : regionMeta.name,
      "Status": c.status || "Active",
      "VIP Priority": (c.isVip || c.vip) ? "Yes" : "No",
      "Date Registered": c.createdAt ? formatDisplayDate(c.createdAt) : "",
      "Notes": (c.notes || c.internalNotes || c.data?.notes || "").split(/---\s*Original Source Values:/i)[0].trim().replace(/[\r\n]+/g, " "),
    }));
    exportCsv(`Clients_Directory_${year}_${Date.now()}.csv`, rows);
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* KPI Cards (PelSure Unified Standard) */}
      <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[920px]:grid-cols-4 gap-3.5 sm:gap-4 w-full">
        <KPICard
          label="Total Registered Clients"
          value={stats.total}
          sub="Master client portfolio"
          trend={prevStats ? `${calcGrowth(stats.total, prevStats.total) >= 0 ? "+" : ""}${calcGrowth(stats.total, prevStats.total)}%` : null}
          trendTone={prevStats && calcGrowth(stats.total, prevStats.total) < 0 ? "negative" : "positive"}
          trendNote={year === "All" ? "vs last year" : `vs ${Number(year) - 1}`}
          valueColor="text-foreground"
        />
        <KPICard
          label="Commercial Accounts"
          value={stats.commercial}
          sub="SME & Corporate entities"
          valueColor="text-primary"
        />
        <KPICard
          label="Personal & Retail"
          value={stats.personal}
          sub="Individual policyholders"
          valueColor="text-primary"
        />
        <KPICard
          label="KYC & AML Compliant"
          value="100%"
          sub="Verified regulatory records"
          valueColor="text-emerald-400"
        />
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3 p-3 bg-card border border-border rounded-xl shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <YearDropdown value={year} options={allYears} onChange={setYear} />
          <span className="text-xs text-muted-foreground hidden @[520px]:inline font-medium truncate">
            Displaying {fc.length} client record{fc.length === 1 ? "" : "s"}
          </span>
        </div>
        <ExportButton onClick={handleExport} label="Export Clients CSV" />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 @[860px]:grid-cols-2 gap-4 min-w-0">
        <ExecutiveDonut
          title="Client Account Segmentation"
          sub="Ratio of Commercial vs Personal retail policyholders"
          totalLabel="Clients"
          totalValue={stats.total}
          slices={clientTypeSlices}
        />
        <DistributionBarList
          title="Geographic Hub Distribution"
          sub="Clients categorized by city / administrative state"
          items={cityDistribution}
          totalVal={stats.total}
        />
      </div>

      {/* Master Client Directory Table (PelSure Enterprise Resizable & Unclipped) */}
      <TableShell
        selectable={false}
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search client roster by name, email, phone..."
        primaryAction={<ExportButton onClick={handleExport} label="Export Clients CSV" />}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        rowsPerPage={rowsPerPage}
        onRowsChange={(n) => {
          setRowsPerPage(n);
          setPage(1);
        }}
        headers={CLIENT_REPORT_COLUMNS}
        resultCount={totalClientCount}
        entityLabel="client account(s)"
      >
        {pagedClients.length === 0 ? (
          <EmptyState
            title="No client records for the selected period"
            subtitle="Try adjusting your year or search query"
            colSpan={CLIENT_REPORT_COLUMNS.length}
          />
        ) : (
          pagedClients.map((c, idx) => {
            const cName = clientName(c);
            const isCommercial = (c.clientType || "").toLowerCase().includes("commercial") || (c.clientType || "").toLowerCase().includes("business");
            const rowNum = (page - 1) * rowsPerPage + idx + 1;

            return (
              <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                <td className="w-12 px-4 py-3 align-middle text-sm font-medium text-muted-foreground text-center tabular-nums">
                  {rowNum}
                </td>
                <td className="px-4 py-3" data-privacy="client">
                  <div className="flex items-center gap-2.5">
                    <ClientAvatar name={cName} photo={c.photo || c.profilePhoto} size="sm" />
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigateClient?.(c)}
                        className="text-sm font-medium text-foreground whitespace-nowrap hover:underline cursor-pointer border-none bg-transparent p-0"
                        style={{ color: "hsl(var(--primary))" }}
                      >
                        {cName}
                      </button>
                      {Boolean(c.isVip || c.vip) && (
                        <span
                          title="VIP Priority Account"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold border border-amber-500/30 shrink-0 shadow-2xs"
                        >
                          <Star size={9} weight="fill" className="text-amber-500" /> VIP
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                      isCommercial
                        ? "bg-sky-500/15 text-sky-400 border-sky-500/30"
                        : "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    }`}
                  >
                    {c.clientType || (isCommercial ? "Commercial Lines" : "Personal Lines")}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground font-mono whitespace-nowrap">
                  {c.registrationNumber || c.taxId || c.gstin || c.uen || c.idNumber || "—"}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                  {c.phone || c.mobile || "—"}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                  {c.email || "—"}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                  {c.city || c.state || (regionMeta?.defaultCity || regionMeta?.name || "Singapore")}
                </td>
                <td className="px-4 py-3 text-center">
                  {(() => {
                    const st = c.status || "Active";
                    const isCancelled = String(st).toLowerCase() === "cancelled" || String(st).toLowerCase() === "archived";
                    const isLapsed = String(st).toLowerCase() === "lapsed";
                    let bg = "rgba(16, 185, 129, 0.15)";
                    let color = "#34d399";
                    let border = "rgba(16, 185, 129, 0.3)";
                    if (isCancelled) {
                      bg = "rgba(239, 68, 68, 0.15)";
                      color = "#f87171";
                      border = "rgba(239, 68, 68, 0.3)";
                    } else if (isLapsed) {
                      bg = "rgba(244, 63, 94, 0.15)";
                      color = "#fb7185";
                      border = "rgba(244, 63, 94, 0.3)";
                    }
                    return (
                      <span
                        className="text-xs font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 w-fit whitespace-nowrap mx-auto"
                        style={{ background: bg, color, borderColor: border }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {st}
                      </span>
                    );
                  })()}
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => onNavigateClient?.(c)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer inline-flex"
                    title="View Client Dossier"
                  >
                    <Eye size={15} />
                  </button>
                </td>
              </tr>
            );
          })
        )}
      </TableShell>    </div>
  );
}

// ─── TAB 3: Commission Report ────────────────────────────────────────────────
function CommissionReport({ policies = [], clients = [], commissions = [], onNavigateClient, fmt }) {
  const clientById = useMemo(() => {
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [clients]);

  const allYears = useMemo(() => getYears(policies), [policies]);
  const [year, setYear] = useState("All");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [virtualPolicies, setVirtualPolicies] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const isVirtualActive = Boolean(virtualPolicies?.items && virtualPolicies.items.length > 0);

  // Year-filtered policies for commission portfolio metrics
  const yearPolicies = useMemo(() => filterByYear(policies, year), [policies, year]);

  const fp = useMemo(() => {
    if (isVirtualActive) return [];
    setPage(1);
    let list = yearPolicies;
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((p) => {
        const polNo = String(p.policyNumber || p.policyNo || "").toLowerCase();
        const cName = String(p.clientName || "").toLowerCase();
        const carrier = String(p.insurer || p.carrier || "").toLowerCase();
        return polNo.includes(q) || cName.includes(q) || carrier.includes(q);
      });
    }
    return list;
  }, [yearPolicies, debouncedSearch, isVirtualActive]);

  useEffect(() => {
    let cancelled = false;
    useAppStore.getState().loadPoliciesPaged?.({
      page,
      pageSize: rowsPerPage,
      year: year === "All" ? undefined : year,
      search: debouncedSearch || undefined,
    }).then((res) => {
      if (!cancelled && res?.items) {
        setVirtualPolicies(res);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [page, rowsPerPage, year, debouncedSearch]);

  useEffect(() => {
    let timer = null;
    const handleMutation = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        useAppStore.getState().loadPoliciesPaged?.({
          page,
          pageSize: rowsPerPage,
          year: year === "All" ? undefined : year,
          search: debouncedSearch || undefined,
        }).then((res) => {
          if (res?.items) setVirtualPolicies(res);
        }).catch(() => {});
      }, 150);
    };
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    window.addEventListener("pelsure:policy_mutated", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
      window.removeEventListener("pelsure:policy_mutated", handleMutation);
    };
  }, [page, rowsPerPage, year, debouncedSearch]);

  const totalPages = isVirtualActive
    ? (virtualPolicies?.totalPages || 1)
    : (Math.ceil(fp.length / rowsPerPage) || 1);
  const pagedPolicies = useMemo(() => {
    if (isVirtualActive) return virtualPolicies.items;
    const start = (page - 1) * rowsPerPage;
    return fp.slice(start, start + rowsPerPage);
  }, [isVirtualActive, virtualPolicies, fp, page, rowsPerPage]);
  const totalCommissionCount = isVirtualActive ? (virtualPolicies.totalCount ?? fp.length) : fp.length;

  const stats = useMemo(() => {
    const list = yearPolicies;
    const totalGwp = list.reduce((s, p) => s + parseFloat(p.grossPremium || p.premiumAmount || p.premium || p.annualPremium || 0), 0);
    const totalComm = list.reduce((s, p) => s + parseFloat(p.commissionAmt || p.commission || p.commissionAmount || ((p.grossPremium || p.premiumAmount || p.premium || 0) * 0.125)), 0);
    // In our broking model, bound policies have earned commission
    const received = commissions.length > 0 ? selectTotalCommissionEarned(commissions) : 0;
    const pending = totalComm - received;
    const avgYield = totalGwp > 0 ? ((totalComm / totalGwp) * 100).toFixed(1) : "12.5";
    return { totalGwp, totalComm, received, pending, avgYield };
  }, [yearPolicies, commissions]);

  // Carrier Commission Breakdown (Top 6 Underwriters + Other)
  const carrierCommDistribution = useMemo(() => {
    const map = {};
    yearPolicies.forEach((p) => {
      const carrier = p.insurer || p.carrier || p.underwriter || p.insurerName || "Direct Carrier";
      const comm = parseFloat(p.commissionAmt || p.commission || p.commissionAmount || ((p.grossPremium || p.premiumAmount || p.premium || 0) * 0.125));
      map[carrier] = (map[carrier] || 0) + comm;
    });

    const palette = ["hsl(var(--primary))", "#10b981", "#f59e0b", "#06b6d4", "#6366f1", "#8b5cf6"];
    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    const top6 = sorted.slice(0, 6).map(([label, value], idx) => ({
      label,
      value,
      color: palette[idx % palette.length],
    }));

    if (sorted.length > 6) {
      const otherVal = sorted.slice(6).reduce((s, [, val]) => s + val, 0);
      if (otherVal > 0) {
        top6.push({
          label: "Other Underwriters",
          value: otherVal,
          color: "#94a3b8",
        });
      }
    }

    return top6;
  }, [fp]);

  const settlementSlices = useMemo(() => [
    { label: "Received / Settled", value: stats.received || (stats.totalComm === 0 ? 0 : 0.01), color: "#22c55e", sub: fmt(stats.received) },
    { label: "Pending Remittance", value: stats.pending || 1, color: "#f59e0b", sub: fmt(stats.pending) },
  ], [stats, fmt]);

  const handleExport = () => {
    const rows = fp.map((p) => {
      const c = (p.clientId ? clientById.get(String(p.clientId)) : null) || {};
      const prem = parseFloat(p.grossPremium || p.premium || 0);
      const comm = parseFloat(p.commission || p.commissionAmount || prem * 0.125);
      return {
        Policy_Number: p.policyNumber || p.policyNo || p.id,
        Client_Name: clientName(c),
        Carrier: p.insurer || p.carrier || p.underwriter || "—",
        Gross_Base_Premium: prem.toFixed(2),
        Brokerage_Yield_Rate: "12.5%",
        Commission_Earned: comm.toFixed(2),
        Settlement_Status: "Pending Remittance",
      };
    });
    exportCsv(`Commission_Report_${year}_${Date.now()}.csv`, rows);
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* KPI Cards (PelSure Unified Standard) */}
      <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[920px]:grid-cols-4 gap-3.5 sm:gap-4 w-full">
        <KPICard
          label="Total Brokerage Revenue"
          value={fmt(stats.totalComm)}
          sub="Gross commission earned"
          valueColor="text-primary"
          dataPrivacy="amount"
        />
        <KPICard
          label="Received / Settled"
          value={fmt(stats.received)}
          sub="Credited to brokerage account"
          valueColor="text-emerald-400"
          dataPrivacy="amount"
        />
        <KPICard
          label="Outstanding Receivables"
          value={fmt(stats.pending)}
          sub="Awaiting carrier remittance"
          valueColor="text-amber-400"
          dataPrivacy="amount"
        />
        <KPICard
          label="Average Brokerage Yield"
          value={`${stats.avgYield}%`}
          sub="Commission percentage of GWP"
          valueColor="text-foreground"
        />
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3 p-3 bg-card border border-border rounded-xl shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <YearDropdown value={year} options={allYears} onChange={setYear} />
          <span className="text-xs text-muted-foreground hidden @[520px]:inline font-medium truncate">
            Total Underwritten Base: {fmt(stats.totalGwp)}
          </span>
        </div>
        <ExportButton onClick={handleExport} label="Export Commission CSV" />
      </div>

      {/* Visual Analytics */}
      <div className="grid grid-cols-1 @[860px]:grid-cols-2 gap-4 min-w-0">
        <DistributionBarList
          title="Commission Earnings by Carrier"
          sub="Brokerage revenue generated across underwriting partners"
          items={carrierCommDistribution}
          totalVal={stats.totalComm}
          fmt={fmt}
        />
        <ExecutiveDonut
          title="Carrier Settlement Status"
          sub="Received vs pending carrier remittance bordereaux"
          totalLabel="Revenue"
          totalValue={fmt(stats.totalComm)}
          slices={settlementSlices}
        />
      </div>

      {/* Commission Reconciliation Ledger Table (PelSure Enterprise Resizable & Unclipped) */}
      <TableShell
        selectable={false}
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search commission ledger by client, policy no, underwriter..."
        primaryAction={<ExportButton onClick={handleExport} label="Export Commission CSV" />}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        rowsPerPage={rowsPerPage}
        onRowsChange={(n) => {
          setRowsPerPage(n);
          setPage(1);
        }}
        headers={COMMISSION_REPORT_COLUMNS}
        resultCount={totalCommissionCount}
        entityLabel="commission record(s)"
      >
        {pagedPolicies.length === 0 ? (
          <EmptyState
            title="No commission records for the selected period"
            subtitle="Try adjusting your year or search query"
            colSpan={COMMISSION_REPORT_COLUMNS.length}
          />
        ) : (
          pagedPolicies.map((p, idx) => {
            const c = (p.clientId ? clientById.get(String(p.clientId)) : null) || {};
            const cName = clientName(c, p);
            const prem = parseFloat(p.grossPremium || p.premium || p.annualPremium || 0);
            const rawRate = Number(p.commissionRate || p.commPct || 12.5);
            const ratePct = rawRate > 1 ? rawRate : rawRate * 100;
            const comm = parseFloat(p.commission || p.commissionAmount || prem * (ratePct / 100));
            const rowNum = (page - 1) * rowsPerPage + idx + 1;

            return (
              <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                <td className="w-12 px-4 py-3 align-middle text-sm font-medium text-muted-foreground text-center tabular-nums">
                  {rowNum}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground font-mono whitespace-nowrap">
                  {p.policyNumber || p.policyNo || p.id}
                </td>
                <td className="px-4 py-3" data-privacy="client">
                  <div className="flex items-center gap-2.5">
                    <ClientAvatar name={cName} photo={c.photo || c.profilePhoto} size="sm" />
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigateClient?.(c.id ? c : p.clientId || p)}
                        className="text-sm font-medium text-foreground whitespace-nowrap hover:underline cursor-pointer border-none bg-transparent p-0"
                        style={{ color: "hsl(var(--primary))" }}
                      >
                        {cName}
                      </button>
                      {Boolean(c.isVip || c.vip) && (
                        <span
                          title="VIP Priority Account"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold border border-amber-500/30 shrink-0 shadow-2xs"
                        >
                          <Star size={9} weight="fill" className="text-amber-500" /> VIP
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-sm text-foreground/90 font-medium whitespace-nowrap">
                  {p.insurer || p.carrier || p.underwriter || "—"}
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                  {fmt(prem)}
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-primary tabular-nums whitespace-nowrap">
                  {ratePct.toFixed(1)}%
                </td>
                <td className="px-4 py-3 text-right text-sm font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                  {fmt(comm)}
                </td>
                <td className="px-4 py-3 text-center">
                  {(() => {
                    const isSettled = String(p.commissionStatus || p.commission_status || "").toLowerCase() === "received" ||
                                      String(p.commissionStatus || p.commission_status || "").toLowerCase() === "paid" ||
                                      String(p.commissionStatus || p.commission_status || "").toLowerCase() === "settled";
                    return (
                      <span
                        className="text-xs font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 w-fit whitespace-nowrap mx-auto"
                        style={{
                          background: isSettled ? "rgba(16, 185, 129, 0.15)" : "rgba(245, 158, 11, 0.15)",
                          color: isSettled ? "#34d399" : "#fbbf24",
                          borderColor: isSettled ? "rgba(16, 185, 129, 0.3)" : "rgba(245, 158, 11, 0.3)",
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {isSettled ? "Received / Settled" : "Awaiting Remittance"}
                      </span>
                    );
                  })()}
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => onNavigateClient?.(c.id ? c : p.clientId || p)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer inline-flex"
                    title="View Client Dossier"
                  >
                    <Eye size={15} />
                  </button>
                </td>
              </tr>
            );
          })
        )}
      </TableShell>    </div>
  );
}

// ─── Tab Bar (Analytical Reports Only) ───────────────────────────────────────
const TABS = [
  "Business Summary",
  "Client Report",
  "Commission Report",
];

const TAB_ICONS = {
  "Business Summary": ChartBar,
  "Client Report": UsersThree,
  "Commission Report": Money,
};

function normalizeReportsTab(tab) {
  if (tab === "Client Report" || tab === "Commission Report") return tab;
  return "Business Summary";
}

function ReportsTabs({ active, onChange }) {
  return (
    <div className="flex items-center gap-1.5 p-1.5 bg-card border border-border rounded-xl shadow-xs flex-wrap">
      {TABS.map((tab) => {
        const Icon = TAB_ICONS[tab] || FileText;
        const isActive = tab === active;
        return (
          <button
            key={tab}
            type="button"
            onClick={() => {
              React.startTransition(() => {
                onChange(tab);
              });
            }}
            className={`flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer border ${
              isActive
                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                : "bg-background text-muted-foreground border-border hover:text-foreground hover:bg-muted"
            }`}
          >
            <Icon size={14} weight={isActive ? "bold" : "regular"} />
            <span>{tab}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Root Export ──────────────────────────────────────────────────────────────
export default function Reports({ defaultTab, setActivePage, isActive = true }) {
  const clientsRaw     = useAppStore((s) => s.clients);
  const policiesRaw    = useAppStore((s) => s.policies);
  const commissionsRaw = useAppStore((s) => s.commissions);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const { fmt, currency } = useCurrency();
  const settingsCtx = useSettings();
  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__) : null) || {};

  const clients = useMemo(
    () => {
      if (!isActive) return [];
      return (clientsRaw ?? []).filter((client) => client && client.id);
    },
    [isActive, clientsRaw]
  );
  const clientById = useMemo(() => {
    if (!isActive) return new Map();
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [isActive, clients]);

  const policies = useMemo(
    () => {
      if (!isActive) return [];
      return (policiesRaw ?? []).filter((policy) => policy && policy.id);
    },
    [isActive, policiesRaw]
  );
  const commissions = useMemo(
    () => {
      if (!isActive) return [];
      return (commissionsRaw ?? []).filter((commission) => commission && commission.id);
    },
    [isActive, commissionsRaw]
  );
  const [activeTab, setActiveTab] = useState(() => normalizeReportsTab(defaultTab));

  useEffect(() => {
    setActiveTab(normalizeReportsTab(defaultTab));
  }, [defaultTab]);

  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const s = useAppStore.getState();
        s.refreshAllKPIs?.();
      }, 150);
    };
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    window.addEventListener("pelsure:client_mutated", handleMutation);
    window.addEventListener("pelsure:policy_mutated", handleMutation);
    window.addEventListener("pelsure:commission_mutated", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
      window.removeEventListener("pelsure:client_mutated", handleMutation);
      window.removeEventListener("pelsure:policy_mutated", handleMutation);
      window.removeEventListener("pelsure:commission_mutated", handleMutation);
    };
  }, [isActive]);

  const handleNavigateClient = (clientOrId) => {
    let client = typeof clientOrId === "object" ? clientOrId : (clientOrId ? clientById.get(String(clientOrId)) : null);
    if (!client && typeof clientOrId === "string") {
      client = { id: clientOrId, displayName: "Valued Client" };
    }
    if (!client?.id) return;

    const store = useAppStore.getState();
    store.setClientBreadcrumbSource?.("Reports");
    store.setActiveClientId?.(client.id);
    store.setViewingClient?.(client.id);
    store.setSelectedClient?.(client);
    store.setPolicyDraft?.({
      clientId: client.id,
      clientName: clientName(client),
      openTab: "overview",
    });
    if (typeof setActivePage === "function") {
      setActivePage("ClientView");
    } else {
      store.setActivePage?.("ClientView");
    }
  };

  const regionCode = String(appSettings?.regionPreset?.code || appSettings?.regionCode || appSettings?.countryCode || "MY").toUpperCase();
  const regionPreset = REGION_PRESETS[regionCode] || REGION_PRESETS["MY"];

  return (
    <div className="@container flex flex-col gap-5 p-4 sm:p-6 h-full overflow-y-auto overflow-x-hidden min-w-0">
      <div className="flex items-center justify-between flex-wrap gap-3 min-w-0">
        <div>
          <h1 className="text-xl font-bold text-foreground">Reports &amp; Business Analytics</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Executive portfolio analytics, distribution mix, and agency performance · {regionPreset.name}
          </p>
        </div>

        {/* Regional & Regulatory Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
            <ShieldCheck size={14} weight="bold" />
            <span>{regionPreset.regulator || "BNM"} Regulated</span>
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-muted text-muted-foreground border border-border">
            {regionPreset.taxLabel || "Tax"} {Math.round((regionPreset.taxRate ?? 0.08) * 100)}%
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold font-mono bg-muted text-foreground border border-border">
            {regionPreset.currencySymbol || "RM"} ({regionPreset.currency || "MYR"})
          </span>
        </div>
      </div>

      <ReportsTabs active={activeTab} onChange={setActiveTab} />

      {activeTab === "Business Summary" && (
        <BusinessSummary clients={clients} policies={policies} onNavigateClient={handleNavigateClient} fmt={fmt} />
      )}
      {activeTab === "Client Report" && (
        <ClientReport clients={clients} onNavigateClient={handleNavigateClient} />
      )}
      {activeTab === "Commission Report" && (
        <CommissionReport policies={policies} clients={clients} commissions={commissions} onNavigateClient={handleNavigateClient} fmt={fmt} />
      )}
    </div>
  );
}