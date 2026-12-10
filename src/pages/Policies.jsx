import React, { useState, useMemo, useEffect, useRef, useCallback, Fragment } from "react";
import { createPortal } from "react-dom";
import {
  Eye, Columns, Trash, X, CalendarBlank, CurrencyDollar, FileText,
  Buildings, User, PencilSimple, Printer, CaretRight, CaretDown, Export,
  ShieldCheck, CheckCircle, Lightning, Clock, Copy, Check, Phone,
  NotePencil, DotsThreeVertical, ArrowSquareOut
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useDebounce } from "../hooks/useDebounce";
import { useCurrency } from "../hooks/useCurrency";
import {
  selectActivePolicies,
  selectExpiringPolicies30d,
  selectLapsedPolicies,
  selectPremiumBook,
  selectTotalPolicies,
} from "../lib/kpiSelectors";
import {
  TableShell, KPICard, TableCheckbox, ClientAvatar,
  EmptyState, StatusBadge, CustomSelect, ColumnPicker,
} from "../components/ui/TableUI";
import { exportCsv, exportCsvStreaming, getActiveExportRegionMeta } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import { showToast } from "../utils/showToast";
import {
  generatePolicySummaryHtml,
  generateCompletePolicyPackHtml,
  openPrintDocument,
} from "../utils/documentStudio.js";
import DocumentPreviewModal from "../components/documents/DocumentPreviewModal.jsx";
import DeleteGuardModal from "../components/ui/DeleteGuardModal.jsx";
import EndorsementModal from "../components/policies/EndorsementModal.jsx";
import PolicyQuickEditModal from "../components/policies/PolicyQuickEditModal.jsx";
import { useSettings } from "../context/SettingsContext.jsx";
import { formatDisplayDate, formatDateHuman } from "../utils/formatDate.js";
import { enrichPoliciesWithTransactions } from "../lib/dataEnrichmentEngine";

// ─── Constants ────────────────────────────────────────────────────────────────
const WIDE_PRIMARY_TABS = ["All", "Active", "Expiring"];
const WIDE_MORE_TABS = ["Lapsed", "Expired", "Pending", "Renewed", "Cancelled"];

const COMPACT_PRIMARY_TABS = ["All"];
const COMPACT_MORE_TABS = ["Active", "Expiring", "Lapsed", "Expired", "Pending", "Renewed", "Cancelled"];

const POLICY_NO_OPTIONS = ["Dual No.", "Carrier No.", "System No."];

const POLICY_TYPES = [
  "All Types",
  "Business",
  "Commercial Auto",
  "Personal Auto",
  "Dwelling",
  "Home Insurance",
  "Life Insurance",
  "Medical & Health",
  "Personal Accident",
  "Travel Insurance",
  "Cyber Insurance",
  "Public Liability",
  "Professional Indemnity",
  "Marine & Cargo",
  "Workers Compensation",
];

const SORT_OPTIONS = [
  "Newest First",
  "Oldest First",
  "Policy No: Ascending",
  "Policy No: Descending",
  "Client: Ascending",
  "Client: Descending",
  "Premium: High to Low",
  "Premium: Low to High",
  "Expiry: Soonest First",
  "Expiry: Furthest First",
];

const STATUS_STYLES = {
  Active:    "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Renewed:   "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Expiring:  "bg-amber-500/10 text-amber-400 border-amber-500/20",
  Pending:   "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Lapsed:    "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Expired:   "bg-muted/60 text-muted-foreground border-border",
  Cancelled: "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Inactive:  "bg-muted/60 text-muted-foreground border-border",
};

const POLICY_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "client", label: "Client" },
  { id: "policyType", label: "Policy Type" },
  { id: "insurer", label: "Insurer" },
  { id: "policyNo", label: "Policy No." },
  { id: "carrierPolicyNo", label: "Carrier Policy No." },
  { id: "sumInsured", label: "Sum Insured" },
  { id: "grossPremium", label: "Gross Premium" },
  { id: "effectiveDate", label: "Effective Date" },
  { id: "ncdPercent", label: "NCD %" },
  { id: "vehiclePlate", label: "Vehicle / Plate" },
  { id: "riskAddress", label: "Risk Address" },
  { id: "premium", label: "Premium" },
  { id: "expiry", label: "Expiry" },
  { id: "status", label: "Status" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_POLICY_COLUMNS = [
  "rowNum",
  "client",
  "policyType",
  "policyNo",
  "premium",
  "status",
  "actions",
];

export const WIDE_POLICY_COLUMNS = [
  "rowNum",
  "client",
  "policyType",
  "insurer",
  "policyNo",
  "premium",
  "expiry",
  "status",
  "actions",
];

const DEFAULT_VISIBLE_COLUMNS = COMPACT_POLICY_COLUMNS;

function toTitleCase(value = "") {
  const str = String(value || "").trim();
  if (!str) return "";
  if (/[A-Z]/.test(str) && /[a-z]/.test(str) && !str.includes("_")) {
    return str;
  }
  return str
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => {
      if (/^\(?[A-Z0-9&]{2,}\)?$/.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

const COMMERCIAL_KEYWORDS = [
  "commercial", "business", "corporate", "liability", "public liability", "d&o", "directors",
  "officers", "pi", "professional indemnity", "e&o", "errors", "omissions", "cyber", "property",
  "iar", "industrial all risks", "machinery", "cpm", "contractor", "contractors all risks", "car",
  "ear", "erection all risks", "fleet", "lorry", "truck", "marine", "cargo", "freight", "transit",
  "hull", "surety", "bond", "guarantee", "group", "group hospital", "group health", "group life",
  "group personal accident", "workmen", "wc", "wica", "foreign worker", "fwcs", "skhppa", "keyman", "fire",
  "commercial fire", "burglary", "burglary & theft", "theft", "money", "fidelity", "plate glass",
  "goods in transit", "trade credit", "engineering"
];

const PERSONAL_KEYWORDS = [
  "personal", "individual", "retail", "consumer", "motor", "auto", "vehicle", "car", "motorcycle",
  "bike", "scooter", "dwelling", "home", "houseowner", "householder", "renter", "tenant", "health",
  "medical", "hospitalization", "mediclaim", "critical illness", "travel", "overseas", "life",
  "term", "endowment", "whole life", "pa", "personal accident"
];

function getPolicyTypeMeta(policyType) {
  const raw = String(policyType || "").trim();
  if (!raw || raw === "—" || raw === "null" || raw === "undefined") {
    return { label: "General", family: "General Insurance" };
  }

  const lower = raw.toLowerCase();
  const label = toTitleCase(raw);

  const isCommercial = COMMERCIAL_KEYWORDS.some((kw) => lower.includes(kw));
  const isPersonal = PERSONAL_KEYWORDS.some((kw) => lower.includes(kw));

  let family = "General Insurance";
  if (isCommercial && !isPersonal) {
    family = "Commercial Lines";
  } else if (isPersonal && !isCommercial) {
    family = "Personal Lines";
  } else if (isCommercial) {
    family = "Commercial Lines";
  } else if (isPersonal) {
    family = "Personal Lines";
  }

  return { label, family };
}

function normalizeLookupValue(value) {
  return String(value || "").trim().toLowerCase();
}

function getPolicyEditPage(policyType) {
  const normalized = String(policyType || "").toLowerCase();

  const isCommercial = COMMERCIAL_KEYWORDS.some((kw) => normalized.includes(kw));
  if (isCommercial) {
    return "CommercialLines";
  }

  if (
    normalized.includes("auto") ||
    normalized.includes("motor") ||
    normalized.includes("vehicle") ||
    normalized.includes("car") ||
    normalized.includes("bike") ||
    normalized.includes("dwelling") ||
    normalized.includes("home") ||
    normalized.includes("houseowner") ||
    normalized.includes("householder")
  ) {
    return "AutoQuote";
  }

  return "GenericQuote";
}

// ─── Client Portfolio Slide-Drawer (Enterprise Option 2) ──────────────────────
function ClientPortfolioDrawer({
  clientId,
  onClose,
  policies = [],
  clients = [],
  onViewPolicy,
  onEditPolicy,
  onPrintPolicy,
  onRecordClaim,
  onNewEndorsement,
  onOpenClientProfile,
}) {
  const { fmt } = useCurrency();
  const drawerRef = useRef(null);

  // Esc key listener
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const client = useMemo(() => {
    return clients.find((c) => String(c.id) === String(clientId)) || null;
  }, [clients, clientId]);

  const clientPolicies = useMemo(() => {
    return policies.filter((p) => String(p.clientId) === String(clientId));
  }, [policies, clientId]);

  const clientName = client
    ? client.displayName || client.fullName || client.businessName || `${client.firstName || ""} ${client.lastName || ""}`.trim() || "Client"
    : clientPolicies[0]?.clientName || "Valued Client";

  const totalBook = useMemo(() => {
    return clientPolicies.reduce((acc, p) => acc + (parseFloat(p.premium) || 0), 0);
  }, [clientPolicies]);

  const activeCount = useMemo(() => {
    return clientPolicies.filter((p) => String(p.status).toLowerCase() === "active").length;
  }, [clientPolicies]);

  const isCommercial = client?.type === "Commercial" || client?.isBusiness || client?.businessName;

  if (!clientId) return null;

  const modalJsx = (
    <div className="fixed inset-0 z-[120] flex justify-end animate-in fade-in duration-150">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity cursor-pointer"
        onClick={onClose}
      />

      {/* Slide-out Drawer */}
      <div
        ref={drawerRef}
        className="relative z-10 w-full max-w-lg bg-card border-l border-border shadow-2xl flex flex-col h-full overflow-hidden animate-in slide-in-from-right duration-200"
        style={{
          backgroundColor: "hsl(var(--card, 222 47% 11%))",
        }}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-border bg-muted/20 shrink-0 flex items-start justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <ClientAvatar name={clientName} photo={client?.photo || client?.profilePhoto} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-foreground truncate">{clientName}</h3>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  isCommercial ? "bg-amber-500/15 text-amber-400" : "bg-sky-500/15 text-sky-400"
                }`}>
                  {isCommercial ? "Commercial" : "Personal"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {client?.taxId || client?.idNumber || client?.email || client?.phone || "Account Portfolio"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer border-none bg-transparent shrink-0 ml-2"
          >
            <X size={18} />
          </button>
        </div>

        {/* Portfolio Stats Banner */}
        <div className="grid grid-cols-2 gap-3 px-6 py-4 bg-muted/10 border-b border-border text-xs shrink-0">
          <div className="p-3 rounded-xl bg-background border border-border">
            <span className="text-[11px] text-muted-foreground block">Total Account Book:</span>
            <span className="text-base font-bold font-mono text-primary mt-0.5 block">
              {fmt(totalBook)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-background border border-border">
            <span className="text-[11px] text-muted-foreground block">Active Contracts:</span>
            <span className="text-base font-bold text-foreground mt-0.5 block">
              {activeCount} <span className="text-xs font-normal text-muted-foreground">of {clientPolicies.length} total</span>
            </span>
          </div>
        </div>

        {/* Policy Cards List */}
        <div className="p-6 overflow-y-auto flex-1 space-y-3 custom-scrollbar">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Client Insurance Portfolio ({clientPolicies.length})
            </span>
          </div>

          {clientPolicies.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No policies registered under this client.
            </div>
          ) : (
            clientPolicies.map((pol) => {
              const polNo = pol.policyNumber || pol.policyNo || pol.id;
              const specificType =
                (pol.policyType && !["commercial", "business", "commercial lines", "commerciallines"].includes(String(pol.policyType).toLowerCase().trim())) ? pol.policyType :
                pol.setup?.policyType ||
                (pol.data && typeof pol.data === "object" ? pol.data.setup?.policyType || pol.data.policyType : null) ||
                pol.policyType ||
                pol.lineType ||
                "General Insurance";
              const type = getPolicyTypeMeta(specificType).label || specificType;
              const carrier = pol.carrier || pol.insurer || pol.insurerName || "Underwriter";
              const premium = pol.premium ?? pol.annualPremium ?? 0;
              const exp = pol.expiryDate || pol.endDate;

              return (
                <div
                  key={pol.id}
                  className="p-4 rounded-xl bg-background border border-border hover:border-primary/40 transition-colors shadow-xs flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-xs text-foreground">{polNo}</span>
                        <StatusBadge status={pol.status || "Active"} map={STATUS_STYLES} />
                      </div>
                      <p className="text-xs font-semibold text-foreground mt-1">{type}</p>
                      <p className="text-[11.5px] text-muted-foreground mt-0.5">{carrier}</p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-mono font-bold text-sm text-primary block">
                        {fmt(premium)}
                      </span>
                      <span className="text-[10px] text-muted-foreground block">
                        {(() => {
                          const plan = String(pol.paymentPlan || pol.payment_plan || (pol.data && typeof pol.data === "object" ? pol.data.paymentPlan : "") || "").toUpperCase();
                          const isFinanced = plan && plan !== "LUMP_SUM" && plan !== "ANNUAL" && !plan.includes("LUMP");
                          if (isFinanced) {
                            return pol.paymentTerms || pol.payment_terms || (pol.data && typeof pol.data === "object" ? pol.data.paymentTerms : "") || "Monthly Financing";
                          }
                          return "Annual";
                        })()}
                      </span>
                    </div>
                  </div>

                  {exp && (
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-2 border-t border-border/50">
                      <CalendarBlank size={13} className="text-muted-foreground" />
                      <span>Expires: <strong>{formatDateHuman(exp)}</strong></span>
                    </div>
                  )}

                  {/* 1-Click Policy Actions */}
                  <div className="flex items-center justify-between pt-2 border-t border-border/50 gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => { onClose(); onRecordClaim?.(pol); }}
                        className="px-2.5 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] font-semibold transition-colors cursor-pointer border border-rose-500/20"
                        title="Record new claim for this policy"
                      >
                        + Claim
                      </button>
                      <button
                        type="button"
                        onClick={() => { onClose(); onNewEndorsement?.(pol); }}
                        className="px-2.5 py-1 rounded-md bg-violet-500/10 hover:bg-violet-500/20 text-violet-400 text-[11px] font-semibold transition-colors cursor-pointer border border-violet-500/20"
                        title="New Mid-Term Endorsement"
                      >
                        MTA
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onPrintPolicy?.(pol);
                        }}
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Print Policy Schedule"
                      >
                        <Printer size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => { onClose(); onViewPolicy?.(pol); }}
                        className="px-2.5 h-7 flex items-center justify-center rounded-lg bg-card hover:bg-muted text-foreground text-[11px] font-medium transition-colors cursor-pointer border border-border"
                      >
                        View
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-border bg-muted/20 shrink-0 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer bg-background"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenClientProfile?.(clientId);
            }}
            className="flex-1 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer text-center"
          >
            Open Full Client Profile →
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}

// ─── Policy Action Menu (Floating Portal Kebab) ──────────────────────────────
function PolicyActionMenu({
  policy,
  onPrint,
  onEndorse,
  onQuickEdit,
  onDelete,
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const toggle = (e) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const menuHeight = 150;
      if (spaceBelow < menuHeight) {
        setCoords({
          top: Math.max(10, rect.top - menuHeight - 4),
          left: Math.max(10, rect.right - 210),
        });
      } else {
        setCoords({
          top: rect.bottom + 4,
          left: Math.max(10, rect.right - 210),
        });
      }
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (
        btnRef.current && !btnRef.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onScroll = () => setOpen(false);
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label="More policy actions"
        title="More actions"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary/40"
      >
        <DotsThreeVertical size={16} weight="bold" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: 210,
              zIndex: 99999,
              boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
            }}
            onClick={(e) => e.stopPropagation()}
            className="rounded-xl border border-border bg-card p-1.5 shadow-2xl text-xs text-left animate-in fade-in zoom-in-95 duration-100"
          >
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onQuickEdit?.(policy);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer font-medium"
            >
              <PencilSimple size={15} className="text-primary shrink-0" />
              <span>Quick Edit (Carrier No. / Dates)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onPrint(policy);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Printer size={15} className="text-muted-foreground shrink-0" />
              <span>Print Schedule</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onEndorse(policy);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-purple-500/10 hover:text-purple-400 transition-colors cursor-pointer font-medium"
            >
              <NotePencil size={15} className="text-purple-400 shrink-0" />
              <span className="text-purple-400">Endorse Policy (MTA)</span>
            </button>

            <div className="my-1 border-t border-border/60" />

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onDelete(policy);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
            >
              <Trash size={15} className="shrink-0" />
              <span>Delete Policy</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AllPolicies({
  isActive = true,
  setActivePage,
  setViewingPolicy,
  setViewingClient,
  setSelectedClient,
  setClientBreadcrumbSource,
}) {
  const { fmt, symbol } = useCurrency();
  const { settings, regionPreset } = useSettings?.() || {};
  const regionMeta = useMemo(() => getActiveExportRegionMeta(settings, regionPreset), [settings, regionPreset]);
  const policiesRaw = useAppStore((s) => s.policies);
  const policyKPIs = useAppStore((s) => s.policyKPIs);
  const refreshPolicyKPIs = useAppStore((s) => s.refreshPolicyKPIs);
  const refreshClientKPIs = useAppStore((s) => s.refreshClientKPIs);
  const pagedPolicies = useAppStore((s) => s.pagedPolicies);
  const loadPoliciesPaged = useAppStore((s) => s.loadPoliciesPaged);
  const clientsRaw  = useAppStore((s) => s.clients);
  const transactionsRaw = useAppStore((s) => s.transactions);
  const loadPolicies = useAppStore((s) => s.loadPolicies);
  const loadClients  = useAppStore((s) => s.loadClients);
  const loadTransactions = useAppStore((s) => s.loadTransactions);

  useEffect(() => {
    if (!isActive) return;
    refreshPolicyKPIs?.();
  }, [isActive, refreshPolicyKPIs]);

  const isVirtualActive = Boolean(
    pagedPolicies || (policiesRaw && policiesRaw.length > 50)
  );

  const policies = useMemo(() => {
    if (isVirtualActive) return [];
    return enrichPoliciesWithTransactions(policiesRaw, transactionsRaw);
  }, [policiesRaw, transactionsRaw, isVirtualActive]);
  const clients = useMemo(
    () => (isVirtualActive ? [] : (clientsRaw ?? []).filter((c) => c && c.id)),
    [isVirtualActive, clientsRaw]
  );
  const transactions = useMemo(
    () => (isVirtualActive ? [] : (transactionsRaw ?? []).filter((t) => t && t.id)),
    [isVirtualActive, transactionsRaw]
  );

  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1920
  );

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isSmallScreen = windowWidth < 1600;
  const primaryTabs = isSmallScreen ? COMPACT_PRIMARY_TABS : WIDE_PRIMARY_TABS;
  const moreTabs = isSmallScreen ? COMPACT_MORE_TABS : WIDE_MORE_TABS;

  const [activeTab,   setActiveTab]   = useState("All");
  const [search,      setSearch]      = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [selected,    setSelected]    = useState([]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const [typeFilter,  setTypeFilter]  = useState("All Types");
  const [sortBy,      setSortBy]      = useState("Newest First");
  const [colWidths, setColWidths] = useState(() => {
    try {
      const saved = localStorage.getItem("pelsure_col_widths_policies");
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore localStorage errors
    }
    return { insurer: 140 };
  });

  const handleColWidthsChange = (next) => {
    setColWidths(next);
    try {
      localStorage.setItem("pelsure_col_widths_policies", JSON.stringify(next));
    } catch {
      // ignore localStorage errors
    }
  };

  const [portfolioClientId, setPortfolioClientId] = useState(null);
  const [policyNoMode, setPolicyNoMode] = useState("dual"); // "dual" | "carrier" | "internal"
  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_policies_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((c) => c !== "carrierPolicyNo");
        }
      }
    } catch (_) {}
    return isWide ? WIDE_POLICY_COLUMNS : COMPACT_POLICY_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    const cleanCols = Array.isArray(nextCols) ? nextCols.filter((c) => c !== "carrierPolicyNo") : nextCols;
    setVisibleColumnsState(cleanCols);
    try {
      localStorage.setItem("pelsure_policies_visible_cols", JSON.stringify(cleanCols));
      useAppStore.getState().setTableColumns?.("policies", cleanCols);
    } catch (_) {}
  };
  const comparisonDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date;
  }, []);


  // ── KPI Stats (Total Database Values) ──
  const total    = policyKPIs?.total ?? selectTotalPolicies(policies);
  const active   = policyKPIs?.active ?? selectActivePolicies(policies);
  const expiring = policyKPIs?.expiring ?? selectExpiringPolicies30d(policies);
  const lapsed   = policyKPIs?.lapsed ?? selectLapsedPolicies(policies);
  const premium  = useMemo(() => {
    if (activeTab === "All") {
      return policyKPIs?.totalBookPremium ?? 0;
    }
    if (activeTab === "Lapsed" || activeTab === "Expired") {
      return policyKPIs?.lapsedPremium ?? 0;
    }
    if (policyKPIs?.tabPremiums?.[activeTab] !== undefined) {
      return policyKPIs.tabPremiums[activeTab];
    }
    return policyKPIs?.totalPremium ?? selectPremiumBook(policies);
  }, [activeTab, policyKPIs, policies]);

  const premiumSub = useMemo(() => {
    if (activeTab === "All") return "Total register volume";
    if (activeTab === "Lapsed" || activeTab === "Expired") return "Total lapsed volume";
    if (activeTab === "Active") return "Total in-force volume";
    return `Total ${activeTab.toLowerCase()} volume`;
  }, [activeTab]);

  const trendStats = useMemo(() => {
    if (policyKPIs?.trends) {
      return policyKPIs.trends;
    }
    if (isVirtualActive) {
      return {
        total: { label: "+0%", tone: "neutral" },
        active: { label: "+0%", tone: "neutral" },
        expiring: { label: "+0%", tone: "neutral" },
        lapsed: { label: "+0%", tone: "neutral" },
        premium: { label: "+0%", tone: "neutral" },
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

    const now = new Date();

    return {
      total: toTrend(selectTotalPolicies(policies, now), selectTotalPolicies(policies, comparisonDate)),
      active: toTrend(selectActivePolicies(policies, now), selectActivePolicies(policies, comparisonDate)),
      expiring: toTrend(selectExpiringPolicies30d(policies, now), selectExpiringPolicies30d(policies, comparisonDate)),
      lapsed: toTrend(selectLapsedPolicies(policies, now), selectLapsedPolicies(policies, comparisonDate)),
      premium: toTrend(selectPremiumBook(policies, now), selectPremiumBook(policies, comparisonDate)),
    };
  }, [isVirtualActive, policyKPIs, policies, comparisonDate]);

  // ── Client Map O(1) Index ──
  const clientsById = useMemo(() => {
    if (isVirtualActive) return new Map();
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [isVirtualActive, clients]);

  // ── Client name lookup ──
  const getClientName = useCallback((clientId) => {
    if (!clientId) return "Unknown";
    const c = clientsById.get(String(clientId));
    if (!c) return "Unknown";
    return (
      c.displayName ||
      c.fullName ||
      c.businessName ||
      `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
      "Unknown"
    );
  }, [clientsById]);

  const getClientPhoto = useCallback((clientId) => {
    if (!clientId) return null;
    const c = clientsById.get(String(clientId));
    return c?.photo || c?.profilePhoto || null;
  }, [clientsById]);

  const getClientPhone = useCallback((clientId) => {
    if (!clientId) return null;
    const c = clientsById.get(String(clientId));
    return c?.phone || c?.alternatePhone || c?.whatsapp || null;
  }, [clientsById]);

const buildQuoteSeedFromPolicy = (policy) => ({
  setup: policy?.quoteData?.setup || policy?.setup || { carriers: [] },
  policy: {
    ...(policy?.quoteData?.policy || policy?.policyData || {}),
    policyType: policy?.policyType || "auto",
    effectiveDate: policy?.quoteData?.policy?.effectiveDate || policy?.effectiveDate || "",
    expiryDate: policy?.quoteData?.policy?.expiryDate || policy?.expiryDate || "",
  },
  drivers: (() => {
    const sourceDrivers = policy?.quoteData?.drivers || policy?.drivers || {};
    if (Array.isArray(sourceDrivers)) {
      return {
        drivers: sourceDrivers.map((driver) => ({
          ...driver,
          firstName: driver.firstName ?? "",
          lastName: driver.lastName ?? "",
          gender: driver.gender ?? "",
          yearsLicensed: driver.yearsLicensed ?? "",
          relationship: driver.relationship ?? "Named Insured",
          licenseNumber: driver.licenseNumber ?? driver.licenseNum ?? "",
          licenseNum: driver.licenseNum ?? driver.licenseNumber ?? "",
          icNumber: driver.icNumber ?? driver.driverIcNo ?? "",
          driverIcNo: driver.driverIcNo ?? driver.icNumber ?? "",
        })),
        vehicles: [],
      };
    }
    return {
      ...sourceDrivers,
      drivers: Array.isArray(sourceDrivers.drivers)
        ? sourceDrivers.drivers.map((driver) => ({
            ...driver,
            firstName: driver.firstName ?? "",
            lastName: driver.lastName ?? "",
            gender: driver.gender ?? "",
            yearsLicensed: driver.yearsLicensed ?? "",
            relationship: driver.relationship ?? "Named Insured",
            licenseNumber: driver.licenseNumber ?? driver.licenseNum ?? "",
            licenseNum: driver.licenseNum ?? driver.licenseNumber ?? "",
            icNumber: driver.icNumber ?? driver.driverIcNo ?? "",
            driverIcNo: driver.driverIcNo ?? driver.icNumber ?? "",
          }))
        : [],
      vehicles: Array.isArray(sourceDrivers.vehicles) ? sourceDrivers.vehicles : [],
    };
  })(),
  incidents: policy?.quoteData?.incidents || policy?.incidents || {},
  coverage: policy?.quoteData?.coverage || policy?.coverage || {},
  business: policy?.quoteData?.business || policy?.business || {},
  assets: policy?.quoteData?.assets || policy?.assets || {},
  liability: policy?.quoteData?.liability || policy?.liability || {},
});

const openClientViewForPolicy = (policy) => {
  if (!policy) return;
  const clientName =
    (policy.clientName && policy.clientName !== "Unknown" && policy.clientName.trim() !== "")
      ? policy.clientName
      : getClientName(policy.clientId);

  const store = useAppStore.getState();
  store.setActivityFocus?.(null);
  if (policy.clientId) {
    store.setActiveClientId?.(policy.clientId);
  }
  store.setPolicyDraft?.({
    clientId: policy.clientId,
    clientName,
    policyType: policy.policyType || "auto",
    openTab: "overview",
    editingPolicy: policy,
    needsTxTypePrompt: false,
    quoteData: buildQuoteSeedFromPolicy(policy),
    restoredDraftId: null,
  });

  const fullClient =
    policy.clientId ? (clientsById.get(String(policy.clientId)) || null) : null;

  setClientBreadcrumbSource?.("Policies");
  setViewingClient?.(policy.clientId);
  setSelectedClient?.(fullClient || { id: policy.clientId, clientName });
  setActivePage?.("ClientView");
};

  const availablePolicyTypes = useMemo(() => {
    if (isVirtualActive) {
      return ["All Types", "Commercial Lines", "Personal Lines", "Motor Private", "Fire Commercial", "Marine Cargo", "Public Liability", "Workmen Comp", "Engineering", "Travel", "Personal Accident"];
    }
    const customTypes = new Set();
    for (const p of policies) {
      const raw = String(p?.policyType || p?.lineOfBusiness || "").trim();
      if (raw && raw !== "—" && raw !== "null" && raw !== "undefined") {
        customTypes.add(toTitleCase(raw));
      }
    }
    const distinct = Array.from(customTypes).sort((a, b) => a.localeCompare(b));
    return ["All Types", "Commercial Lines", "Personal Lines", ...distinct];
  }, [policies, isVirtualActive]);

  // ── Group Policies by Client (Consolidate multiple policies into latest policy row) ──
  const groupedPolicies = useMemo(() => {
    if (isVirtualActive) return [];
    const clientMap = new Map();
    const unassigned = [];

    for (const p of policies) {
      if (!p || !p.id) continue;
      const cid = p.clientId ? String(p.clientId) : null;
      if (!cid || cid === "unassigned") {
        unassigned.push({
          ...p,
          _clientPolicyCount: 1,
          _clientAllPolicies: [p],
        });
        continue;
      }
      if (!clientMap.has(cid)) {
        clientMap.set(cid, []);
      }
      clientMap.get(cid).push(p);
    }

    const result = [];
    for (const [cid, pList] of clientMap.entries()) {
      if (pList.length > 1) {
        pList.sort((a, b) => {
          const getT = (item) => {
            const raw = item?.createdAt || item?.created_at || item?.startDate || item?.effectiveDate || 0;
            const parsed = new Date(raw).getTime();
            if (!isNaN(parsed) && parsed > 0) return parsed;
            const match = String(item?.id || "").match(/POL-(\d+)/);
            if (match) return parseInt(match[1], 10);
            return 0;
          };
          const diff = getT(b) - getT(a);
          if (diff !== 0) return diff;
          return String(b?.policyNo || b?.policyNumber || b?.id || "").localeCompare(
            String(a?.policyNo || a?.policyNumber || a?.id || ""),
            undefined,
            { numeric: true, sensitivity: "base" }
          );
        });
      }

      const p = pList[0];
      const rawCreated = p?.createdAt || p?.effectiveDate || p?.startDate || 0;
      const rawExpiry = p?.expiryDate || 0;
      const latest = {
        ...p,
        _clientPolicyCount: pList.length,
        _clientAllPolicies: pList,
        _clientTotalBook: pList.length === 1
          ? (parseFloat(p.premium || p.grossPremium || p.premiumAmount) || 0)
          : pList.reduce((sum, item) => sum + (parseFloat(item.premium || item.grossPremium || item.premiumAmount) || 0), 0),
        _createdTime: rawCreated ? new Date(rawCreated).getTime() || 0 : 0,
        _expiryTime: rawExpiry ? new Date(rawExpiry).getTime() || 0 : 0,
        _policyNo: String(p?.policyNo || p?.policyNumber || p?.id || ""),
        _clientName: String(p?.clientName || getClientName(p?.clientId) || "").toLowerCase(),
        _premiumNum: parseFloat(p?.premium || p?.premiumAmount || p?.grossPremium) || 0,
      };
      result.push(latest);
    }

    const unassignedHydrated = unassigned.map((p) => {
      const rawCreated = p?.createdAt || p?.effectiveDate || p?.startDate || 0;
      const rawExpiry = p?.expiryDate || 0;
      return {
        ...p,
        _clientTotalBook: parseFloat(p.premium || p.grossPremium || p.premiumAmount) || 0,
        _createdTime: rawCreated ? new Date(rawCreated).getTime() || 0 : 0,
        _expiryTime: rawExpiry ? new Date(rawExpiry).getTime() || 0 : 0,
        _policyNo: String(p?.policyNo || p?.policyNumber || p?.id || ""),
        _clientName: String(p?.clientName || getClientName(p?.clientId) || "").toLowerCase(),
        _premiumNum: parseFloat(p?.premium || p?.premiumAmount || p?.grossPremium) || 0,
      };
    });

    return [...result, ...unassignedHydrated];
  }, [policies, isVirtualActive]);

  const tabCounts = useMemo(() => {
    if (policyKPIs?.tabCounts) {
      return policyKPIs.tabCounts;
    }
    const counts = {
      All: policyKPIs?.total ?? policies.length,
      Active: policyKPIs?.active ?? 0,
      Expiring: policyKPIs?.expiring ?? 0,
      Lapsed: policyKPIs?.lapsed ?? 0,
      Cancelled: policyKPIs?.cancelled ?? 0,
    };
    if (policyKPIs?.active == null) {
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      const in30Days = new Date();
      in30Days.setDate(in30Days.getDate() + 30);
      in30Days.setHours(23, 59, 59, 999);
      let act = 0, exp = 0, lap = 0, can = 0;
      for (let i = 0; i < policies.length; i++) {
        const p = policies[i];
        let s = String(p?.status || "").trim().toLowerCase();
        if (s === "cancelled") { can++; continue; }
        if (p?.expiryDate) {
          const expDate = new Date(p.expiryDate);
          if (!isNaN(expDate.getTime())) {
            if (expDate.getTime() < Date.now()) { lap++; continue; }
            if (expDate >= now && expDate <= in30Days) exp++;
          }
        }
        if (s === "active" || s === "renewed") act++;
      }
      counts.Active = act;
      counts.Expiring = exp;
      counts.Lapsed = lap;
      counts.Cancelled = can;
    }
    return counts;
  }, [policies, policyKPIs]);

  const tabCount = useCallback((tab) => {
    const tabLower = String(tab).trim().toLowerCase();
    if (tab === "All") return tabCounts.All ?? policies.length;
    if (tabLower === "active") return tabCounts.Active ?? 0;
    if (tabLower === "expiring") return tabCounts.Expiring ?? 0;
    if (tabLower === "lapsed") return tabCounts.Lapsed ?? 0;
    if (tabLower === "cancelled") return tabCounts.Cancelled ?? 0;
    return tabCounts[tab] ?? 0;
  }, [tabCounts, policies.length]);

  const handleTabChange = useCallback((nextTab) => {
    React.startTransition(() => {
      setActiveTab(nextTab);
      setSelectAllMatching(false);
      setPage(1);
    });
  }, []);

  // ── Filter + Sort ──
  const filtered = useMemo(() => {
    if (isVirtualActive) return [];

    let list = [...groupedPolicies];

    if (activeTab !== "All") {
      const tabLower = String(activeTab).trim().toLowerCase();
      if (tabLower === "expiring") {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const in30Days = new Date();
        in30Days.setDate(in30Days.getDate() + 30);
        in30Days.setHours(23, 59, 59, 999);
        list = list.filter((p) => {
          const checkExp = (item) => {
            const pStatus = String(item?.status || "").toLowerCase();
            if (pStatus === "expiring") return true;
            if (pStatus !== "active" && pStatus !== "renewed") return false;
            if (!item.expiryDate) return false;
            const exp = new Date(item.expiryDate);
            return !isNaN(exp.getTime()) && exp >= now && exp <= in30Days;
          };
          return checkExp(p) || p._clientAllPolicies?.some(checkExp);
        });
      } else {
        list = list.filter((p) => {
          const checkStatus = (item) => {
            let s = String(item?.status || "").trim().toLowerCase();
            if (s === "active" && item?.expiryDate) {
              const exp = new Date(item.expiryDate);
              if (!isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
                s = "lapsed";
              }
            }
            return s === tabLower;
          };
          return checkStatus(p) || p._clientAllPolicies?.some(checkStatus);
        });
      }
    }
    
    if (typeFilter !== "All Types") {
      if (typeFilter === "Commercial Lines") {
        list = list.filter((p) =>
          getPolicyTypeMeta(p?.policyType || p?.lineOfBusiness).family === "Commercial Lines" ||
          p._clientAllPolicies?.some((cp) => getPolicyTypeMeta(cp?.policyType || cp?.lineOfBusiness).family === "Commercial Lines")
        );
      } else if (typeFilter === "Personal Lines") {
        list = list.filter((p) =>
          getPolicyTypeMeta(p?.policyType || p?.lineOfBusiness).family === "Personal Lines" ||
          p._clientAllPolicies?.some((cp) => getPolicyTypeMeta(cp?.policyType || cp?.lineOfBusiness).family === "Personal Lines")
        );
      } else {
        const targetNorm = typeFilter.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
        list = list.filter((p) => {
          const checkType = (item) => {
            const rawType = String(item?.policyType || item?.lineOfBusiness || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
            const metaLabel = getPolicyTypeMeta(item?.policyType || item?.lineOfBusiness).label.toLowerCase().replace(/[^a-z0-9]/g, "");
            return rawType === targetNorm || metaLabel === targetNorm || rawType.includes(targetNorm) || targetNorm.includes(rawType);
          };
          return checkType(p) || p._clientAllPolicies?.some(checkType);
        });
      }
    }

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((p) => {
        const checkSearch = (item) => [
          item?.policyNo,
          item?.policyNumber,
          item?.carrierPolicyNo,
          item?.data?.carrierPolicyNo,
          item?.policyType,
          item?.lineOfBusiness,
          getPolicyTypeMeta(item?.policyType || item?.lineOfBusiness).label,
          getPolicyTypeMeta(item?.policyType || item?.lineOfBusiness).family,
          item?.insurer,
          item?.insurerName,
          item?.carrier,
          item?.clientName,
          getClientName(item?.clientId),
        ].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));

        return checkSearch(p) || p._clientAllPolicies?.some(checkSearch);
      });
    }

    if (sortBy === "Newest First") {
      list.sort((a, b) => {
        const diff = b._createdTime - a._createdTime;
        if (diff !== 0) return diff;
        return a._policyNo < b._policyNo ? -1 : a._policyNo > b._policyNo ? 1 : 0;
      });
    } else if (sortBy === "Oldest First") {
      list.sort((a, b) => {
        const diff = a._createdTime - b._createdTime;
        if (diff !== 0) return diff;
        return a._policyNo < b._policyNo ? -1 : a._policyNo > b._policyNo ? 1 : 0;
      });
    } else if (sortBy === "Expiry: Soonest First" || sortBy === "Expiry Date" || sortBy === "Expiry: Ascending") {
      list.sort((a, b) => a._expiryTime - b._expiryTime);
    } else if (sortBy === "Expiry: Furthest First" || sortBy === "Expiry: Descending") {
      list.sort((a, b) => b._expiryTime - a._expiryTime);
    } else if (sortBy === "Policy No: Ascending" || sortBy === "Policy No: A to Z" || sortBy === "Policy No: A-Z") {
      list.sort((a, b) => (a._policyNo < b._policyNo ? -1 : a._policyNo > b._policyNo ? 1 : 0));
    } else if (sortBy === "Policy No: Descending" || sortBy === "Policy No: Z to A" || sortBy === "Policy No: Z-A") {
      list.sort((a, b) => (b._policyNo < a._policyNo ? -1 : b._policyNo > a._policyNo ? 1 : 0));
    } else if (sortBy === "Client: Ascending" || sortBy === "Client: A to Z" || sortBy === "Client Name: A-Z") {
      list.sort((a, b) => (a._clientName < b._clientName ? -1 : a._clientName > b._clientName ? 1 : 0));
    } else if (sortBy === "Client: Descending" || sortBy === "Client: Z to A" || sortBy === "Client Name: Z-A") {
      list.sort((a, b) => (b._clientName < a._clientName ? -1 : b._clientName > a._clientName ? 1 : 0));
    } else if (sortBy === "Premium: High to Low" || sortBy === "Premium High-Low" || sortBy === "Premium: Descending") {
      list.sort((a, b) => b._premiumNum - a._premiumNum);
    } else if (sortBy === "Premium: Low to High" || sortBy === "Premium Low-High" || sortBy === "Premium: Ascending") {
      list.sort((a, b) => a._premiumNum - b._premiumNum);
    }

    return list;
  }, [groupedPolicies, activeTab, typeFilter, debouncedSearch, sortBy, clients]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  useEffect(() => {
    if (!isActive) return;
    loadPoliciesPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: activeTab,
      policyType: typeFilter,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, typeFilter, sortBy, loadPoliciesPaged]);

  // Live real-time reactivity listener across windows/modals (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = (e) => {
      if (!isActive) return;
      const detail = e?.detail;
      if (!detail || detail.entity === "policy" || detail.entityType === "policy" || e.type === "pelsure:policy_mutated") {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          refreshPolicyKPIs?.();
          loadPoliciesPaged?.({
            page,
            pageSize: rowsPerPage,
            search: debouncedSearch,
            status: activeTab,
            policyType: typeFilter,
            sortBy,
          });
        }, 150);
      }
    };
    window.addEventListener("pelsure:policy_mutated", handleMutation);
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:policy_mutated", handleMutation);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
    };
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, typeFilter, sortBy, loadPoliciesPaged, refreshPolicyKPIs]);

  const totalPages = isVirtualActive && pagedPolicies?.totalCount
    ? Math.max(1, pagedPolicies?.totalPages || Math.ceil(pagedPolicies.totalCount / rowsPerPage))
    : Math.max(1, Math.ceil(filtered.length / rowsPerPage));

  // Auto-clamp page if items deleted on current page
  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedPolicies = useMemo(() => {
    if (isVirtualActive && pagedPolicies?.items && pagedPolicies.items.length > 0) {
      return (pagedPolicies.items).map((p) => {
        const rawCreated = p?.createdAt || p?.effectiveDate || p?.startDate || 0;
        const rawExpiry = p?.expiryDate || 0;
        return {
          ...p,
          _clientPolicyCount: 1,
          _clientAllPolicies: [p],
          _clientTotalBook: parseFloat(p.premium || p.grossPremium || p.premiumAmount) || 0,
          _createdTime: rawCreated ? new Date(rawCreated).getTime() || 0 : 0,
          _expiryTime: rawExpiry ? new Date(rawExpiry).getTime() || 0 : 0,
          _policyNo: String(p?.policyNo || p?.policyNumber || p?.id || ""),
          _clientName: String(p?.clientName || getClientName(p?.clientId) || "").toLowerCase(),
          _premiumNum: parseFloat(p?.premium || p?.premiumAmount || p?.grossPremium) || 0,
        };
      });
    }
    const start = (page - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [isVirtualActive, pagedPolicies, filtered, page, rowsPerPage, getClientName]);

  const totalPolicyCount = isVirtualActive && pagedPolicies?.totalCount != null && pagedPolicies.totalCount > 0
    ? pagedPolicies.totalCount
    : (tabCount(activeTab) || filtered.length);

  // ── Selection ──
  const toggleSelect = (id) => {
    setSelectAllMatching(false);
    setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  };
  const paginatedPolicyIds = paginatedPolicies.map((p) => p.id);
  const allChecked = paginatedPolicyIds.length > 0 && paginatedPolicyIds.every((id) => selected.includes(id));
  const someChecked = paginatedPolicyIds.some((id) => selected.includes(id)) && !allChecked;
  const toggleAll = () => {
    if (allChecked) {
      setSelectAllMatching(false);
      setSelected((prev) => prev.filter((id) => !paginatedPolicyIds.includes(id)));
      return;
    }
    setSelected((prev) => Array.from(new Set([...prev, ...paginatedPolicyIds])));
  };

  const [viewingPolicy, setViewingPolicyLocal] = useState(null);
  const [policyForGuard, setPolicyForGuard]     = useState(null);
  const [activatingId, setActivatingId]         = useState(null);
  const [copiedNo, setCopiedNo]                 = useState(false);
  const [modalMoreOpen, setModalMoreOpen]       = useState(false);
  const modalMoreRef                           = useRef(null);

  useEffect(() => {
    if (!modalMoreOpen) return;
    const onDocClick = (e) => {
      if (modalMoreRef.current && !modalMoreRef.current.contains(e.target)) {
        setModalMoreOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setModalMoreOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [modalMoreOpen]);

  const updatePolicy = useAppStore((s) => s.updatePolicy);
  const showNotification = useAppStore((s) => s.showNotification);
  const [quickEditPolicy, setQuickEditPolicy] = useState(null);

  const handleSaveQuickEdit = async (payload) => {
    if (!quickEditPolicy?.id) return;
    try {
      await updatePolicy(quickEditPolicy.id, {
        ...payload,
        _skipTransaction: true,
        _administrative: true,
        _isAdministrativeCorrection: true,
      });
      showNotification?.(`Policy ${quickEditPolicy.policyNumber || "record"} updated successfully.`, "success");
      setQuickEditPolicy(null);
    } catch (err) {
      console.error("[Policies] Failed to save quick edit:", err);
      showNotification?.("Failed to save policy corrections.", "error");
    }
  };

  const handleView   = (policy) => setViewingPolicyLocal(policy);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);

  const handleActivatePolicy = async (policy) => {
    if (!policy?.id) return;
    try {
      setActivatingId(policy.id);
      if (typeof updatePolicy === "function") {
        await updatePolicy(policy.id, {
          status: "Active",
          _event: "Policy Activated",
          _note: "Carrier binding confirmed; policy marked active.",
        });
      }
      setViewingPolicyLocal((prev) => (prev && prev.id === policy.id ? { ...prev, status: "Active" } : prev));
    } catch (err) {
      console.error("[Policies] Failed to activate policy:", err);
      showToast("Failed to activate policy: " + (err.message || "Unknown error"), "error");
    } finally {
      setActivatingId(null);
    }
  };

  const handleCopyPolicyNumber = (no) => {
    if (!no) return;
    navigator.clipboard?.writeText(no);
    setCopiedNo(true);
    setTimeout(() => setCopiedNo(false), 2000);
  };

  const handleEdit = (policy) => {
    if (!policy || !policy.id) return;
    
    const clientId = policy.clientId || null;
    const clientName =
      (policy.clientName && policy.clientName !== "Unknown" && policy.clientName.trim() !== "")
        ? policy.clientName
        : getClientName(clientId);

    const editPage = getPolicyEditPage(policy.policyType);

    setPolicyDraft?.({
      clientId,
      clientName,
      policyType: policy.policyType || "auto",
      editingPolicy: policy,
      needsTxTypePrompt: true,
      quoteData: buildQuoteSeedFromPolicy(policy),
      restoredDraftId: null,
      openTab: "quotes",
      openPolicyActionModal: false,
    });

    useAppStore.getState().setActiveClientId?.(clientId);

    const fullClient = clients.find((c) => c.id === clientId) || null;
    setClientBreadcrumbSource?.("Policies");
    setViewingClient?.(clientId);
    setSelectedClient?.(fullClient || { id: clientId, clientName });
    setActivePage?.(editPage);
  };

  const [previewDoc, setPreviewDoc] = useState({
    isOpen: false,
    title: "",
    policy: null,
    client: null,
    agency: null,
    transactions: [],
    endorsementTx: null,
    htmlContent: "",
    policyPackHtml: "",
    whatsappText: "",
    recipientPhone: "",
  });

  const [endorsingPolicy, setEndorsingPolicy] = useState(null);

  const handlePrintPolicy = (policy) => {
    if (!policy) return;
    setViewingPolicyLocal(null);
    setPortfolioClientId(null);
    const client = clients.find((c) => String(c?.id) === String(policy.clientId)) || {
      displayName: policy.clientName || getClientName(policy.clientId) || "Policyholder",
      name: policy.clientName || getClientName(policy.clientId) || "Policyholder",
      phone: policy.phone || policy.clientPhone || "",
    };
    const policyTxList = Array.isArray(transactions)
      ? transactions.filter((t) => String(t.policyId) === String(policy.id) || String(t.policyNo) === String(policy.policyNo || policy.policyNumber))
      : [];
    const latestEndorsement = policyTxList.find((t) => t.txType === "Endorsement" || t.event === "Endorsement");
    const mergedAgency = {
      ...(settings?.generalSettings || {}),
      ...(settings || {}),
      regionPreset: regionPreset || {},
      currencySymbol: symbol || settings?.regionPreset?.currencySymbol || "₹",
    };
    const policyNo = policy.policyNo || policy.policyNumber || policy.id || "Schedule";

    setPreviewDoc({
      isOpen: true,
      title: `Policy Schedule - ${policyNo}`,
      policy,
      client,
      agency: mergedAgency,
      transactions: policyTxList,
      endorsementTx: latestEndorsement || null,
      whatsappText: `Hello ${client.displayName || 'Valued Client'}, here is your official policy documentation for Policy #${policyNo}.`,
      recipientPhone: client.phone || "",
    });
  };

  const clientMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [clients]);

  const policyExportColumns = useMemo(() => {
    const parseSafe = (val) => {
      if (!val) return null;
      if (typeof val === "object") return val;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
          try { return JSON.parse(trimmed); } catch {}
        }
      }
      return null;
    };

    const resolveQd = (p) => parseSafe(p.data) || parseSafe(p.quoteData) || {};
    const resolveCoverage = (p) => {
      const qd = resolveQd(p);
      return parseSafe(p.coverage) || qd.coverage || {};
    };
    const resolveVehicle = (p) => {
      const qd = resolveQd(p);
      let raw = p.vehicles || qd.drivers?.vehicles || qd.vehicles || p.data?.vehicles || p.drivers?.vehicles || [];
      if (typeof raw === "string") raw = parseSafe(raw) || raw;
      let list = [];
      if (Array.isArray(raw)) {
        list = raw;
      } else if (raw && typeof raw === "object") {
        if (Array.isArray(raw.vehicles)) list = raw.vehicles;
        else if (raw.vehicleRegNo || raw.regNo || raw.plateNo || raw.make || raw.model) list = [raw];
      }
      return (Array.isArray(list) && list[0]) || {};
    };

    const resolveDriver = (p) => {
      const qd = resolveQd(p);
      let raw = p.drivers || qd.drivers || p.data?.drivers || [];
      if (typeof raw === "string") raw = parseSafe(raw) || raw;

      let list = [];
      if (Array.isArray(raw)) {
        list = raw;
      } else if (raw && typeof raw === "object") {
        if (Array.isArray(raw.drivers)) {
          list = raw.drivers;
        } else if (raw.name || raw.firstName || raw.icNumber || raw.licenseNumber) {
          list = [raw];
        }
      }

      if (!list.length && qd.drivers) {
        let qdDrivers = qd.drivers;
        if (typeof qdDrivers === "string") qdDrivers = parseSafe(qdDrivers) || qdDrivers;
        if (Array.isArray(qdDrivers)) list = qdDrivers;
        else if (Array.isArray(qdDrivers?.drivers)) list = qdDrivers.drivers;
      }

      if (!list.length && p.data?.policyData?.drivers) {
        let pdDrivers = p.data.policyData.drivers;
        if (typeof pdDrivers === "string") pdDrivers = parseSafe(pdDrivers) || pdDrivers;
        if (Array.isArray(pdDrivers)) list = pdDrivers;
        else if (Array.isArray(pdDrivers?.drivers)) list = pdDrivers.drivers;
      }

      const d = (Array.isArray(list) && list[0]) || (typeof list === "object" && !Array.isArray(list) ? list : {}) || {};

      const cl = clientMap.get(String(p.clientId));
      const clientName = p.clientName || getClientName(p.clientId) || cl?.name || cl?.displayName || qd.policy?.insured_name || "";
      const clientIc = p.clientIc || cl?.idNumber || cl?.icNumber || p.data?.policyData?.insured_ic || qd.policy?.insured_ic || "";

      const firstName = d.firstName || "";
      const lastName = d.lastName || "";
      const name = [firstName, lastName].filter(Boolean).join(" ") || d.name || d.fullName || clientName || "";
      const icNumber = d.icNumber || d.driverIcNo || d.idNumber || clientIc || "";
      const licenseNumber = d.licenseNumber || d.licenseNum || d.driverLicenseNo || "";
      const relationship = d.relationship || (clientName ? "Named Insured" : "");

      return {
        ...d,
        firstName,
        lastName,
        name,
        icNumber,
        licenseNumber,
        relationship,
      };
    };

    return [
      // 1. Core Policy Identifiers
      { id: "policyNo", label: "Policy No", category: "Core Identifiers", defaultSelected: true, get: (p) => p.policyNo || p.policyNumber || p.id || "" },
      { id: "carrierPolicyNo", label: "Carrier Policy No", category: "Core Identifiers", defaultSelected: true, get: (p) => p.carrierPolicyNo || p.data?.carrierPolicyNo || "" },
      { id: "quoteRef", label: "Quote Reference #", category: "Core Identifiers", defaultSelected: true, get: (p) => p.quoteRef || p.data?.quoteRef || p.data?.setup?.refNum || "" },
      { id: "coverNoteNo", label: "Cover Note #", category: "Core Identifiers", defaultSelected: true, get: (p) => p.coverNoteNo || p.data?.coverNoteNo || p.data?.policyData?.coverNoteNo || p.data?.setup?.coverNoteNo || "" },
      { id: "endorsementNo", label: "Endorsement #", category: "Core Identifiers", defaultSelected: true, get: (p) => p.endorsementNo || p.data?.endorsementNo || p.data?.policyData?.endorsementNo || "" },
      { id: "policyHandler", label: "Policy Handler / Broker", category: "Core Identifiers", defaultSelected: true, get: (p) => {
        return (
          p.policyHandler ||
          p.data?.policyData?.policyHandler ||
          p.data?.setup?.policyHandler ||
          p.agentName ||
          settings?.brokerName ||
          settings?.generalSettings?.brokerName ||
          settings?.profile?.name ||
          settings?.agencyName ||
          settings?.generalSettings?.agencyName ||
          "Licensed Broker"
        );
      }},
      { id: "status", label: "Status", category: "Core Identifiers", defaultSelected: true, get: (p) => p.status || "Active" },
      { id: "policyType", label: "Policy Type / Class", category: "Core Identifiers", defaultSelected: true, get: (p) => getPolicyTypeMeta(p.policyType).label || p.policyType || "" },
      { id: "carrier", label: "Carrier / Insurer", category: "Core Identifiers", defaultSelected: true, get: (p) => p.insurer || p.carrier || p.insurerName || "" },
      { id: "planName", label: "Plan Tier / Name", category: "Core Identifiers", defaultSelected: true, get: (p) => p.planName || p.data?.planName || "" },

      // 2. Schedule Dates
      { id: "effectiveDate", label: "Inception / Effective Date", category: "Schedule & Dates", defaultSelected: true, get: (p) => {
        const d = p.startDate || p.effectiveDate;
        return d ? formatDisplayDate(d) : "";
      }},
      { id: "expiryDate", label: "Expiry Date", category: "Schedule & Dates", defaultSelected: true, get: (p) => p.expiryDate ? formatDisplayDate(p.expiryDate) : "" },

      // 3. Client & Policyholder Details
      { id: "clientReference", label: "Client Reference", category: "Client & Policyholder", defaultSelected: true, get: (p) => p.clientReference || p.clientNumber || p.data?.rawSourceData?.["Client Reference"] || "" },
      { id: "clientName", label: "Client Name", category: "Client & Policyholder", defaultSelected: true, get: (p) => p.clientName || getClientName(p.clientId) || "Unknown" },
      { id: "clientPhone", label: "Client Phone", category: "Client & Policyholder", defaultSelected: true, get: (p) => {
        const cl = clientMap.get(String(p.clientId));
        return p.clientPhone || cl?.phone || p.data?.policyData?.insured_phone || "";
      }},
      { id: "clientEmail", label: "Client Email", category: "Client & Policyholder", defaultSelected: true, get: (p) => {
        const cl = clientMap.get(String(p.clientId));
        return p.clientEmail || cl?.email || p.data?.policyData?.insured_email || "";
      }},
      { id: "clientAddress", label: "Client Address", category: "Client & Policyholder", defaultSelected: true, get: (p) => {
        const cl = clientMap.get(String(p.clientId));
        return p.clientAddress || cl?.address || cl?.street || p.riskAddress || p.data?.policyData?.riskAddress || "";
      }},
      { id: "clientIc", label: `${regionMeta.personalIdType} / ${regionMeta.commercialIdType} Reg No`, category: "Client & Policyholder", defaultSelected: true, get: (p) => {
        const cl = clientMap.get(String(p.clientId));
        return p.clientIc || cl?.idNumber || cl?.icNumber || p.data?.policyData?.insured_ic || "";
      }},

      // 4. Financial & Premium Breakdown
      { id: "sumInsured", label: "Sum Insured / IDV", category: "Financials & Premium", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        const si = p.sumInsured ?? p.sum_insured ?? v.marketValue ?? v.sumInsured ?? p.data?.sumInsured ?? 0;
        return (Number(si || 0)).toFixed(2);
      }},
      { id: "grossPremium", label: "Gross Written Premium", category: "Financials & Premium", defaultSelected: true, get: (p) => (Number(p.grossPremium ?? p.gross_premium ?? p.premium ?? p.annualPremium ?? 0)).toFixed(2) },
      { id: "ncdPercent", label: "No Claim Discount (NCD %)", category: "Financials & Premium", defaultSelected: true, get: (p) => {
        const ncd = p.ncdPercent ?? p.ncd_percent ?? p.data?.policyData?.ncd ?? p.data?.ncdPercent;
        return ncd != null ? `${ncd}%` : "0%";
      }},
      { id: "ncdAmount", label: "NCD Discount Amount", category: "Financials & Premium", defaultSelected: true, get: (p) => (Number(p.ncdAmount ?? p.ncd_amount ?? 0)).toFixed(2) },
      { id: "netPremium", label: "Net Underwriting Premium", category: "Financials & Premium", defaultSelected: true, get: (p) => (Number(p.netPremium ?? p.net_premium ?? p.premium ?? 0)).toFixed(2) },
      { id: "taxAmount", label: `Statutory Tax / ${regionMeta.taxLabel}`, category: "Financials & Premium", defaultSelected: true, get: (p) => (Number(p.taxAmount ?? p.tax_amount ?? 0)).toFixed(2) },
      { id: "stampDuty", label: "Statutory Stamp Duty", category: "Financials & Premium", defaultSelected: true, get: (p) => (Number(p.stampDuty ?? p.data?.policyData?.stampDuty ?? regionMeta.stampDuty)).toFixed(2) },
      { id: "totalDue", label: "Total Premium Payable / Total Due", category: "Financials & Premium", defaultSelected: true, get: (p) => {
        const qd = resolveQd(p);
        const tot = p.totalDue ?? p.totalPayable ?? p.total_due ?? qd.totalDue ?? qd.totalPayable ?? 0;
        return (Number(tot || 0)).toFixed(2);
      }},
      { id: "commissionRate", label: "Commission Rate (%)", category: "Financials & Premium", defaultSelected: true, get: (p) => (Number(p.commissionRate ?? 0)).toFixed(2) },
      { id: "commissionAmount", label: "Commission Amount", category: "Financials & Premium", defaultSelected: true, get: (p) => (Number(p.commissionAmount ?? p.commissionAmt ?? 0)).toFixed(2) },

      // 5. Payment & Settlement Status
      { id: "paymentStatus", label: "Payment Status", category: "Payment & Settlement", defaultSelected: true, get: (p) => p.paymentStatus || p.data?.paymentStatus || "Settled" },
      { id: "paymentMethod", label: "Payment Method", category: "Payment & Settlement", defaultSelected: true, get: (p) => p.paymentMethod || p.data?.paymentMethod || "Bank Transfer" },
      { id: "paymentReference", label: "Payment Reference", category: "Payment & Settlement", defaultSelected: true, get: (p) => p.paymentReference || p.data?.paymentReference || "" },
      { id: "paymentDate", label: "Payment Date", category: "Payment & Settlement", defaultSelected: true, get: (p) => p.paymentDate || p.data?.paymentDate || "" },

      // 6. Motor Vehicle Particulars
      { id: "vehicleRegNo", label: "Vehicle Plate / Reg No", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        return v.vehicleRegNo || v.plateNo || v.regNo || p.vehiclePlate || p.data?.policyData?.vehicleRegNo || "";
      }},
      { id: "vehicleMakeModel", label: "Vehicle Make & Model", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        return [v.year, v.make, v.model].filter(Boolean).join(" ") || v.makeModel || p.vehicleModel || "";
      }},
      { id: "vehicleYear", label: "Vehicle Year", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        return v.year || v.yearOfManufacture || "";
      }},
      { id: "engineNo", label: "Engine Number", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        return v.engineNo || "";
      }},
      { id: "chassisNo", label: "Chassis / VIN Number", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        return v.chassisNo || v.vin || "";
      }},
      { id: "cubicCapacity", label: "Cubic Capacity (CC)", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        return v.cubicCapacity || v.cc || "";
      }},
      { id: "primaryUse", label: "Primary Vehicle Use", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const v = resolveVehicle(p);
        return v.primaryUse || v.use || "";
      }},
      { id: "workshopType", label: "Workshop Classification", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return p.workshopType || cov.quoteWorkshop || cov.workshopType || "";
      }},
      { id: "ownDamageExcess", label: "Own Damage Excess / Deductible", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        const exc = cov.ownDamageExcess ?? cov.collision ?? cov.collisionDeductible ?? (typeof cov.deductible === "number" ? cov.deductible : 0);
        return Number(exc || 0).toFixed(2);
      }},
      { id: "compulsoryExcess", label: "Compulsory / Additional Excess", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return Number(cov.motorAdditionalExcess || 0).toFixed(2);
      }},
      { id: "geoLimit", label: "Geographical Limits", category: "Motor & Vehicle", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return p.geoLimit || cov.geoLimit || "";
      }},

      // 7. Named Drivers
      { id: "driverName", label: "Primary Driver Name", category: "Named Drivers", defaultSelected: true, get: (p) => {
        const d = resolveDriver(p);
        return d.name || "";
      }},
      { id: "driverIc", label: "Driver IC / National ID", category: "Named Drivers", defaultSelected: true, get: (p) => {
        const d = resolveDriver(p);
        return d.icNumber || "";
      }},
      { id: "driverLicense", label: "Driver License Number", category: "Named Drivers", defaultSelected: true, get: (p) => {
        const d = resolveDriver(p);
        return d.licenseNumber || "";
      }},
      { id: "driverRelationship", label: "Driver Relationship", category: "Named Drivers", defaultSelected: true, get: (p) => {
        const d = resolveDriver(p);
        return d.relationship || "";
      }},

      // 8. Endorsements & Add-ons
      { id: "windscreenCover", label: "Windscreen Cover", category: "Endorsements & Add-ons", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return (Number(cov.windscreenCover || cov.windscreen || 0)).toFixed(2);
      }},
      { id: "specialPerils", label: "Special Perils (Flood / Storm)", category: "Endorsements & Add-ons", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return cov.specialPerils ? "Yes" : "No";
      }},
      { id: "llop", label: "Legal Liability to Passengers (LLOP)", category: "Endorsements & Add-ons", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return cov.llop ? "Yes" : "No";
      }},
      { id: "towing", label: "24/7 Roadside & Towing", category: "Endorsements & Add-ons", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return cov.towing ? "Yes" : "No";
      }},
      { id: "rentalCar", label: "Replacement Rental Vehicle", category: "Endorsements & Add-ons", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return cov.rentalCar ? "Yes" : "No";
      }},
      { id: "personalAccident", label: "Personal Accident Cover", category: "Endorsements & Add-ons", defaultSelected: true, get: (p) => {
        const cov = resolveCoverage(p);
        return cov.personalAccidentAmount ? (Number(cov.personalAccidentAmount)).toFixed(2) : (cov.personalAccident || "None");
      }},

      // 9. Commercial & Property
      { id: "businessName", label: "Business / Entity Name", category: "Commercial & Property", defaultSelected: true, get: (p) => p.businessName || p.data?.business?.businessName || "" },
      { id: "industryType", label: "Industry Classification", category: "Commercial & Property", defaultSelected: true, get: (p) => p.industryType || p.data?.business?.industry || "" },
      { id: "riskAddress", label: "Risk Property Address", category: "Commercial & Property", defaultSelected: true, get: (p) => p.riskAddress || p.riskLocation || p.data?.business?.riskAddress || "" },

      // 10. Audit & Metadata
      { id: "sourceSystem", label: "Source System", category: "Audit & Metadata", defaultSelected: true, get: (p) => p.sourceSystem || "PelSure Core" },
      { id: "sourceRecordId", label: "Source Record ID", category: "Audit & Metadata", defaultSelected: true, get: (p) => p.sourceRecordId || p.source_record_id || "" },
      { id: "createdAt", label: "Created Date", category: "Audit & Metadata", defaultSelected: true, get: (p) => p.createdAt ? formatDisplayDate(p.createdAt) : "" },
    ];
  }, [clientMap, settings, regionMeta]);

  const handlePerformExport = async (chosenColumns, targetFilename, progressCb) => {
    let rowsToExport = [];
    if (selected.length > 0 && !selectAllMatching) {
      const selSet = new Set(selected);
      rowsToExport = (filtered.length > 0 ? filtered : policies).filter((p) => selSet.has(p.id));
    } else {
      if (isVirtualActive && loadPoliciesPaged) {
        const fullPaged = await loadPoliciesPaged({
          page: 1,
          pageSize: 100000,
          search: debouncedSearch,
          status: activeTab,
          policyType: typeFilter,
          sortBy,
          skipStateUpdate: true, // Prevents UI freeze & table re-rendering!
        });
        rowsToExport = fullPaged?.items && fullPaged.items.length > 0 ? fullPaged.items : (filtered.length > 0 ? filtered : policies);
      } else {
        rowsToExport = filtered.length > 0 ? filtered : policies;
      }
    }

    await exportCsvStreaming({
      filename: targetFilename,
      rows: rowsToExport,
      columns: chosenColumns,
      chunkSize: 1000,
      onProgress: (pct) => progressCb?.(pct),
    });
  };

  const handleExportCsv = () => {
    setIsExportModalOpen(true);
  };

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">

      {/* ── Fixed KPI Cards Header ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 w-full shrink-0">
        <KPICard label="All Policies" value={total} sub="Issued & bound" trend={trendStats.total.label} trendTone={trendStats.total.tone} trendNote="vs last 30d" valueColor="text-foreground" />
        <KPICard label="Active" value={active} sub="Currently in-force" trend={trendStats.active.label} trendTone={trendStats.active.tone} trendNote="vs last 30d" valueColor="text-primary" />
        <KPICard label="Expiring 30D" value={expiring} sub="Renewal radar" trend={trendStats.expiring.label} trendTone={trendStats.expiring.tone} trendNote="vs last 30d" valueColor={expiring > 0 ? "text-amber-400" : "text-emerald-400"} />
        <KPICard label="Lapsed" value={lapsed} sub="Expired & cancelled" trend={trendStats.lapsed.label} trendTone={trendStats.lapsed.tone} trendNote="vs last 30d" valueColor={lapsed > 0 ? "text-rose-400" : "text-muted-foreground"} />
        <KPICard label="Premium Book" value={fmt(premium)} sub={premiumSub} trend={trendStats.premium.label} trendTone={trendStats.premium.tone} trendNote="vs last 30d" valueColor="text-primary" dataPrivacy="amount" />
      </div>

        {/* ── Table via TableShell ── */}
        <TableShell
          search={search}
          onSearch={(v) => { setSearch(v); setPage(1); setSelectAllMatching(false); }}
          searchPlaceholder="Search by client, insurer, policy no, type..."
          tabs={primaryTabs}
          moreTabs={moreTabs}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          getCount={tabCount}
          sortOptions={SORT_OPTIONS}
          sortBy={sortBy}
          onSortChange={(v) => { setSortBy(v); setPage(1); }}
          page={page}
          totalPages={totalPages}
          onPageChange={(p) => { setPage(p); setSelectAllMatching(false); }}
          rowsPerPage={rowsPerPage}
          onRowsChange={(n) => { setRowsPerPage(n); setPage(1); setSelectAllMatching(false); }}
          headers={POLICY_COLUMNS.filter((c) => visibleColumns.includes(c.id)).map((c) => ({
            id: c.id,
            label: c.label,
            className: c.id === "expiry" ? "min-w-[100px] whitespace-nowrap" : undefined,
          }))}
          selectedCount={selected.length}
          totalCount={tabCount(activeTab)}
          allChecked={allChecked}
          someChecked={someChecked}
          onSelectAll={toggleAll}
          selectAllMatching={selectAllMatching}
          onSelectAllMatching={(v) => {
            setSelectAllMatching(v);
            if (!v) setSelected([]);
          }}
          resultCount={totalPolicyCount}
          entityLabel="policies"
          colWidths={colWidths}
          onColWidthsChange={handleColWidthsChange}
          extraActions={
            <>
              {selected.length > 0 ? (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/30 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                >
                  <Export size={14} /> Export selected ({selectAllMatching ? totalPolicyCount.toLocaleString() : selected.length})
                </button>
              ) : null}

              {/* Add Columns ColumnPicker */}
              <ColumnPicker
                columns={POLICY_COLUMNS}
                visibleColumns={visibleColumns}
                onChange={setVisibleColumns}
                onReset={() =>
                  setVisibleColumns(
                    typeof window !== "undefined" && window.innerWidth >= 1600
                      ? WIDE_POLICY_COLUMNS
                      : COMPACT_POLICY_COLUMNS
                  )
                }
              />

              {/* Policy Number View Dropdown (Dual No. / Carrier No. / System No.) */}
              <CustomSelect
                value={
                  policyNoMode === "dual"
                    ? "Dual No."
                    : policyNoMode === "carrier"
                    ? "Carrier No."
                    : "System No."
                }
                onChange={(v) => {
                  if (v === "Dual No.") setPolicyNoMode("dual");
                  else if (v === "Carrier No.") setPolicyNoMode("carrier");
                  else if (v === "System No.") setPolicyNoMode("internal");
                }}
                options={POLICY_NO_OPTIONS}
              />

              {/* Policy Type filter */}
              <CustomSelect
                value={typeFilter}
                onChange={(v) => {
                  setTypeFilter(v);
                  setPage(1);
                }}
                options={availablePolicyTypes}
              />
            </>
          }
          onExportCsv={handleExportCsv}
        >
          {paginatedPolicies.length === 0 ? (
            <EmptyState
              icon={<FileText size={40} />}
              title="No policies found"
              subtitle="Add a policy to a client to see it here"
              colSpan={POLICY_COLUMNS.filter((c) => visibleColumns.includes(c.id)).length + 1}
            />
          ) : (
            paginatedPolicies.map((policy, idx) => {
              const isChecked = selectedSet.has(policy.id);
              const clientName =
                policy.clientName && policy.clientName !== "Unknown" && policy.clientName.trim() !== ""
                  ? policy.clientName
                  : getClientName(policy.clientId);

              return (
                <tr
                  key={policy.id}
                  id={policy.policyNo}
                  className="border-b border-border hover:bg-muted/30 transition-colors cursor-pointer"
                  onClick={() => openClientViewForPolicy(policy)}
                >
                  <td className="w-9 2xl:w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                    <TableCheckbox
                      checked={isChecked}
                      onChange={() => toggleSelect(policy.id)}
                    />
                  </td>

                  {visibleColumns.includes("rowNum") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground tabular-nums">
                      {(page - 1) * rowsPerPage + idx + 1}
                    </td>
                  )}

                  {visibleColumns.includes("client") && (
                    <td
                      className="px-2.5 2xl:px-4 py-2 2xl:py-2.5"
                      data-privacy="client"
                      style={colWidths.client ? { width: `${colWidths.client}px`, maxWidth: `${colWidths.client}px` } : undefined}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClientAvatar name={clientName} photo={getClientPhoto(policy.clientId)} />
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-semibold text-foreground truncate" title={clientName}>{clientName}</span>
                            {policy._clientPolicyCount > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPortfolioClientId(policy.clientId);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/15 hover:bg-primary/25 text-primary text-[10.5px] font-semibold border border-primary/30 transition-all cursor-pointer shrink-0 shadow-2xs active:scale-95 whitespace-nowrap"
                                title={`${policy._clientPolicyCount} Active Policies · ${fmt(policy._clientTotalBook || 0)} Total Book · Click to open portfolio`}
                              >
                                <ShieldCheck size={11} weight="bold" />
                                <span>{policy._clientPolicyCount} Policies</span>
                                <CaretRight size={9} weight="bold" />
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5 truncate">
                            <Phone size={10} className="shrink-0 text-muted-foreground/70" />
                            <span className="truncate">{getClientPhone(policy.clientId) || "Personal Account"}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                  )}

                {visibleColumns.includes("policyType") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground"
                    data-privacy="policy"
                    style={colWidths.policyType ? { width: `${colWidths.policyType}px`, maxWidth: `${colWidths.policyType}px` } : undefined}
                  >
                    <div className="truncate" title={getPolicyTypeMeta(policy?.policyType).label}>
                      {getPolicyTypeMeta(policy?.policyType).label}
                    </div>
                  </td>
                )}

                {visibleColumns.includes("insurer") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground"
                    data-privacy="insurer"
                    style={colWidths.insurer ? { width: `${colWidths.insurer}px`, maxWidth: `${colWidths.insurer}px` } : undefined}
                  >
                    <div
                      className="truncate"
                      title={policy?.insurer || policy?.insurerName || policy?.carrier || ""}
                    >
                      {policy?.insurer || policy?.insurerName || policy?.carrier || "—"}
                    </div>
                  </td>
                )}

                {visibleColumns.includes("policyNo") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground font-mono"
                    data-privacy="policy"
                    style={colWidths.policyNo ? { width: `${colWidths.policyNo}px`, maxWidth: `${colWidths.policyNo}px` } : undefined}
                  >
                    {(() => {
                      const sysNo = policy?.policyNo || policy?.policyNumber || "—";
                      const carNo = policy?.carrierPolicyNo || policy?.data?.carrierPolicyNo || "";

                      if (policyNoMode === "carrier") {
                        return (
                          <div className="flex flex-col min-w-0">
                            <span className="font-semibold text-foreground truncate" title={carNo || sysNo}>
                              {carNo || sysNo}
                            </span>
                            {carNo && (
                              <span className="text-[10px] text-muted-foreground truncate">
                                Sys: {sysNo}
                              </span>
                            )}
                          </div>
                        );
                      }

                      if (policyNoMode === "internal") {
                        return (
                          <div className="truncate font-medium text-foreground" title={sysNo}>
                            {sysNo}
                          </div>
                        );
                      }

                      // Default: "dual" mode — Stacked display with clear Carrier badge
                      return (
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-foreground truncate" title={sysNo}>
                            {sysNo}
                          </span>
                          {carNo ? (
                            <div className="flex items-center gap-1 mt-0.5 min-w-0">
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-primary/10 text-primary shrink-0 border border-primary/20">
                                Carrier
                              </span>
                              <span className="text-[11px] text-muted-foreground truncate font-mono" title={carNo}>
                                {carNo}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground/60 italic">
                              Carrier: Pending
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                )}

                {visibleColumns.includes("carrierPolicyNo") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground font-mono"
                    style={colWidths.carrierPolicyNo ? { width: `${colWidths.carrierPolicyNo}px`, maxWidth: `${colWidths.carrierPolicyNo}px` } : undefined}
                  >
                    <div className="truncate font-semibold text-foreground" title={policy?.carrierPolicyNo || policy?.data?.carrierPolicyNo || ""}>
                      {policy?.carrierPolicyNo || policy?.data?.carrierPolicyNo || "—"}
                    </div>
                  </td>
                )}

                {visibleColumns.includes("sumInsured") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm font-medium text-foreground tabular-nums">
                    {policy?.sumInsured ? fmt(policy.sumInsured) : "—"}
                  </td>
                )}

                {visibleColumns.includes("grossPremium") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm font-medium text-foreground tabular-nums">
                    <div className="flex flex-col">
                      <span>{policy?.grossPremium ? fmt(policy.grossPremium) : (policy?.premium ? fmt(policy.premium) : "—")}</span>
                      {(() => {
                        const plan = String(policy?.paymentPlan || policy?.payment_plan || (policy?.data && typeof policy?.data === "object" ? policy?.data.paymentPlan : "") || "").toUpperCase();
                        const isFinanced = plan && plan !== "LUMP_SUM" && plan !== "ANNUAL" && !plan.includes("LUMP");
                        if (isFinanced) {
                          const terms = policy?.paymentTerms || policy?.payment_terms || (policy?.data && typeof policy?.data === "object" ? policy?.data.paymentTerms : "") || "Monthly Financing";
                          return <span className="text-[10px] text-primary font-medium tracking-tight truncate max-w-[140px]">{terms}</span>;
                        }
                        return null;
                      })()}
                    </div>
                  </td>
                )}

                {visibleColumns.includes("effectiveDate") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground whitespace-nowrap" data-privacy="date">
                    <span>{formatDateHuman(policy?.effectiveDate || policy?.startDate)}</span>
                  </td>
                )}

                {visibleColumns.includes("ncdPercent") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm font-semibold text-emerald-500 tabular-nums" data-privacy="rate">
                    <span>{policy?.ncdPercent != null ? `${policy.ncdPercent}%` : "—"}</span>
                  </td>
                )}

                {visibleColumns.includes("vehiclePlate") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-foreground font-mono" data-privacy="plate">
                    <span>{(() => {
                      const v = Array.isArray(policy?.vehicles) ? policy.vehicles[0] : (typeof policy?.vehicles === "string" ? (() => { try { return JSON.parse(policy.vehicles)?.[0]; } catch { return null; } })() : null);
                      return v?.plateNo || v?.vehicleRegNo || v?.regNo || policy?.vehiclePlate || "—";
                    })()}</span>
                  </td>
                )}

                {visibleColumns.includes("riskAddress") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground truncate max-w-[200px]" title={policy?.riskAddress || ""} data-privacy="client">
                    <span>{policy?.riskAddress || "—"}</span>
                  </td>
                )}

                {visibleColumns.includes("premium") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm font-semibold text-foreground tabular-nums" data-privacy="amount">
                    <span>{fmt(policy?.premium ?? policy?.annualPremium ?? 0)}</span>
                  </td>
                )}

                {visibleColumns.includes("expiry") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground whitespace-nowrap min-w-[100px]"
                    data-privacy="date"
                    style={colWidths.expiry ? { width: `${colWidths.expiry}px`, maxWidth: `${colWidths.expiry}px` } : undefined}
                  >
                    <span>{formatDateHuman(policy?.expiryDate)}</span>
                  </td>
                )}

                {visibleColumns.includes("status") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5">
                    <StatusBadge
                      status={(() => {
                        let s = policy?.status || "—";
                        if (String(s).toLowerCase() === "active" && policy?.expiryDate) {
                          const exp = new Date(policy.expiryDate);
                          if (!isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
                            s = "Lapsed";
                          }
                        }
                        return s;
                      })()}
                      map={STATUS_STYLES}
                    />
                  </td>
                )}

                {visibleColumns.includes("actions") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap align-middle text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1 justify-end whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleView(policy);
                        }}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="View Policy Details"
                      >
                        <Eye size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEdit(policy);
                        }}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Edit / Client Quote"
                      >
                        <PencilSimple size={15} />
                      </button>

                      <PolicyActionMenu
                        policy={policy}
                        onPrint={handlePrintPolicy}
                        onEndorse={setEndorsingPolicy}
                        onQuickEdit={setQuickEditPolicy}
                        onDelete={setPolicyForGuard}
                      />
                    </div>
                  </td>
                )}
              </tr>
              );
            })
          )}
        </TableShell>

        {/* ── View Policy Modal ── */}
        {viewingPolicy && typeof document !== "undefined" && createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => setViewingPolicyLocal(null)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/30 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-inner">
                    <ShieldCheck size={22} weight="duotone" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-foreground font-mono tracking-tight">
                        {viewingPolicy.policyNo || viewingPolicy.policyNumber || "Policy Record"}
                      </h3>
                      {(viewingPolicy.policyNo || viewingPolicy.policyNumber) && (
                        <button
                          type="button"
                          onClick={() => handleCopyPolicyNumber(viewingPolicy.policyNo || viewingPolicy.policyNumber)}
                          className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors cursor-pointer border-none bg-transparent"
                          title="Copy Policy Number"
                        >
                          {copiedNo ? <Check size={13} className="text-green-500" /> : <Copy size={13} />}
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {getPolicyTypeMeta(viewingPolicy.policyType).label} · {viewingPolicy.insurer || viewingPolicy.insurerName || viewingPolicy.carrier || "Carrier Pending"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <StatusBadge status={viewingPolicy.status || "—"} />
                  <button
                    onClick={() => setViewingPolicyLocal(null)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer border-none bg-transparent"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="p-6 overflow-y-auto space-y-4">
                {/* Pending Activation Banner */}
                {viewingPolicy.status === "Pending" && (
                  <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Clock size={20} className="text-amber-500 shrink-0 mt-0.5" weight="duotone" />
                      <div>
                        <p className="text-xs font-semibold text-amber-500">Pending Carrier Policy Issuance</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                          This proposal has been booked with {viewingPolicy.insurer || viewingPolicy.carrier || "the insurer"}. Once the carrier issues the binder, mark this policy active to include it in your live book and renewal schedule.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={activatingId === viewingPolicy.id}
                      onClick={() => handleActivatePolicy(viewingPolicy)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-green-600 hover:bg-green-500 transition-colors shadow-sm cursor-pointer whitespace-nowrap border-none disabled:opacity-50 shrink-0"
                    >
                      <Lightning size={14} weight="bold" />
                      {activatingId === viewingPolicy.id ? "Activating..." : "Confirm Binding & Mark Active"}
                    </button>
                  </div>
                )}

                {/* 2-Column Info Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Card 1: Policy Specifications */}
                  <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground uppercase tracking-wider">
                      <FileText size={14} className="text-primary" /> Policy Specifications
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Line Family</span>
                        <span className="font-medium text-foreground">{getPolicyTypeMeta(viewingPolicy.policyType).family}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Policy Class</span>
                        <span className="font-medium text-foreground">{getPolicyTypeMeta(viewingPolicy.policyType).label}</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Carrier Master Policy No.</span>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground font-mono">
                            {viewingPolicy.carrierPolicyNo || viewingPolicy.data?.carrierPolicyNo || "Pending Underwriter Issue"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const pol = viewingPolicy;
                              setViewingPolicyLocal(null);
                              setQuickEditPolicy(pol);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors border border-primary/20 cursor-pointer"
                            title="Edit Carrier Policy Number & Dates"
                          >
                            <PencilSimple size={12} weight="bold" />
                            <span>Edit No.</span>
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">PelSure System Ref</span>
                        <span className="font-medium text-foreground font-mono">{viewingPolicy.policyNo || viewingPolicy.policyNumber || "—"}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Carrier / Insurer</span>
                        <span className="font-medium text-foreground">{viewingPolicy.insurer || viewingPolicy.carrier || "—"}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Inception Date</span>
                        <span className="font-medium text-foreground font-mono">{formatDateHuman(viewingPolicy.effectiveDate)}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-muted-foreground">Expiry Date</span>
                        <span className="font-medium text-foreground font-mono">{formatDateHuman(viewingPolicy.expiryDate)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Financial Terms */}
                  <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground uppercase tracking-wider">
                      <CurrencyDollar size={14} className="text-primary" /> Financial Summary
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between items-baseline py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Gross Premium</span>
                        <span className="text-base font-bold text-foreground tabular-nums">
                          {fmt(viewingPolicy.premium ?? viewingPolicy.annualPremium ?? 0)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Annualized Premium</span>
                        <span className="font-medium text-foreground tabular-nums">
                          {viewingPolicy.annualPremium ? fmt(parseFloat(viewingPolicy.annualPremium)) : fmt(viewingPolicy.premium ?? 0)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Sum Insured / Limit</span>
                        <span className="font-medium text-foreground tabular-nums">
                          {viewingPolicy.sumInsured ? fmt(Number(viewingPolicy.sumInsured)) : "—"}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-border/40">
                        <span className="text-muted-foreground">Payment Mode</span>
                        <span className="font-medium text-primary">
                          {viewingPolicy.paymentTerms || (viewingPolicy.paymentPlan && viewingPolicy.paymentPlan !== "LUMP_SUM" && viewingPolicy.paymentPlan !== "ANNUAL" ? "Monthly Financing (12-Pay)" : "Annual Upfront")}
                        </span>
                      </div>
                      {Number(viewingPolicy.inceptionAmount) > 0 && viewingPolicy.paymentPlan && viewingPolicy.paymentPlan !== "LUMP_SUM" && viewingPolicy.paymentPlan !== "ANNUAL" && (
                        <div className="flex justify-between py-1 border-b border-border/40">
                          <span className="text-muted-foreground">Inception Milestone (1st Pay)</span>
                          <span className="font-semibold text-emerald-500 tabular-nums">
                            {fmt(Number(viewingPolicy.inceptionAmount))}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between py-1">
                        <span className="text-muted-foreground">Source Channel</span>
                        <span className="font-medium text-foreground">{viewingPolicy.source === "quote" ? "Quote Workflow" : "Direct / Migration"}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 3: Policyholder Info */}
                <div className="p-4 rounded-xl border border-border bg-muted/10 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <ClientAvatar name={viewingPolicy.clientName || getClientName(viewingPolicy.clientId)} photo={getClientPhoto(viewingPolicy.clientId)} />
                    <div>
                      <p className="text-[11px] text-muted-foreground">Named Policyholder</p>
                      <p className="text-sm font-semibold text-foreground">{viewingPolicy.clientName || getClientName(viewingPolicy.clientId) || "Unknown"}</p>
                    </div>
                  </div>
                  {viewingPolicy.clientId && (
                    <button
                      type="button"
                      onClick={() => {
                        const cid = viewingPolicy.clientId;
                        setViewingPolicyLocal(null);
                        setClientBreadcrumbSource?.("Policies");
                        setViewingClient?.(cid);
                        setSelectedClient?.(clients.find((c) => c.id === cid) || { id: cid });
                        setActivePage?.("ClientView");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer border-none bg-transparent"
                    >
                      Open Client Profile →
                    </button>
                  )}
                </div>

                {/* Card 4: Notes / Underwriting Remarks */}
                {viewingPolicy.notes && (
                  <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-1.5">
                    <p className="text-xs font-semibold text-foreground">Underwriting Notes & Source Trail</p>
                    <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap font-sans">
                      {viewingPolicy.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/20 shrink-0">
                {/* Secondary / Destructive Actions Overflow Menu */}
                <div className="relative" ref={modalMoreRef}>
                  <button
                    type="button"
                    onClick={() => setModalMoreOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shadow-2xs"
                    title="More actions (Endorsement, Requote, Cancel)"
                  >
                    <DotsThreeVertical size={16} weight="bold" />
                    <span>More</span>
                    <CaretDown size={11} className={`transition-transform duration-150 ${modalMoreOpen ? "rotate-180" : ""}`} />
                  </button>

                  {modalMoreOpen && (
                    <div
                      style={{
                        position: "absolute",
                        bottom: "calc(100% + 8px)",
                        left: 0,
                        width: 210,
                        zIndex: 100,
                        backgroundColor: "hsl(var(--card))",
                        boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
                      }}
                      className="rounded-xl border border-border p-1.5 text-xs text-left animate-in fade-in zoom-in-95 duration-100"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const pol = viewingPolicy;
                          setModalMoreOpen(false);
                          setViewingPolicyLocal(null);
                          setEndorsingPolicy(pol);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-purple-400 hover:bg-purple-500/10 transition-colors cursor-pointer font-medium"
                      >
                        <NotePencil size={15} className="shrink-0" />
                        <span>Endorse Policy (MTA)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const pol = viewingPolicy;
                          setModalMoreOpen(false);
                          setViewingPolicyLocal(null);
                          handleEdit(pol);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-foreground hover:bg-muted transition-colors cursor-pointer font-medium"
                      >
                        <ArrowSquareOut size={15} className="text-muted-foreground shrink-0" />
                        <span>Re-quote Wizard</span>
                      </button>

                      <div className="my-1 border-t border-border/60" />

                      <button
                        type="button"
                        onClick={() => {
                          const pol = viewingPolicy;
                          setModalMoreOpen(false);
                          setViewingPolicyLocal(null);
                          setPolicyForGuard(pol);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-destructive hover:bg-destructive/10 transition-colors cursor-pointer font-medium"
                      >
                        <Trash size={15} className="shrink-0" />
                        <span>Governance / Cancel</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Primary Action Buttons */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handlePrintPolicy(viewingPolicy)}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-medium border border-border bg-card text-foreground hover:bg-muted cursor-pointer transition-colors shadow-2xs"
                    title="Print Master Policy Schedule"
                  >
                    <Printer size={15} className="text-muted-foreground" />
                    <span>Print Schedule</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const pol = viewingPolicy;
                      setViewingPolicyLocal(null);
                      setQuickEditPolicy(pol);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer transition-colors shadow-xs border-none"
                    title="Edit Carrier Policy Number, Cover Note & Dates"
                  >
                    <PencilSimple size={15} weight="bold" />
                    <span>Edit Policy</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewingPolicyLocal(null)}
                    className="inline-flex items-center justify-center h-9 px-4 rounded-xl border border-border bg-muted/40 text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors shadow-2xs"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* ── Enterprise Governance & Delete Guard Modal ── */}
        <DeleteGuardModal
          isOpen={Boolean(policyForGuard)}
          onClose={() => setPolicyForGuard(null)}
          entityType="policy"
          entity={policyForGuard}
          onSuccess={async (res) => {
            const deletedId = policyForGuard?.id;
            setPolicyForGuard(null);
            setSelected((prev) => prev.filter((id) => id !== deletedId));
            await Promise.allSettled([
              refreshPolicyKPIs?.(),
              refreshClientKPIs?.(),
              loadPoliciesPaged?.({
                page,
                pageSize: rowsPerPage,
                search: debouncedSearch,
                status: activeTab,
                policyType: typeFilter,
                sortBy,
              }),
              loadPolicies?.(true),
            ]);
          }}
        />

        {/* ── Document Preview Modal (with Modular Inclusion Checkboxes) ── */}
        <DocumentPreviewModal
          isOpen={previewDoc.isOpen}
          onClose={() => setPreviewDoc((p) => ({ ...p, isOpen: false }))}
          mode="policy"
          title={previewDoc.title}
          policy={previewDoc.policy}
          client={previewDoc.client}
          agency={previewDoc.agency}
          transactions={previewDoc.transactions}
          endorsementTx={previewDoc.endorsementTx}
          whatsappText={previewDoc.whatsappText}
          recipientPhone={previewDoc.recipientPhone}
        />

        {/* ── Mid-Term Policy Endorsement Modal (Pure SQL) ── */}
        <EndorsementModal
          isOpen={Boolean(endorsingPolicy)}
          onClose={() => setEndorsingPolicy(null)}
          policy={endorsingPolicy}
          client={clients.find((c) => String(c.id) === String(endorsingPolicy?.clientId))}
          onSuccess={(savedEndorsement) => {
            const currentPol = endorsingPolicy;
            setEndorsingPolicy(null);
            setPreviewDoc({
              isOpen: true,
              title: `Endorsement Schedule — ${savedEndorsement.endorsementNo}`,
              policy: currentPol,
              client: clients.find((c) => String(c.id) === String(currentPol?.clientId)),
              agency: settings,
              endorsementTx: savedEndorsement,
              defaultDoc: "endorsement",
            });
          }}
        />

        {/* ── Client Portfolio Slide-Drawer ── */}
        {portfolioClientId && (
          <ClientPortfolioDrawer
            clientId={portfolioClientId}
            onClose={() => setPortfolioClientId(null)}
            policies={policies}
            clients={clients}
            onViewPolicy={(pol) => setViewingPolicyLocal(pol)}
            onEditPolicy={(pol) => handleEdit(pol)}
            onPrintPolicy={(pol) => handlePrintPolicy(pol)}
            onRecordClaim={(pol) => {
              const store = useAppStore.getState();
              store.setClaimDraft?.({
                policyId: pol.id,
                policyNo: pol.policyNo || pol.policyNumber,
                clientId: pol.clientId,
                clientName: pol.clientName || getClientName(pol.clientId),
                lineType: pol.policyType || pol.lineType,
              });
              setActivePage?.("AddClaim");
            }}
            onNewEndorsement={() => {
              setActivePage?.("PolicyTransactions");
            }}
            onOpenClientProfile={(cid) => {
              const c = clients.find((cl) => String(cl.id) === String(cid));
              setClientBreadcrumbSource?.("Policies");
              setViewingClient?.(cid);
              setSelectedClient?.(c || { id: cid });
              setActivePage?.("ClientView");
            }}
          />
        )}

        {/* Quick Policy Correction Modal (Pure in-place SQLite overwrite) */}
        {quickEditPolicy && (
          <PolicyQuickEditModal
            isOpen={Boolean(quickEditPolicy)}
            onClose={() => setQuickEditPolicy(null)}
            policy={quickEditPolicy}
            client={clients.find((c) => c.id === quickEditPolicy.clientId)}
            onSave={handleSaveQuickEdit}
            onOpenFullWizard={(pol) => {
              setQuickEditPolicy(null);
              handleEdit(pol);
            }}
          />
        )}
        {/* ── Enterprise Export Customizer Modal ── */}
        <ExportCustomizerModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          title="Export Policies to CSV"
          entityKey="policies"
          recordCount={selected.length > 0 && !selectAllMatching ? selected.length : (pagedPolicies?.totalCount || policies.length)}
          isAllMatching={selectAllMatching || selected.length === 0}
          defaultFilename={`policies-master-register-${new Date().toISOString().split("T")[0]}.csv`}
          columns={policyExportColumns}
          sampleRows={filtered.slice(0, 50)}
          onExport={handlePerformExport}
        />

    </div>
  );
}