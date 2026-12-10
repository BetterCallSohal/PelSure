// src/pages/ClientView.jsx — PelSure
import React, { useState, useEffect, useMemo, useRef, Fragment } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowCircleUp,
  ArrowCircleDown,
  ArrowCounterClockwise,
  ArrowUpRight,
  Briefcase,
  Buildings,
  CalendarCheck,
  Camera,
  Bank,
  Car,
  CaretDown,
  CaretUp,
  Certificate,
  ChartBar,
  Chats,
  ChatCircle,
  Check,
  CheckCircle,
  CheckSquare,
  ClipboardText,
  Clock,
  Copy,
  CreditCard,
  CurrencyDollar,
  DotsThreeVertical,
  DownloadSimple,
  EnvelopeSimple,
  Export,
  Eye,
  FileArrowDown,
  FileImage,
  FilePdf,
  FileText,
  Flame,
  FloppyDisk,
  FolderOpen,
  FunnelSimple,
  Globe,
  Handshake,
  Heartbeat,
  House,
  IdentificationCard,
  Lightning,
  LockSimple,
  MapPin,
  Money,
  NotePencil,
  Paperclip,
  PaperPlaneTilt,
  Pen,
  Pencil,
  PencilSimple,
  Phone,
  PhoneCall,
  Plus,
  PlusCircle,
  Printer,
  QrCode,
  Receipt,
  ShareNetwork,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  Sparkle,
  Square,
  Stack,
  Star,
  Swap,
  Tag,
  Trash,
  TrendUp,
  UploadSimple,
  User,
  Wallet,
  Warning,
  WarningOctagon,
  WarningCircle,
  ArrowsClockwise,
  WhatsappLogo,
  X,
  XCircle,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { QuoteTypeModal } from "../components/ui/QuoteTypeModal";
import { useSettings } from "../SettingsContext";
import { useCurrency } from "../hooks/useCurrency";
import { normalizeQuoteSeed } from "../lib/quoteSeed.js";
import { showToast } from "../utils/showToast";
import { selectClientPremiumBook } from "../lib/kpiSelectors";
import CustomFieldsRenderer from "../components/shared/CustomFieldsRenderer";
import DeleteGuardModal from "../components/ui/DeleteGuardModal";
import { validateIdNumber } from "../lib/validation/regionalRules.js";
import {
  extractIdentityMetadata,
  normalizeDateToYmd,
  normalizeGender,
} from "../lib/validation/idExtractors.js";
import {
  generatePolicySummaryHtml,
  generateClaimVoucherHtml,
  generateCertificateOfCurrencyHtml,
  generateAcord50AutoIdCardHtml,
  generateAcord101RemarksHtml,
  generateUkMotorCertificateHtml,
  generateIndiaForm51CertificateHtml,
  generateClientDebitNoteHtml,
  generateTransactionReceiptHtml,
  generateCompletePolicyPackHtml,
  resolveCertificateNumber,
  openPrintDocument,
} from "../utils/documentStudio.js";
import { REGION_PRESETS } from "../config/regionPresets.js";
import DateField, { extractYmd, isValidYmd } from "../components/ui/DateField";
import DocumentPreviewModal from "../components/documents/DocumentPreviewModal.jsx";
import PdfViewer from "../components/documents/PdfViewer.jsx";
import { showDownloadToast } from "../utils/exportCsv.js";
import EndorsementModal from "../components/policies/EndorsementModal.jsx";
import InstallmentsTab from "../components/policies/InstallmentsTab.jsx";
import ClientQuotesTab from "../components/clients/ClientQuotesTab.jsx";
import ClientRelationshipsCard from "../components/clients/ClientRelationshipsCard";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../components/ui/select";
import { formatPhoneNumber } from "../utils/phoneFormatter";
import FormattedPhone from "../components/ui/FormattedPhone.jsx";
import ClientSidebarRail from "../components/clients/ClientSidebarRail.jsx";
import {
  getPersonalIdPlaceholder,
  getPostalCodeLabel,
  getPostalCodePlaceholder,
  getPostalCodeMaxLength,
} from "../config/quoteFieldHelper.js";
import { applyInputMask } from "../lib/validation/masks.js";
import { resolvePostalMetadata } from "../lib/validation/postalResolver.js";
import { formatDateHuman, formatDisplayDate } from "../utils/formatDate.js";
import { openExternalUrl } from "../utils/openExternalUrl.js";

// ─── Helpers ───────────────────────────────────────────────────────────────────
function getDisplayName(c) {
  if (!c) return "Unknown";
  return (
    c.displayName ||
    c.name ||
    c.fullName ||
    `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
    c.businessName ||
    "Unknown"
  );
}

function getInitials(name = "") {
  return (
    name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "??"
  );
}

function normalizePolicyTypeLabel(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isSameQuoteType(a, b) {
  const left = normalizePolicyTypeLabel(a);
  const right = normalizePolicyTypeLabel(b);
  if (!left || !right) return false;

  if (left === right) return true;

  const groups = [
    ["medical", "health"],
    ["personal accident", "personal accident insurance", "pa"],
    ["travel", "travel insurance"],
    ["life", "term", "life term", "life insurance"],
  ];

  return groups.some((group) => group.some((token) => left.includes(token)) && group.some((token) => right.includes(token)));
}

function isCommercialClientRecord(client) {
  const t = String(client?.clientType || client?.type || client?.lineOfBusiness || "").toLowerCase();
  return t.includes("commercial") || t.includes("corporate") || t.includes("sme") || t.includes("fleet") || t.includes("business");
}

// ─── Tabs config ───────────────────────────────────────────────────────────────
const TABS = [
  { key: "overview",     label: "Overview"     },
  { key: "policies",     label: "Policies"     },
  { key: "installments", label: "Installments" },
  { key: "claims",        label: "Claims" },
  { key: "details",      label: "Details"      },
  { key: "quotes",       label: "Quotes"       },
  { key: "leadinfo",     label: "Lead Info"    },
  { key: "documents",    label: "Documents"    },
  { key: "certificates", label: "Certificates" },
  { key: "activity",     label: "Activity"     },
  { key: "invoices",     label: "Invoices"     },
];

// ─── Toggle switch ─────────────────────────────────────────────────────────────
function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 cursor-pointer border-none bg-transparent p-0"
    >
      <div
        className="relative flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200"
        style={{
          background: checked
            ? "hsl(var(--primary))"
            : "color-mix(in srgb, var(--muted-foreground) 35%, transparent)",
        }}
      >
        <div
          className="absolute h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200"
          style={{ transform: checked ? "translateX(18px)" : "translateX(2px)" }}
        />
      </div>
      {label && (
        <span className="text-sm text-foreground select-none">{label}</span>
      )}
    </button>
  );
}

// ─── Shared quote footer ───────────────────────────────────────────────────────
function QuoteFooter({ onBack, onNext, nextLabel, isFirst, isLast }) {
  return (
    <div className="shrink-0 border-t border-border bg-card px-5 py-3 flex items-center justify-between">
      <button
        type="button"
        onClick={onBack}
        disabled={isFirst}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
      >
        <ArrowLeft size={16} />
      </button>

      <span className="text-xs text-muted-foreground">
        Fields marked <span className="text-destructive font-bold">*</span> are required
      </span>

      <button
        type="button"
        onClick={onNext}
        className="inline-flex items-center gap-2 h-9 px-4 rounded-lg text-sm font-medium cursor-pointer hover:opacity-90 active:opacity-80 transition-opacity border-none"
        style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}
      >
        {isLast ? "Submit Quote" : nextLabel}
        <ArrowRight size={15} />
      </button>
    </div>
  );
}

// ─── PELSURE DESIGN SYSTEM SELECT (SOLID CARD ELEVATION & ANIMATION) ─────────
function DesignSystemSelect({
  value,
  onChange,
  options = [],
  placeholder = "Select...",
  className = "",
  size = "md",
  dropdownClassName = "",
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selectedOption = safeOptions.find((opt) => opt && String(opt.value) === String(value));

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 text-foreground transition-all cursor-pointer select-none outline-none focus:border-primary ${
          open ? "border-primary ring-1 ring-primary/30 shadow-xs" : "hover:border-border/80"
        } ${size === "sm" ? "h-7.5 text-xs py-1" : "h-9 text-xs py-2"}`}
      >
        <div className="flex items-center gap-2 truncate text-left">
          {selectedOption?.icon && <span className="shrink-0">{selectedOption.icon}</span>}
          <span className="truncate font-medium">
            {selectedOption ? selectedOption.label : <span className="text-muted-foreground">{placeholder}</span>}
          </span>
        </div>
        <CaretDown
          size={13}
          weight="bold"
          className={`text-muted-foreground shrink-0 transition-transform duration-200 ${
            open ? "rotate-180 text-primary" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute left-0 right-0 top-full mt-1.5 z-[100] rounded-xl border border-border bg-card p-1.5 shadow-2xl space-y-0.5 max-h-60 overflow-y-auto animate-in fade-in-50 zoom-in-95 duration-150 ${dropdownClassName}`}
          style={{ backgroundColor: "hsl(var(--card))" }}
        >
          {safeOptions.map((opt, idx) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <div
                key={`${opt.value}-${idx}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-xs cursor-pointer select-none transition-colors ${
                  isSelected
                    ? "bg-primary/15 text-primary font-bold"
                    : "text-foreground hover:bg-muted/60"
                }`}
              >
                <div className="flex items-center gap-2.5 truncate text-left">
                  {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                  <div className="flex flex-col gap-0.5 truncate">
                    <span className="truncate">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="text-[10px] text-muted-foreground font-normal truncate">
                        {opt.sublabel}
                      </span>
                    )}
                  </div>
                </div>
                {isSelected && <Check size={13} weight="bold" className="text-primary shrink-0" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getPolicyIcon(policyType = "") {
  const t = String(policyType).toLowerCase();
  if (t.includes("motor") || t.includes("auto") || t.includes("car") || t.includes("vehicle")) {
    return <Car size={16} className="text-sky-400" />;
  }
  if (t.includes("dwelling") || t.includes("fire") || t.includes("property") || t.includes("home") || t.includes("house")) {
    return <House size={16} className="text-amber-400" />;
  }
  if (t.includes("commercial") || t.includes("business") || t.includes("liability") || t.includes("corporate")) {
    return <Buildings size={16} className="text-purple-400" />;
  }
  if (t.includes("health") || t.includes("medical") || t.includes("life") || t.includes("accident") || t.includes("pa")) {
    return <Heartbeat size={16} className="text-rose-400" />;
  }
  return <ShieldCheck size={16} className="text-emerald-400" />;
}

function formatReadableNotes(rawNotes) {
  if (!rawNotes) return "";
  let text = String(rawNotes).trim();
  
  if (text.includes("Extras: {") || text.includes("Extras:{") || text.includes("| Extras:")) {
    text = text.replace(/\|\s*Extras:\s*(\{.*?\})/g, (_, jsonStr) => {
      try {
        const parsed = JSON.parse(jsonStr);
        const lines = Object.entries(parsed).map(([k, v]) => `• ${k}: ${v}`).join("\n");
        return `\n\n════ Legacy Custom Attributes ════\n${lines}\n══════════════════════════════════`;
      } catch {
        return "";
      }
    });
  }
  return text;
}

function formatShortDate(val) {
  return formatDateHuman(val);
}

// ─── 1. CLIENT OVERVIEW COMMAND CENTER (CALM & ERGONOMIC UX) ──────────────────
function ClientOverviewTab({
  client,
  policies = [],
  claims = [],
  transactions = [],
  activity = [],
  settings = {},
  symbol = "$",
  fmt = (v) => `$${v}`,
  onStartQuote,
  onAddPolicy,
  onSelectPolicy,
  onSelectClient,
  onPrintPolicy,
  onNavigateTab,
  onUpdateClient,
  onReactivate,
}) {
  const [notesText, setNotesText] = useState(() => formatReadableNotes(client?.notes || client?.underwritingNotes || client?.internalNotes || ""));
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [copiedPolicyNo, setCopiedPolicyNo] = useState(null);

  const followups = useAppStore((s) => s.followups ?? []);
  const addFollowup = useAppStore((s) => s.addFollowup);
  const updateFollowup = useAppStore((s) => s.updateFollowup);

  const [newFollowupTitle, setNewFollowupTitle] = useState("");
  const [newFollowupDate, setNewFollowupDate] = useState("");
  const [isAddingFollowup, setIsAddingFollowup] = useState(false);

  useEffect(() => {
    const formatted = formatReadableNotes(client?.notes || client?.underwritingNotes || client?.internalNotes || "");
    setNotesText((prev) => (prev === formatted ? prev : formatted));
  }, [client?.id, client?.notes, client?.underwritingNotes, client?.internalNotes]);

  const clientPolicies = useMemo(() => {
    return Array.isArray(policies)
      ? policies.filter((p) => p && p.clientId === client?.id)
      : [];
  }, [policies, client?.id]);

  const activePolicies = useMemo(() => {
    return clientPolicies.filter((p) => (p.status || "Active").toLowerCase() === "active");
  }, [clientPolicies]);

  const clientClaims = useMemo(() => {
    return Array.isArray(claims)
      ? claims.filter((c) => c && c.clientId === client?.id)
      : [];
  }, [claims, client?.id]);

  const openClaims = useMemo(() => {
    return clientClaims.filter((c) => {
      const s = (c.status || "Under Review").toLowerCase();
      return s !== "settled" && s !== "closed" && s !== "rejected" && s !== "repudiated";
    });
  }, [clientClaims]);

  const clientFollowups = useMemo(() => {
    return (followups || []).filter((f) => String(f.clientId) === String(client?.id));
  }, [followups, client?.id]);

  // Financial calculations
  const totalActivePremium = useMemo(() => {
    return activePolicies.reduce((sum, p) => sum + Number(p.premium ?? p.annualPremium ?? 0), 0);
  }, [activePolicies]);

  const now = new Date();
  const policyRenewals = useMemo(() => {
    return clientPolicies.map((p) => {
      if (!p.expiryDate) return { ...p, daysRemaining: 999 };
      const exp = new Date(p.expiryDate);
      const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return { ...p, daysRemaining: diffDays };
    }).sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [clientPolicies]);

  const urgentRenewal = policyRenewals.find(
    (p) => p.daysRemaining >= 0 && p.daysRemaining <= 60 && (p.status || "Active").toLowerCase() === "active"
  );

  const handleCopyPolicyNo = (policyNo, e) => {
    e?.stopPropagation();
    if (!policyNo) return;
    navigator.clipboard?.writeText(policyNo);
    setCopiedPolicyNo(policyNo);
    setTimeout(() => setCopiedPolicyNo(null), 2000);
  };

  const handleSaveNotes = async () => {
    if (!client?.id) return;
    setIsSavingNotes(true);
    try {
      if (typeof onUpdateClient === "function") {
        await onUpdateClient(client.id, { notes: notesText, underwritingNotes: notesText });
      }
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2000);
    } catch (err) {
      console.error("[ClientOverviewTab] Failed to save notes", err);
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleCreateFollowup = async (e) => {
    e.preventDefault();
    if (!newFollowupTitle.trim() || !client?.id) return;
    setIsAddingFollowup(true);
    try {
      if (typeof addFollowup === "function") {
        const d = new Date();
        const todayYmd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const cleanFollowupDate = extractYmd(newFollowupDate);
        const resolvedDueDate = (cleanFollowupDate && cleanFollowupDate >= todayYmd)
          ? cleanFollowupDate
          : new Date(Date.now() + 86400000 * 3).toISOString().split("T")[0];

        await addFollowup({
          title: newFollowupTitle.trim(),
          clientId: client.id,
          clientName: getDisplayName(client),
          dueDate: resolvedDueDate,
          priority: "Medium",
          status: "Pending",
          type: "Client Review",
        });
        setNewFollowupTitle("");
        setNewFollowupDate("");
      }
    } catch (err) {
      console.error("[ClientOverviewTab] Failed to create followup", err);
    } finally {
      setIsAddingFollowup(false);
    }
  };

  const handleToggleFollowup = async (item) => {
    if (!item?.id) return;
    const nextStatus = item.status === "Done" ? "Pending" : "Done";
    try {
      if (typeof updateFollowup === "function") {
        await updateFollowup({ ...item, status: nextStatus });
      }
    } catch (err) {
      console.error("[ClientOverviewTab] Failed to update followup", err);
    }
  };

  const cleanPhone = (client?.phone || client?.mobile || "").replace(/[^0-9+]/g, "");
  const clientName = getDisplayName(client);
  const agencyName = settings?.agencyName || settings?.brokerName || "PelSure";
  const isArchived = client?.status === "Archived";

  const handleLaunchWhatsApp = (customMsg) => {
    if (!cleanPhone) {
      showToast("No valid phone number found for this client.", "warning");
      return;
    }
    const defaultMsg = `Dear ${clientName},\n\nThis is ${agencyName}. I am reviewing your active insurance portfolio (${activePolicies.length} active coverage${activePolicies.length === 1 ? "" : "s"}).\n\nTotal Annual Protection: ${fmt(totalActivePremium)}/yr.\n\nPlease feel free to reply if you require any assistance, endorsements, or claim advice.\n\nBest regards,\n${agencyName}`;
    const textToSend = customMsg || defaultMsg;
    const url = `https://wa.me/${cleanPhone.replace("+", "")}?text=${encodeURIComponent(textToSend)}`;
    openExternalUrl(url);
  };

  const handleExportStatement = () => {
    if (clientPolicies.length === 0) {
      showToast("No policies to export for this client.", "info");
      return;
    }
    const primaryPolicy = activePolicies[0] || clientPolicies[0];
    const html = generatePolicySummaryHtml(primaryPolicy, client, settings, transactions);
    openPrintDocument(html, `Statement_${clientName.replace(/\s+/g, "_")}.pdf`);
  };

  return (
    <div className="flex min-h-full flex-col bg-background p-5 lg:p-6 space-y-5 portfolio-summary-view">
      
      {/* ── 1. CLEAN TOP ACTION BAR ──────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 pb-1">
        <div>
          <h2 className="text-lg font-bold text-foreground tracking-tight">Portfolio Summary</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {activePolicies.length} active coverage{activePolicies.length === 1 ? "" : "s"} in-force
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isArchived ? (
            <button
              type="button"
              onClick={onReactivate}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer border-none"
            >
              <Lightning size={14} weight="fill" /> Reactivate
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartQuote}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-sm transition-all cursor-pointer border-none"
            >
              <Lightning size={14} weight="fill" /> New Quote
            </button>
          )}

          {cleanPhone && (
            <button
              type="button"
              onClick={() => handleLaunchWhatsApp()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-emerald-500 text-xs font-medium transition-colors cursor-pointer"
              title="Send WhatsApp Message"
            >
              <WhatsappLogo size={15} weight="fill" /> WhatsApp
            </button>
          )}

          <button
            type="button"
            onClick={handleExportStatement}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-medium transition-colors cursor-pointer"
            title="Export Statement"
          >
            <Printer size={15} /> Statement
          </button>
        </div>
      </div>

      {/* ── 2. UNIFIED KPI STRIP WITH BALANCED BOLD TYPOGRAPHY ───────────── */}
      <div className="rounded-xl border border-border bg-card shadow-sm shrink-0 p-4 lg:p-5 grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border gap-4 md:gap-0">
        
        {/* Metric 1: In-Force Premium */}
        <div className="md:px-5 first:pl-0 space-y-1">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">In-Force Premium</span>
          <p className="text-2xl font-bold text-foreground tracking-tight">
            {fmt(totalActivePremium)}
          </p>
          <div className="pt-0.5">
            <span className="text-xs font-medium text-muted-foreground/90 font-mono">
              ~{fmt(totalActivePremium > 0 ? Math.round(totalActivePremium / 12) : 0)}/mo
            </span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="md:px-5 pt-3 md:pt-0 space-y-1">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Active Coverages</span>
          <p className="text-2xl font-bold text-foreground tracking-tight">{activePolicies.length}</p>
          <p className="text-xs text-muted-foreground pt-0.5 font-medium">
            {clientPolicies.length} total lifetime
          </p>
        </div>

        {/* Metric 3 */}
        <div className="md:px-5 pt-3 md:pt-0 space-y-1">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Claims & Risk</span>
          <p className="text-2xl font-bold tracking-tight">
            {openClaims.length > 0 ? (
              <span className="text-amber-500">{openClaims.length} Open</span>
            ) : (
              <span className="text-emerald-500">Clean</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground pt-0.5 font-medium">
            {clientClaims.length === 0 ? "Zero claims on record" : `${clientClaims.length} recorded claims`}
          </p>
        </div>

        {/* Metric 4 */}
        <div className="md:px-5 last:pr-0 pt-3 md:pt-0 space-y-1">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Renewal Watch</span>
          <p className="text-2xl font-bold text-foreground tracking-tight">
            {urgentRenewal ? `${urgentRenewal.daysRemaining}d` : "Active"}
          </p>
          <p className="text-xs text-muted-foreground truncate pt-0.5 font-medium">
            {urgentRenewal ? `Due ${formatShortDate(urgentRenewal.expiryDate)}` : "All coverages current"}
          </p>
        </div>

      </div>

      {/* ── 3. COMPACT RENEWAL ALERT (ONLY IF APPROACHING EXPIRY) ──────────── */}
      {urgentRenewal && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock size={16} className="text-amber-500 shrink-0" weight="bold" />
            <span className="truncate text-foreground font-medium text-xs">
              <strong className="text-amber-500 font-semibold">{urgentRenewal.policyType}</strong> ({urgentRenewal.policyNumber || urgentRenewal.policyNo}) with {urgentRenewal.carrier} expires in <strong>{urgentRenewal.daysRemaining} days</strong> ({formatShortDate(urgentRenewal.expiryDate)})
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {cleanPhone && (
              <button
                type="button"
                onClick={() => handleLaunchWhatsApp(
                  `Hi ${clientName}, friendly reminder that your ${urgentRenewal.policyType} policy (${urgentRenewal.policyNumber || urgentRenewal.policyNo}) with ${urgentRenewal.carrier} is due for renewal on ${formatShortDate(urgentRenewal.expiryDate)} (${urgentRenewal.daysRemaining} days left). Annual Premium: ${fmt(urgentRenewal.premium ?? 0)}.\n\nBest regards,\n${agencyName}`
                )}
                className="h-7 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors cursor-pointer border-none flex items-center gap-1.5"
              >
                <WhatsappLogo size={13} weight="fill" /> WhatsApp Notice
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectPolicy(urgentRenewal)}
              className="h-7 px-3 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs font-medium transition-colors cursor-pointer"
            >
              View
            </button>
          </div>
        </div>
      )}

      {/* ── 4. POLICIES LEDGER TABLE (CLEAR & HIGH LEGIBILITY) ─────────────── */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm shrink-0">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-foreground">Active Policy Schedule</h3>
          <button
            type="button"
            onClick={onAddPolicy}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-md border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
          >
            <Plus size={13} /> Add Policy
          </button>
        </div>

        {clientPolicies.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No policies bound yet. Click <button type="button" onClick={onStartQuote} className="text-primary hover:underline font-medium border-none bg-transparent p-0 cursor-pointer">New Quote</button> to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/20 text-muted-foreground">
                  <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Policy No.</th>
                  <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Line of Business</th>
                  <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Carrier</th>
                  <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Status</th>
                  <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Period</th>
                  <th className="px-5 py-3 text-right font-semibold uppercase tracking-wider text-[11px]">Premium &amp; Billing</th>
                  <th className="px-5 py-3 text-right font-semibold uppercase tracking-wider text-[11px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {clientPolicies.map((p) => {
                  const policyNo = p.policyNumber || p.policyNo || "—";
                  const isActive = (p.status || "Active").toLowerCase() === "active";

                  return (
                    <tr
                      key={p.id}
                      onClick={() => onSelectPolicy(p)}
                      className="hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-primary text-sm">
                        <div className="flex items-center gap-2">
                          <span>{policyNo}</span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyPolicyNo(policyNo, e)}
                            className="text-muted-foreground hover:text-foreground border-none bg-transparent p-0 cursor-pointer"
                            title="Copy Policy No"
                          >
                            {copiedPolicyNo === policyNo ? <Check size={13} className="text-emerald-500 font-bold" /> : <Copy size={13} />}
                          </button>
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5 font-medium text-foreground text-sm capitalize">
                          {getPolicyIcon(p.policyType)}
                          <span>{p.policyType || "General"} Insurance</span>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-sm text-foreground/80">
                        {p.carrier || p.insurer || "Carrier"}
                      </td>

                      <td className="px-5 py-3.5">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          isActive
                            ? "bg-emerald-500/10 text-emerald-500"
                            : p.status === "Expired"
                            ? "bg-amber-500/10 text-amber-500"
                            : "bg-muted text-muted-foreground"
                        }`}>
                          {p.status || "Active"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-muted-foreground font-mono text-xs">
                        {formatShortDate(p.effectiveDate)} → {formatShortDate(p.expiryDate)}
                      </td>

                      <td className="px-5 py-3.5 text-right font-bold text-foreground text-sm tabular-nums">
                        <div>{fmt(p.premium ?? p.annualPremium ?? 0)}</div>
                        {(() => {
                          const plan = String(p.paymentPlan || p.payment_plan || (p.data && typeof p.data === "object" ? p.data.paymentPlan : "") || "").toUpperCase();
                          const isFinanced = plan && plan !== "LUMP_SUM" && plan !== "ANNUAL" && !plan.includes("LUMP");
                          const terms = p.paymentTerms || p.payment_terms || (p.data && typeof p.data === "object" ? p.data.paymentTerms : "");
                          if (isFinanced) {
                            const instAmt = Number(p.inceptionAmount || p.inception_amount || (p.data && typeof p.data === "object" ? p.data.inceptionAmount : 0) || 0);
                            const count = plan.includes("12") ? 12 : plan.includes("10") ? 10 : plan.includes("QUARTER") ? 4 : plan.includes("SEMI") ? 2 : 1;
                            const perMonth = instAmt > 0 ? instAmt : Math.round(((p.totalDue || p.premium || 0) / count) * 100) / 100;
                            return (
                              <div className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">
                                <span>{terms || `${count}-Pay Monthly`}</span>
                                {perMonth > 0 && <span>· {fmt(perMonth)}/mo</span>}
                              </div>
                            );
                          }
                          return (
                            <span className="text-[10px] text-muted-foreground block font-normal">Annual</span>
                          );
                        })()}
                      </td>

                      <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPrintPolicy(p)}
                            className="h-7 w-7 rounded-md border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors"
                            title="Print Schedule"
                          >
                            <Printer size={13} />
                          </button>
                          {cleanPhone && (
                            <button
                              type="button"
                              onClick={() => handleLaunchWhatsApp(
                                `Hi ${clientName}, here are the details of your ${p.policyType || "insurance"} policy (${policyNo}):\n\nCarrier: ${p.carrier || "Carrier"}\nAnnual Premium: ${fmt(p.premium ?? 0)}\nExpiry Date: ${formatShortDate(p.expiryDate)}\n\nBest regards,\n${agencyName}`
                              )}
                              className="h-7 w-7 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 flex items-center justify-center cursor-pointer transition-colors"
                              title="WhatsApp"
                            >
                              <WhatsappLogo size={13} weight="fill" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 4.5 HOUSEHOLD & CONNECTED ACCOUNTS ──────────────────────────── */}
      <ClientRelationshipsCard
        client={client}
        policies={policies}
        fmt={fmt}
        onSelectClient={onSelectClient}
      />

      {/* ── 5. TWO-COLUMN BALANCED BOTTOM SECTION ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 shrink-0">
        
        {/* Left Column: Recent Activity & Claims */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Recent Activity & Claims</h3>
            <button
              type="button"
              onClick={() => onNavigateTab("activity")}
              className="text-xs text-primary hover:underline font-semibold border-none bg-transparent p-0 cursor-pointer"
            >
              Full Log →
            </button>
          </div>

          <div className="space-y-2.5 max-h-52 overflow-y-auto">
            {activity.length === 0 && clientClaims.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-4 text-center">No recent activity on record.</p>
            ) : (
              <>
                {clientClaims.map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-background border border-border/60 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-foreground text-xs">{c.claimNumber || "Claim"}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 font-semibold">
                          {c.status || "Under Review"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{c.description || "Claim incident"}</p>
                    </div>
                    <span className="font-bold text-foreground text-sm tabular-nums">{fmt(c.claimAmount ?? c.amount ?? 0)}</span>
                  </div>
                ))}
                {activity.slice(0, 4).map((act, idx) => (
                  <div key={act.id || idx} className="flex items-center justify-between p-2.5 rounded-lg bg-background border border-border/40 text-xs">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                      <span className="text-foreground font-medium truncate text-xs">{act.title || act.event || "Event"}</span>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0 font-mono">
                      {act.timestamp ? formatShortDate(act.timestamp) : "—"}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Right Column: Broker Scratchpad & Tasks */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Broker Notes & Tasks</h3>
            {notesSaved && (
              <span className="text-xs text-emerald-500 font-semibold flex items-center gap-1">
                <Check size={13} weight="bold" /> Saved
              </span>
            )}
          </div>

          <textarea
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder="Underwriting remarks, client preferences, renewal notes..."
            rows={7}
            className="w-full rounded-xl border border-border bg-background p-3.5 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary resize-y min-h-[160px] leading-relaxed"
          />

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
            {/* Quick add task */}
            <form onSubmit={handleCreateFollowup} className="flex-1 flex items-center gap-2">
              <input
                type="text"
                value={newFollowupTitle}
                onChange={(e) => setNewFollowupTitle(e.target.value)}
                placeholder="+ Add follow-up task..."
                className="flex-1 h-8 rounded-lg border border-border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button
                type="submit"
                disabled={!newFollowupTitle.trim()}
                className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold border-none cursor-pointer disabled:opacity-30 transition-opacity"
              >
                Add
              </button>
            </form>

            <button
              type="button"
              onClick={handleSaveNotes}
              disabled={isSavingNotes}
              className="h-8 px-3.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold border border-border cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
            >
              {isSavingNotes ? "Saving..." : "Save Notes"}
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}

// ─── 2. CLIENT DETAILS & PROFILE SPECS TAB (FULL-WIDTH, DESIGN SYSTEM SELECT & CUSTOM ATTRIBUTES) ───────
function ClientDetailsTab({ client, policies = [], settings, onUpdateClient }) {
  const isCorporate = isCommercialClientRecord(client);
  const quoteDraftsStore = useAppStore((s) => s.quoteDrafts ?? []);

  // Linked policies for this client
  const clientPolicies = useMemo(() => {
    if (!client?.id) return [];
    const cIdStr = String(client.id);
    return (policies || []).filter((p) => p && String(p.clientId) === cIdStr);
  }, [policies, client?.id]);

  // Bound in-force policies
  const hasBoundPolicies = useMemo(() => {
    return clientPolicies.some((p) => {
      const st = String(p?.status || "").toLowerCase();
      return st === "active" || st === "bound" || st === "in force" || st === "in-force";
    });
  }, [clientPolicies]);

  // Any policies on record
  const hasAnyPolicies = clientPolicies.length > 0;

  // Linked quotes for this client
  const hasQuotes = useMemo(() => {
    if (!client?.id) return false;
    const cIdStr = String(client.id);
    return (quoteDraftsStore || []).some((q) => q && String(q.clientId) === cIdStr);
  }, [quoteDraftsStore, client?.id]);

  // Sealed locks
  const isJurisdictionLocked = hasAnyPolicies || hasQuotes;
  const isIdentityLocked = hasBoundPolicies;

  const boundPoliciesCount = useMemo(() => {
    return clientPolicies.filter((p) => {
      const st = String(p?.status || "").toLowerCase();
      return st === "active" || st === "bound" || st === "in force" || st === "in-force";
    }).length;
  }, [clientPolicies]);

  // Confirmation modal state for safe unlocked edits
  const [confirmModal, setConfirmModal] = useState(null);
  const [isNameUnlocked, setIsNameUnlocked] = useState(false);

  const handleRequestNameUnlock = () => {
    setConfirmModal({
      title: "Amend Registered Legal Name?",
      description: `Warning: This client currently has ${boundPoliciesCount} active in-force policy contract(s) issued under "${formData.name}". Modifying the registered legal name without an underwriter endorsement (MTA) creates legal discrepancies on policy schedules, certificates, and tax invoices. Are you sure you want to unlock and amend?`,
      confirmLabel: "Unlock for Amendment",
      onConfirm: () => {
        setIsNameUnlocked(true);
        setConfirmModal(null);
      },
    });
  };

  // Region preset detection
  const detectedRegionCode = useMemo(() => {
    if (client?.countryCode && REGION_PRESETS[client.countryCode]) return client.countryCode;
    if (client?.region && REGION_PRESETS[client.region]) return client.region;
    const country = (client?.country || "").toLowerCase();
    if (country.includes("emirates") || country.includes("uae") || country.includes("dubai")) return "UAE";
    if (country.includes("malaysia")) return "MY";
    if (country.includes("singapore")) return "SG";
    if (country.includes("india")) return "IN";
    if (country.includes("united states") || country.includes("usa")) return "US";
    if (country.includes("united kingdom") || country.includes("uk")) return "UK";
    if (country.includes("philippines")) return "PH";
    if (country.includes("australia")) return "AU";
    if (country.includes("canada")) return "CA";
    return settings?.generalSettings?.regionCode || settings?.regionCode || "MY";
  }, [client, settings]);

  const [selectedRegion, setSelectedRegion] = useState(detectedRegionCode);

  useEffect(() => {
    if (detectedRegionCode) {
      setSelectedRegion(detectedRegionCode);
    }
  }, [detectedRegionCode]);

  const preset = useMemo(() => {
    return REGION_PRESETS[selectedRegion] || REGION_PRESETS.MY || REGION_PRESETS.GLOBAL;
  }, [selectedRegion]);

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

  const cleanIsoDate = (val) => {
    if (!val) return "";
    const s = String(val).trim();
    const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const slashMatch = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (slashMatch) return `${slashMatch[3]}-${slashMatch[2].padStart(2, "0")}-${slashMatch[1].padStart(2, "0")}`;
    return s.split("T")[0];
  };

  const normalizeClientType = (type, isCorp) => {
    const raw = String(type || "").trim().toLowerCase();
    if (raw === "personal" || raw === "individual") return "Individual";
    if (raw === "commercial" || raw === "corporate") return "Commercial";
    if (raw === "sme") return "SME";
    if (raw === "fleet") return "Fleet";
    return isCorp ? "Commercial" : "Individual";
  };

  const [formData, setFormData] = useState({
    name: client?.name || client?.displayName || client?.fullName || client?.businessName || "",
    clientType: normalizeClientType(client?.clientType || client?.type, isCorporate),
    status: client?.status || "Active",
    isVip: Boolean(client?.isVip ?? client?.vip ?? false),
    countryCode: detectedRegionCode,

    businessName: client?.name || client?.businessName || client?.registeredName || "",
    registeredName: client?.registeredName || client?.businessName || client?.name || "",
    registrationNumber: client?.registrationNumber || client?.idNumber || client?.ssmNo || client?.crNo || client?.tradeLicenseNo || client?.uen || client?.ein || client?.cin || "",
    taxId: isCorporate
      ? (client?.sstRegNo || (client?.taxId && client?.taxId !== client?.registrationNumber ? client?.taxId : "") || client?.tinNumber || client?.vatNo || client?.gstin || client?.trn || client?.vatRegNo || "")
      : (client?.taxId || client?.tinNumber || client?.vatNo || client?.gstin || client?.trn || client?.sstRegNo || client?.vatRegNo || ""),
    industry: client?.industry || "",
    businessType: client?.businessType || preset?.entityTypes?.[0] || "Private Limited",
    incorporationDate: cleanIsoDate(client?.incorporationDate || client?.dateOfBirth || client?.dob),
    contactPerson: client?.contactPerson || "",
    designation: client?.designation || "",

    idType: client?.idType || preset?.idTypes?.personal?.[0] || "National ID",
    idNumber: client?.idNumber || client?.nric || client?.passport || client?.emiratesId || client?.aadhaar || client?.ssn || "",
    dateOfBirth: cleanIsoDate(client?.dateOfBirth || client?.dob),
    gender: client?.gender || "",
    nationality: client?.nationality || "",
    occupation: client?.occupation || "",

    phone: (client?.phone || client?.mobile || "").replace(/^['"\s]+/, ""),
    whatsapp: (client?.whatsapp || "").replace(/^['"\s]+/, ""),
    email: client?.email || "",
    altEmail: client?.altEmail || "",

    addressLine1: client?.addressLine1 || client?.address || "",
    addressLine2: client?.addressLine2 || "",
    city: client?.city || "",
    stateProvince: client?.stateProvince || client?.state || "",
    postalCode: client?.postalCode || "",
    country: client?.country || preset?.name || "Malaysia",

    producer: client?.producer || settings?.brokerName || "Principal Broker",
    preferredInsurer: client?.preferredInsurer || client?.preferredCarrier || client?.insurer || "",
    currentInsurer: client?.currentInsurer || "",
    notes: formatReadableNotes(client?.notes || client?.internalNotes || ""),
  });

  const standardKeys = useMemo(() => new Set([
    "name", "fullname", "fullnamecompanyname", "companyname", "email", "emailaddress", "phone", "phonenumber", "clienttype", "type", "idnumber", "nric", "ssm", "nricssmregno",
    "dob", "gender", "address", "city", "state", "postalcode", "country", "occupation", "industryoccupation",
    "designation", "taxid", "taxidsstregno", "status", "notes", "internalnotes", "clientnumber", "sourcerecordid",
    "preferredinsurer", "currentinsurer", "insurer"
  ]), []);

  // Custom attributes key-value state
  const [customAttributes, setCustomAttributes] = useState(() => {
    const raw = client?.customFields || client?.extras;
    const stdSet = new Set([
      "name", "fullname", "fullnamecompanyname", "companyname", "email", "emailaddress", "phone", "phonenumber", "clienttype", "type", "idnumber", "nric", "ssm", "nricssmregno",
      "dob", "gender", "address", "city", "state", "postalcode", "country", "occupation", "industryoccupation",
      "designation", "taxid", "taxidsstregno", "status", "notes", "internalnotes", "clientnumber", "sourcerecordid"
    ]);
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return Object.entries(raw)
        .filter(([k]) => !stdSet.has(k.toLowerCase().replace(/[^a-z0-9]/g, "")))
        .map(([key, value]) => ({ key, value: String(value ?? "") }));
    }
    if (Array.isArray(raw)) {
      return raw
        .filter((item) => {
          const k = typeof item === "object" ? (item.key || item.label || "") : "";
          return !stdSet.has(k.toLowerCase().replace(/[^a-z0-9]/g, ""));
        })
        .map((item) =>
          typeof item === "object"
            ? { key: item.key || item.label || "Attribute", value: String(item.value ?? "") }
            : { key: "Attribute", value: String(item ?? "") }
        );
    }
    return [];
  });

  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync state whenever client or detected region updates
  useEffect(() => {
    if (!client) return;
    const corp = isCommercialClientRecord(client);
    const region = detectedRegionCode;
    const curPreset = REGION_PRESETS[region] || REGION_PRESETS.MY;

    setFormData({
      name: client?.name || client?.displayName || client?.fullName || client?.businessName || "",
      clientType: normalizeClientType(client?.clientType || client?.type, corp),
      status: client?.status || "Active",
      isVip: Boolean(client?.isVip ?? client?.vip ?? false),
      countryCode: region,

      businessName: client?.name || client?.businessName || client?.registeredName || "",
      registeredName: client?.registeredName || client?.businessName || client?.name || "",
      registrationNumber: client?.registrationNumber || client?.idNumber || client?.ssmNo || client?.crNo || client?.tradeLicenseNo || client?.uen || client?.ein || client?.cin || "",
      taxId: corp
        ? (client?.sstRegNo || (client?.taxId && client?.taxId !== client?.registrationNumber ? client?.taxId : "") || client?.tinNumber || client?.vatNo || client?.gstin || client?.trn || client?.vatRegNo || "")
        : (client?.taxId || client?.tinNumber || client?.vatNo || client?.gstin || client?.trn || client?.sstRegNo || client?.vatRegNo || ""),
      industry: client?.industry || "",
      businessType: client?.businessType || curPreset?.entityTypes?.[0] || "Private Limited",
      incorporationDate: cleanIsoDate(client?.incorporationDate || client?.dateOfBirth || client?.dob),
      contactPerson: client?.contactPerson || "",
      designation: client?.designation || "",

      idType: client?.idType || curPreset?.idTypes?.personal?.[0] || "National ID",
      idNumber: client?.idNumber || client?.nric || client?.passport || client?.emiratesId || client?.aadhaar || client?.ssn || "",
      dateOfBirth: cleanIsoDate(client?.dateOfBirth || client?.dob),
      gender: client?.gender || "",
      maritalStatus: client?.maritalStatus || "",
      cpfEpfNo: client?.cpfEpfNo || "",
      nationality: client?.nationality || "",
      occupation: client?.occupation || "",

      phone: (client?.phone || client?.mobile || "").replace(/^['"\s]+/, ""),
      whatsapp: (client?.whatsapp || "").replace(/^['"\s]+/, ""),
      email: client?.email || "",
      altEmail: client?.altEmail || client?.alternateEmail || "",
      altPhone: (client?.altPhone || client?.alternatePhone || "").replace(/^['"\s]+/, ""),

      addressLine1: client?.addressLine1 || client?.address || "",
      addressLine2: client?.addressLine2 || "",
      city: client?.city || "",
      stateProvince: client?.stateProvince || client?.state || "",
      postalCode: client?.postalCode || "",
      country: client?.country || curPreset?.name || "Malaysia",

      annualTurnover: client?.annualTurnover ?? client?.turnover ?? "",
      numEmployees: client?.numEmployees ?? client?.employees ?? "",
      income: client?.income ?? "",
      incomeSource: client?.incomeSource || "",
      preferredContact: client?.preferredContact || client?.preferredContactMethod || "Phone",
      website: client?.website || "",
      referredBy: client?.referredBy || "",
      tags: Array.isArray(client?.tags) ? client.tags.join(", ") : (client?.tags || ""),

      producer: client?.producer || settings?.brokerName || "Principal Broker",
      preferredInsurer: (client?.preferredInsurer || client?.preferredCarrier || (client?.insurer && client?.insurer !== client?.latestInsurer ? client?.insurer : "") || client?.insurer || "").trim(),
      currentInsurer: (client?.currentInsurer || client?.priorInsurer || "").trim(),
      notes: formatReadableNotes(client?.notes || client?.internalNotes || ""),
    });

    const raw = client?.customFields || client?.extras;
    const stdSet = new Set([
      "name", "fullname", "fullnamecompanyname", "companyname", "email", "emailaddress", "phone", "phonenumber", "clienttype", "type", "idnumber", "nric", "ssm", "nricssmregno",
      "dob", "gender", "address", "city", "state", "postalcode", "country", "occupation", "industryoccupation",
      "designation", "taxid", "taxidsstregno", "status", "notes", "internalnotes", "clientnumber", "sourcerecordid",
      "preferredinsurer", "currentinsurer", "insurer"
    ]);
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      setCustomAttributes(
        Object.entries(raw)
          .filter(([k]) => !stdSet.has(k.toLowerCase().replace(/[^a-z0-9]/g, "")))
          .map(([key, value]) => ({ key, value: String(value ?? "") }))
      );
    } else if (Array.isArray(raw)) {
      setCustomAttributes(
        raw
          .filter((item) => {
            const k = typeof item === "object" ? (item.key || item.label || "") : "";
            return !stdSet.has(k.toLowerCase().replace(/[^a-z0-9]/g, ""));
          })
          .map((item) =>
            typeof item === "object"
              ? { key: item.key || item.label || "Attribute", value: String(item.value ?? "") }
              : { key: "Attribute", value: String(item ?? "") }
          )
      );
    }
  }, [client, detectedRegionCode, settings]);

  const idSyncInfo = useMemo(() => {
    if (!formData.idNumber || formData.clientType === "commercial") return null;
    const extracted = extractIdentityMetadata(formData.idType, formData.idNumber, selectedRegion);
    if (!extracted) return null;

    const normDob = normalizeDateToYmd(formData.dateOfBirth);
    const hasDobMismatch = Boolean(extracted.dob && normDob && normDob !== extracted.dob);
    const isDobMissing = Boolean(extracted.dob && !normDob);

    const normGender = normalizeGender(formData.gender);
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
  }, [formData.idNumber, formData.idType, formData.dateOfBirth, formData.gender, selectedRegion, formData.clientType]);

  const [idError, setIdError] = useState(null);

  const handleChange = (field, value) => {
    if (field === "postalCode") {
      let masked = applyInputMask(value, "postcode", selectedRegion);
      const maxLen = getPostalCodeMaxLength(selectedRegion);
      if (masked.length > maxLen) masked = masked.slice(0, maxLen);
      const resolved = resolvePostalMetadata(masked, selectedRegion);
      setFormData((prev) => ({
        ...prev,
        postalCode: masked,
        city: resolved?.city && !prev.city ? resolved.city : prev.city,
        stateProvince: resolved?.state && !prev.stateProvince ? resolved.state : prev.stateProvince,
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleIdChange = (rawVal) => {
    const val = rawVal;
    handleChange("idNumber", val);
    const extracted = extractIdentityMetadata(formData.idType, val, selectedRegion);
    if (extracted) {
      if (!formData.dateOfBirth && extracted.dob) {
        handleChange("dateOfBirth", extracted.dob);
      }
      if (!formData.gender && extracted.gender) {
        handleChange("gender", extracted.gender);
      }
    }

    const checkRes = validateIdNumber(formData.idType, val, selectedRegion, false, formData.dateOfBirth, formData.gender);
    setIdError(!checkRes.valid ? checkRes.message : null);
  };

  const handleDobChange = (val) => {
    handleChange("dateOfBirth", val);
    if (formData.idNumber) {
      const checkRes = validateIdNumber(formData.idType, formData.idNumber, selectedRegion, false, val, formData.gender);
      setIdError(!checkRes.valid ? checkRes.message : null);
    }
  };

  const handleGenderChange = (val) => {
    handleChange("gender", val);
    if (formData.idNumber) {
      const checkRes = validateIdNumber(formData.idType, formData.idNumber, selectedRegion, false, formData.dateOfBirth, val);
      setIdError(!checkRes.valid ? checkRes.message : null);
    }
  };

  const handleRegionChange = (newRegion) => {
    if (newRegion === selectedRegion) return;
    if (isJurisdictionLocked) return;

    const targetPreset = REGION_PRESETS[newRegion] || REGION_PRESETS.MY;
    setConfirmModal({
      type: "region",
      pendingValue: newRegion,
      title: "Update Regulatory Jurisdiction?",
      message: `Changing regulatory region from ${preset.name} (${selectedRegion}) to ${targetPreset.name} (${newRegion}) will update statutory tax rates, currency references, and ID document validation. Are you sure you wish to switch jurisdiction?`,
    });
  };

  const handleClientTypeChange = (newType) => {
    if (newType === formData.clientType) return;
    if (isJurisdictionLocked) return;

    setConfirmModal({
      type: "clientType",
      pendingValue: newType,
      title: "Switch Entity Legal Classification?",
      message: `Switching entity classification to ${newType} will update client profile fields between Corporate specs (SSM / Tax ID) and Personal demographics (Date of Birth / Gender). Proceed with update?`,
    });
  };

  const handleConfirmModalProceed = () => {
    if (!confirmModal) return;
    if (confirmModal.type === "region") {
      const newRegion = confirmModal.pendingValue;
      setSelectedRegion(newRegion);
      const newPreset = REGION_PRESETS[newRegion] || REGION_PRESETS.MY;
      setFormData((prev) => ({
        ...prev,
        countryCode: newRegion,
        country: newPreset.name,
        businessType: newPreset.entityTypes?.[0] || prev.businessType,
        idType: newPreset.idTypes?.personal?.[0] || prev.idType,
      }));
    } else if (confirmModal.type === "clientType") {
      handleChange("clientType", confirmModal.pendingValue);
    }
    setConfirmModal(null);
  };

  const handleAddCustomAttribute = () => {
    setCustomAttributes((prev) => [...prev, { key: "", value: "" }]);
  };

  const handleUpdateCustomAttribute = (index, field, val) => {
    setCustomAttributes((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  const handleRemoveCustomAttribute = (index) => {
    setCustomAttributes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!client?.id) return;

    if (!isCommercial && formData.dateOfBirth) {
      const ymd = extractYmd(formData.dateOfBirth);
      if (!ymd || !isValidYmd(ymd)) {
        showToast("Please enter a valid date of birth (e.g. DD-MM-YYYY or YYYY-MM-DD)", "error");
        return;
      }
      const [y, m, d] = ymd.split("-").map(Number);
      const birthDate = new Date(y, m - 1, d);
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      if (birthDate > today) {
        showToast("Date of birth cannot be in the future", "error");
        return;
      }
      let age = today.getFullYear() - birthDate.getFullYear();
      const mDiff = today.getMonth() - birthDate.getMonth();
      if (mDiff < 0 || (mDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      if (age < minClientAge) {
        showToast(`Primary client must be at least ${minClientAge} years old to hold an insurance policy`, "error");
        return;
      }
      if (age > 120) {
        showToast("Please enter a valid date of birth (maximum 120 years)", "error");
        return;
      }
    }

    if (!isCommercial && formData.idNumber) {
      const idCheck = validateIdNumber(
        formData.idType,
        formData.idNumber,
        selectedRegion,
        false,
        formData.dateOfBirth,
        formData.gender
      );
      if (!idCheck.valid) {
        showToast(idCheck.message, "error");
        setIdError(idCheck.message);
        return;
      }
    }

    setSaving(true);
    try {
      // Build customFields map
      const customFieldsMap = {};
      customAttributes.forEach((attr) => {
        const k = (attr.key || "").trim();
        if (k) {
          customFieldsMap[k] = attr.value || "";
        }
      });

      const payload = {
        ...formData,
        fullName: formData.name,
        displayName: formData.name,
        businessName: isCommercial ? (formData.name || formData.businessName || "") : (formData.businessName || ""),
        companyName: isCommercial ? (formData.name || formData.businessName || "") : (formData.companyName || ""),
        registeredName: isCommercial ? (formData.name || formData.businessName || "") : (formData.registeredName || ""),
        registrationNumber: formData.registrationNumber || "",
        sstRegNo: isCommercial ? (formData.taxId || "") : (formData.sstRegNo || ""),
        taxId: isCommercial ? (formData.taxId || formData.registrationNumber || "") : (formData.taxId || ""),
        incorporationDate: isCommercial ? (formData.incorporationDate || formData.dateOfBirth || null) : (formData.incorporationDate || null),
        dob: (isCommercial ? (formData.dateOfBirth || formData.incorporationDate) : formData.dateOfBirth) || null,
        dateOfBirth: (isCommercial ? (formData.dateOfBirth || formData.incorporationDate) : formData.dateOfBirth) || null,
        designation: isCommercial ? (formData.designation || "") : (formData.occupation || ""),
        occupation: isCommercial ? (formData.designation || "") : (formData.occupation || ""),
        preferredInsurer: (formData.preferredInsurer || "").trim() || null,
        currentInsurer: (formData.currentInsurer || "").trim() || null,
        insurer: (formData.preferredInsurer || "").trim() || null,
        isVip: Boolean(formData.isVip),
        vip: Boolean(formData.isVip),
        address: formData.addressLine1 || "",
        addressLine1: formData.addressLine1 || "",
        addressLine2: formData.addressLine2 || "",
        state: formData.stateProvince || "",
        stateProvince: formData.stateProvince || "",
        postalCode: formData.postalCode || "",
        altEmail: formData.altEmail || "",
        alternateEmail: formData.altEmail || "",
        altPhone: formData.altPhone || "",
        alternatePhone: formData.altPhone || "",
        whatsapp: formData.whatsapp || "",
        notes: formData.notes || "",
        internalNotes: formData.notes || "",
        underwritingNotes: formData.notes || "",
        customFields: customFieldsMap,
      };

      if (typeof onUpdateClient === "function") {
        await onUpdateClient(client.id, payload);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      console.error("[ClientDetailsTab] Update failed", err);
    } finally {
      setSaving(false);
    }
  };

  const isCommercial =
    formData.clientType === "Commercial" ||
    formData.clientType === "SME" ||
    formData.clientType === "Fleet" ||
    formData.clientType === "Corporate";

  // Regional Tax Label
  const taxLabel = preset?.taxLabel ? `${preset.taxLabel} / Tax ID` : "Tax / VAT ID";

  // Regional Registration ID Label
  const regIdLabel = useMemo(() => {
    if (isCommercial) {
      if (selectedRegion === "MY") return "SSM Registration No.";
      if (selectedRegion === "SG") return "UEN (Unique Entity No.)";
      if (selectedRegion === "UAE") return "Trade License / CR No.";
      if (selectedRegion === "IN") return "CIN / Registration No.";
      if (selectedRegion === "US") return "EIN (Employer ID No.)";
      if (selectedRegion === "UK") return "Companies House No.";
      return "Business Registration No.";
    }
    return "National ID / NRIC / Passport";
  }, [isCommercial, selectedRegion]);

  const stateOptions = useMemo(() => {
    const list = [...(preset?.states || [])];
    if (formData.stateProvince && !list.includes(formData.stateProvince)) {
      list.unshift(formData.stateProvince);
    }
    return list;
  }, [preset?.states, formData.stateProvince]);

  return (
    <div className="flex min-h-full w-full flex-col bg-background p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5">
      
      {/* ── Top Header & Action Bar ── */}
      <div className="flex items-center justify-between border-b border-border pb-3.5 gap-3 w-full flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">Client Profile & Identity Dossier</h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
              {isCommercial ? <Buildings size={12} /> : <User size={12} />}
              {formData.clientType}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground border border-border/60">
              <Globe size={12} /> {preset.name} ({selectedRegion})
            </span>
            {formData.isVip && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-2xs">
                <Star size={12} weight="fill" className="text-amber-500" /> VIP
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Region-tailored KYC credentials, regulatory tax identifiers, and official communication channels.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {saved && (
            <span className="text-xs text-emerald-500 font-semibold flex items-center gap-1.5 animate-in fade-in duration-200">
              <CheckCircle size={15} weight="fill" /> Saved
            </span>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold shadow-sm hover:bg-primary/90 transition-all border-none cursor-pointer disabled:opacity-50"
          >
            <FloppyDisk size={15} weight="bold" />
            <span>{saving ? "Saving..." : "Save Profile Details"}</span>
          </button>
        </div>
      </div>

      {/* ── VIP Priority Account Banner / Quick Switch ── */}
      <div className="flex items-center justify-between p-3 sm:p-3.5 rounded-xl border border-border bg-card shadow-2xs gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors shrink-0 ${
            formData.isVip ? "bg-amber-500/20 text-amber-500 shadow-xs" : "bg-muted text-muted-foreground"
          }`}>
            <Star size={18} weight={formData.isVip ? "fill" : "bold"} />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-2">
              <span>VIP Priority Account</span>
              {formData.isVip && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shrink-0">
                  ACTIVE VIP
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground truncate hidden sm:block">
              Designates this client as a high-net-worth / VIP account across the Client Directory, CRM filters, and automated reporting.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleChange("isVip", !formData.isVip)}
          className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
            formData.isVip ? 'bg-amber-500' : 'bg-muted'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
              formData.isVip ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* ── In-Force Underwriting Integrity Protected Banner ── */}
      {hasBoundPolicies && (
        <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-xs shadow-2xs gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <ShieldCheck size={16} weight="bold" />
            </div>
            <div className="min-w-0">
              <span className="font-semibold text-foreground">
                In-Force Underwriting Integrity Active
              </span>
              <span className="hidden md:inline text-muted-foreground text-[11px] ml-1.5 truncate">
                • Legal ID ({regIdLabel}), jurisdiction & rating factors locked to protect in-force contracts
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-[11px] font-mono text-emerald-400 font-semibold shrink-0">
            <LockSimple size={11} weight="bold" />
            <span>{clientPolicies.filter(p => String(p.status || "").toLowerCase().includes("active")).length} In-Force</span>
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5 w-full">
        
        {/* ── Strict Full-Width Responsive Layout Grid (1 Column on Laptops, 2 Columns on XL Displays) ── */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 w-full">
          
          {/* ══════════════════════════════════════════════════════════════════════
              CARD 1: CORE ACCOUNT & CLASSIFICATION
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3.5 sm:space-y-4 shadow-sm flex flex-col justify-between w-full">
            <div className="flex items-center gap-2 pb-2 border-b border-border/60">
              <IdentificationCard size={17} className="text-primary" weight="duotone" />
              <h3 className="text-sm font-bold text-foreground">Core Account & Classification</h3>
            </div>

            <div className="space-y-3.5 text-xs flex-1">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-muted-foreground font-medium">
                    Full / Registered Legal Name <span className="text-destructive">*</span>
                  </label>
                  {isIdentityLocked && (
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 shrink-0"
                        title="Locked: In-force statutory policies are issued under this legal name."
                      >
                        <LockSimple size={12} weight="bold" />
                        <span>Bound</span>
                      </span>
                      {!isNameUnlocked && (
                        <button
                          type="button"
                          onClick={handleRequestNameUnlock}
                          className="text-[11px] font-semibold text-amber-500 hover:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30 transition-colors cursor-pointer"
                          title="Click to request amendment with underwriter warning"
                        >
                          Amend (MTA)
                        </button>
                      )}
                      {isNameUnlocked && (
                        <span className="text-[10px] text-amber-500 font-semibold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                          MTA Required
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {isIdentityLocked && !isNameUnlocked ? (
                  <div
                    className="flex items-center justify-between h-10 w-full rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground select-none cursor-not-allowed"
                    title="Legal name is locked because this client has active bound policy contracts. Click 'Amend (MTA)' to unlock."
                  >
                    <span className="truncate">{formData.name}</span>
                    <span className="text-[10px] text-muted-foreground font-mono shrink-0">Bound Contract Ref</span>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => handleChange("name", e.target.value)}
                    placeholder="e.g. Global Trading LLC or Johnathan Doe"
                    className={`w-full h-10 rounded-lg border ${
                      isIdentityLocked && isNameUnlocked ? "border-amber-500/50 focus:ring-amber-500" : "border-border focus:ring-primary"
                    } bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 transition-colors`}
                    required
                  />
                )}
                {isIdentityLocked && !isNameUnlocked && (
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    Legal policyholder name is locked to protect {boundPoliciesCount} in-force policy schedule{boundPoliciesCount === 1 ? "" : "s"} & statutory compliance.
                  </p>
                )}
                {isIdentityLocked && isNameUnlocked && (
                  <p className="mt-1 text-[10px] text-amber-500 font-medium">
                    Caution: Modifying the legal name requires issuing an official Mid-Term Endorsement (MTA) with the underwriter.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-muted-foreground font-medium">Entity Classification</label>
                    {isJurisdictionLocked && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 shrink-0"
                        title="Fixed: Bound to policies and statutory records"
                      >
                        <LockSimple size={12} weight="bold" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>
                  {isJurisdictionLocked ? (
                    <div
                      className="flex items-center gap-2 h-10 w-full rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground select-none cursor-not-allowed"
                      title="Locked: Entity classification cannot be converted once quotes or policies exist."
                    >
                      {isCommercial ? <Buildings size={15} className="text-primary shrink-0" /> : <User size={15} className="text-primary shrink-0" />}
                      <span className="truncate">{isCommercial ? "Commercial / Corporate" : "Individual / Personal"}</span>
                    </div>
                  ) : (
                    <Select 
                      value={formData.clientType === "Personal" ? "Individual" : formData.clientType} 
                      onValueChange={(val) => handleClientTypeChange(val)}
                    >
                      <SelectTrigger className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground">
                        <SelectValue placeholder="Select Classification" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Commercial">Commercial / Corporate</SelectItem>
                        <SelectItem value="Individual">Individual / Personal</SelectItem>
                        <SelectItem value="SME">SME Enterprise</SelectItem>
                        <SelectItem value="Fleet">Commercial Fleet</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-muted-foreground font-medium">Regulatory Region</label>
                    {isJurisdictionLocked && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 shrink-0"
                        title="Fixed: Tax structures and currency bound to quotes/policies"
                      >
                        <LockSimple size={12} weight="bold" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>
                  {isJurisdictionLocked ? (
                    <div
                      className="flex items-center gap-2 h-10 w-full rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground select-none cursor-not-allowed"
                      title="Locked: Client has active underwriting records (Quotes / Policies). Jurisdiction cannot be modified."
                    >
                      <Globe size={15} className="text-primary shrink-0" />
                      <span className="truncate">{preset.name} ({selectedRegion})</span>
                    </div>
                  ) : (
                    <Select value={selectedRegion} onValueChange={(val) => handleRegionChange(val)}>
                      <SelectTrigger className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(REGION_PRESETS).map(([code, r]) => (
                          <SelectItem key={code} value={code}>
                            {r.name} ({code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">Account Status</label>
                  <Select value={formData.status} onValueChange={(val) => handleChange("status", val)}>
                    <SelectTrigger className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Active">Active Account</SelectItem>
                      <SelectItem value="Lead">Lead / Inbound</SelectItem>
                      <SelectItem value="Prospect">Qualified Prospect</SelectItem>
                      <SelectItem value="Archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">Servicing Broker / Producer</label>
                  <input
                    type="text"
                    value={formData.producer}
                    onChange={(e) => handleChange("producer", e.target.value)}
                    placeholder="e.g. Principal Broker"
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">Preferred Insurer / Carrier</label>
                  <input
                    type="text"
                    value={formData.preferredInsurer || ""}
                    onChange={(e) => handleChange("preferredInsurer", e.target.value)}
                    placeholder="e.g. AXA, Allianz, Zurich, MSIG"
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">Carrier client expects at policy bind</p>
                </div>

                {isCommercial && (
                  <div>
                    <label className="block text-muted-foreground font-medium mb-1.5">Current / Incumbent Insurer</label>
                    <input
                      type="text"
                      value={formData.currentInsurer || ""}
                      onChange={(e) => handleChange("currentInsurer", e.target.value)}
                      placeholder="e.g. Previous carrier or none"
                      className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    />
                    <p className="mt-1 text-[11px] text-muted-foreground">Previous insurer note for commercial lines</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              CARD 2: REGIONAL KYC & LEGAL SPECIFICATIONS (ADAPTIVE)
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3.5 sm:space-y-4 shadow-sm flex flex-col justify-between w-full">
            <div className="flex items-center gap-2 pb-2 border-b border-border/60">
              {isCommercial ? (
                <>
                  <Buildings size={17} className="text-primary" weight="duotone" />
                  <h3 className="text-sm font-bold text-foreground">
                    Corporate KYC & Legal Specs ({preset.name})
                  </h3>
                </>
              ) : (
                <>
                  <User size={17} className="text-primary" weight="duotone" />
                  <h3 className="text-sm font-bold text-foreground">
                    Personal Identity & Demographics ({preset.name})
                  </h3>
                </>
              )}
            </div>

            {isCommercial ? (
              /* ── Commercial / Corporate Regional Inputs ── */
              <div className="space-y-3.5 text-xs flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-muted-foreground font-medium">
                        {regIdLabel} <span className="text-destructive">*</span>
                      </label>
                      {isIdentityLocked && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20"
                          title="Bound to in-force statutory policies. Legal corrections require an official policy endorsement (MTA)."
                        >
                          <LockSimple size={12} weight="bold" />
                          <span>Bound</span>
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={formData.registrationNumber}
                      readOnly={isIdentityLocked}
                      disabled={isIdentityLocked}
                      onChange={(e) => {
                        handleChange("registrationNumber", e.target.value);
                        handleChange("idNumber", e.target.value);
                      }}
                      placeholder={
                        selectedRegion === "US" ? "e.g. 12-3456789 (EIN)" :
                        selectedRegion === "UAE" ? "TRN-100234567" :
                        selectedRegion === "SG" ? "e.g. 202412345A" :
                        selectedRegion === "UK" ? "e.g. 12345678" :
                        "e.g. 202401009988"
                      }
                      className={`w-full h-10 rounded-lg border ${
                        isIdentityLocked
                          ? "border-border/80 bg-muted/40 text-foreground cursor-not-allowed select-none font-semibold"
                          : "border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      } px-3 text-xs font-mono font-medium transition-colors`}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-muted-foreground font-medium mb-1.5">{taxLabel}</label>
                    <input
                      type="text"
                      value={formData.taxId}
                      onChange={(e) => handleChange("taxId", e.target.value)}
                      placeholder={
                        selectedRegion === "US" ? "e.g. State Sales / Use Tax ID" :
                        selectedRegion === "UAE" ? "VAT / TRN No" :
                        selectedRegion === "SG" ? "e.g. M90365821X" :
                        selectedRegion === "UK" ? "e.g. GB 123 4567 89" :
                        "e.g. SST-W10-2400"
                      }
                      className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-muted-foreground font-medium mb-1.5">Industry / Sector</label>
                    <input
                      type="text"
                      value={formData.industry}
                      onChange={(e) => handleChange("industry", e.target.value)}
                      placeholder="e.g. Marine Logistics, Trading, Real Estate"
                      className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-muted-foreground font-medium mb-1.5">Entity Structure</label>
                    <Select value={formData.businessType} onValueChange={(val) => handleChange("businessType", val)}>
                      <SelectTrigger className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(preset.entityTypes || ["Private Limited", "LLC", "Sole Proprietor", "Partnership"]).map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-muted-foreground font-medium">Date of Incorporation</label>
                      {isIdentityLocked && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20"
                          title="Locked: Rating parameter bound to in-force contracts"
                        >
                          <LockSimple size={12} weight="bold" />
                          <span>Bound</span>
                        </span>
                      )}
                    </div>
                    {isIdentityLocked ? (
                      <div className="flex items-center h-10 w-full rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground font-mono select-none cursor-not-allowed">
                        <span>{formData.incorporationDate || "—"}</span>
                      </div>
                    ) : (
                      <DateField
                        value={formData.incorporationDate || ""}
                        onChange={(val) => {
                          handleChange("incorporationDate", val);
                          handleChange("dateOfBirth", val);
                        }}
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-muted-foreground font-medium mb-1.5">Key Authorized Contact Person</label>
                    <input
                      type="text"
                      value={formData.contactPerson}
                      onChange={(e) => handleChange("contactPerson", e.target.value)}
                      placeholder="e.g. Alexander Vance (Director)"
                      className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* ── Individual / Personal Regional Inputs ── */
              <div className="space-y-3.5 text-xs flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-muted-foreground font-medium">ID Document Type</label>
                      {isIdentityLocked && (
                        <span 
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20"
                          title="Locked: In-force policies bound to this document type"
                        >
                          <LockSimple size={12} weight="bold" />
                          <span>Bound</span>
                        </span>
                      )}
                    </div>
                    {isIdentityLocked ? (
                      <div className="flex items-center h-10 w-full rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground select-none cursor-not-allowed">
                        <span>{formData.idType || "NRIC / MyKad"}</span>
                      </div>
                    ) : (
                      <Select value={formData.idType} onValueChange={(val) => handleChange("idType", val)}>
                        <SelectTrigger className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(preset?.idTypes?.personal || ["NRIC / MyKad", "Passport", "National ID"]).map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-muted-foreground font-medium">
                        ID / Passport Number <span className="text-destructive">*</span>
                      </label>
                      {isIdentityLocked && (
                        <span 
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20"
                          title="Locked: In-force statutory policies are bound to this legal ID"
                        >
                          <LockSimple size={12} weight="bold" />
                          <span>Bound</span>
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={formData.idNumber}
                      onChange={(e) => handleIdChange(e.target.value)}
                      readOnly={isIdentityLocked}
                      disabled={isIdentityLocked}
                      placeholder={getPersonalIdPlaceholder(formData.idType, selectedRegion)}
                      className={`w-full h-10 rounded-lg border ${
                        idError ? "border-destructive focus:ring-destructive" : "border-border focus:ring-primary"
                      } ${
                        isIdentityLocked
                          ? "bg-muted/40 cursor-not-allowed text-foreground/80 font-semibold"
                          : "bg-background"
                      } px-3 text-xs font-mono font-medium text-foreground focus:outline-none focus:ring-1 transition-colors`}
                      required
                    />
                    {isIdentityLocked && (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        Legal ID locked to protect bound policy schedule & PIAM/statutory compliance.
                      </p>
                    )}
                  </div>
                </div>

                {idError && (
                  <p className="text-xs text-destructive font-medium -mt-1">{idError}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-muted-foreground font-medium">Date of Birth</label>
                      {isIdentityLocked ? (
                        <span 
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20"
                          title="Locked: Actuarial age bound to in-force policies"
                        >
                          <LockSimple size={12} weight="bold" />
                          <span>Bound</span>
                        </span>
                      ) : (
                        idSyncInfo?.canSyncDob && (
                          <button
                            type="button"
                            onClick={() => handleDobChange(idSyncInfo.extractedDob)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 border border-amber-500/30 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                            title={`Sync with ${formData.idType || "ID"}: ${idSyncInfo.extractedDob}`}
                          >
                            <ArrowsClockwise size={11} weight="bold" />
                            <span>Sync ID ({idSyncInfo.extractedDob})</span>
                          </button>
                        )
                      )}
                    </div>
                    {isIdentityLocked ? (
                      <div className="flex items-center h-10 w-full rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground font-mono select-none cursor-not-allowed">
                        <span>{formData.dateOfBirth || "—"}</span>
                      </div>
                    ) : (
                      <>
                        <DateField
                          value={formData.dateOfBirth || ""}
                          min={minDob}
                          max={maxDob}
                          onChange={(val) => handleDobChange(val)}
                        />
                        <p className="mt-1 text-[11px] text-muted-foreground">Must be at least {minClientAge} years old</p>
                      </>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-muted-foreground font-medium">Gender</label>
                      {isIdentityLocked ? (
                        <span 
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20"
                          title="Locked: Underwriting factor bound to in-force policies"
                        >
                          <LockSimple size={12} weight="bold" />
                          <span>Bound</span>
                        </span>
                      ) : (
                        idSyncInfo?.canSyncGender && (
                          <button
                            type="button"
                            onClick={() => handleGenderChange(idSyncInfo.extractedGender)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 border border-amber-500/30 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                            title={`Sync with ${formData.idType || "ID"}: ${idSyncInfo.extractedGender}`}
                          >
                            <ArrowsClockwise size={11} weight="bold" />
                            <span>Sync ID ({idSyncInfo.extractedGender})</span>
                          </button>
                        )
                      )}
                    </div>
                    {isIdentityLocked ? (
                      <div className="flex items-center h-10 w-full rounded-lg border border-border/80 bg-muted/40 px-3 text-xs font-semibold text-foreground select-none cursor-not-allowed">
                        <span>{formData.gender || "Unspecified"}</span>
                      </div>
                    ) : (
                      <Select value={formData.gender || "Unspecified"} onValueChange={(val) => handleGenderChange(val)}>
                        <SelectTrigger className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground">
                          <SelectValue placeholder="Select Gender" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Male">Male</SelectItem>
                          <SelectItem value="Female">Female</SelectItem>
                          <SelectItem value="Other">Other</SelectItem>
                          <SelectItem value="Unspecified">Unspecified</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-muted-foreground font-medium mb-1.5">Nationality</label>
                    <input
                      type="text"
                      value={formData.nationality}
                      onChange={(e) => handleChange("nationality", e.target.value)}
                      placeholder="e.g. Emirati, Malaysian, British"
                      className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-muted-foreground font-medium mb-1.5">Occupation / Profession</label>
                    <input
                      type="text"
                      value={formData.occupation}
                      onChange={(e) => handleChange("occupation", e.target.value)}
                      placeholder="e.g. Software Engineer, Physician"
                      className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              CARD 3: DIRECT COMMUNICATION CHANNELS
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3.5 sm:space-y-4 shadow-sm flex flex-col justify-between w-full">
            <div className="flex items-center gap-2 pb-2 border-b border-border/60">
              <Phone size={17} className="text-primary" weight="duotone" />
              <h3 className="text-sm font-bold text-foreground">Communication Channels & Direct Reach</h3>
            </div>

            <div className="space-y-3.5 text-xs flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">
                    Primary Phone <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => handleChange("phone", e.target.value)}
                    placeholder={preset.phoneCode ? `${preset.phoneCode} 50 123 4567` : "+971 50 123 4567"}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs font-mono font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    required
                  />
                </div>

                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">WhatsApp Dedicated Number</label>
                  <input
                    type="text"
                    value={formData.whatsapp}
                    onChange={(e) => handleChange("whatsapp", e.target.value)}
                    placeholder="e.g. +971 50 123 4567"
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">
                    Primary Email <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => handleChange("email", e.target.value)}
                    placeholder="info@globaltrading.ae"
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    required
                  />
                </div>

                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">Billing / Accounts Email</label>
                  <input
                    type="email"
                    value={formData.altEmail}
                    onChange={(e) => handleChange("altEmail", e.target.value)}
                    placeholder="billing@globaltrading.ae"
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              CARD 4: PHYSICAL & REGISTERED ADDRESS
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3.5 sm:space-y-4 shadow-sm flex flex-col justify-between w-full">
            <div className="flex items-center gap-2 pb-2 border-b border-border/60">
              <MapPin size={17} className="text-primary" weight="duotone" />
              <h3 className="text-sm font-bold text-foreground">Physical & Registered Location</h3>
            </div>

            <div className="space-y-3.5 text-xs flex-1">
              <div>
                <label className="block text-muted-foreground font-medium mb-1.5">Street Address (Line 1)</label>
                <input
                  type="text"
                  value={formData.addressLine1}
                  onChange={(e) => handleChange("addressLine1", e.target.value)}
                  placeholder="e.g. Sheikh Zayed Rd, Floor 14, Tower A"
                  className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">City / Municipality</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => handleChange("city", e.target.value)}
                    placeholder={selectedRegion === "UAE" ? "Dubai" : "Kuala Lumpur"}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">
                    {selectedRegion === "UAE" ? "Emirate" : "State / Province"}
                  </label>
                  {stateOptions && stateOptions.length > 0 ? (
                    <Select
                      value={formData.stateProvince}
                      onValueChange={(val) => handleChange("stateProvince", val)}
                    >
                      <SelectTrigger className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground">
                        <SelectValue placeholder="Select State / Emirate" />
                      </SelectTrigger>
                      <SelectContent>
                        {stateOptions.map((st) => (
                          <SelectItem key={st} value={st}>
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <input
                      type="text"
                      value={formData.stateProvince}
                      onChange={(e) => handleChange("stateProvince", e.target.value)}
                      placeholder="e.g. Dubai"
                      className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">{getPostalCodeLabel(selectedRegion)}</label>
                  <input
                    type="text"
                    value={formData.postalCode}
                    maxLength={getPostalCodeMaxLength(selectedRegion)}
                    onChange={(e) => handleChange("postalCode", e.target.value)}
                    placeholder={getPostalCodePlaceholder(selectedRegion)}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-muted-foreground font-medium mb-1.5">Country</label>
                  <input
                    type="text"
                    value={formData.country}
                    onChange={(e) => handleChange("country", e.target.value)}
                    placeholder={preset.name}
                    className="w-full h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              CARD 5: UNDERWRITING REMARKS & BROKER NOTES (FULL WIDTH / 2-SPAN)
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="xl:col-span-2 rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3 shadow-sm w-full">
            <div className="flex items-center gap-2 pb-2 border-b border-border/60">
              <NotePencil size={17} className="text-primary" weight="duotone" />
              <h3 className="text-sm font-bold text-foreground">Underwriting Memo & Servicing Remarks</h3>
            </div>

            <textarea
              value={formData.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
              placeholder="Confidential remarks, client preferences, special treaty terms, risk survey history..."
              rows={4}
              className="w-full rounded-xl border border-border bg-background p-3.5 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary resize-y min-h-[110px] sm:min-h-[140px] leading-relaxed transition-colors"
            />
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              CARD 6: CUSTOM BROKERAGE ATTRIBUTES (INTERACTIVE KEY-VALUE EDITOR)
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="xl:col-span-2 rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4 shadow-sm w-full">
            <div className="flex items-center justify-between pb-2 border-b border-border/60">
              <div className="flex items-center gap-2">
                <Tag size={17} className="text-primary" weight="duotone" />
                <h3 className="text-sm font-bold text-foreground">Custom Brokerage Attributes</h3>
              </div>
              <button
                type="button"
                onClick={handleAddCustomAttribute}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold transition-colors border border-primary/20 cursor-pointer"
              >
                <Plus size={13} weight="bold" />
                <span>Add Custom Attribute</span>
              </button>
            </div>

            {/* Editable Custom Key-Value Grid */}
            <div className="space-y-3">
              {customAttributes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 px-4 rounded-xl border border-dashed border-border/80 bg-muted/20 text-center">
                  <Tag size={24} className="text-muted-foreground/50 mb-1.5" />
                  <p className="text-xs font-semibold text-foreground">No custom attributes assigned yet</p>
                  <p className="text-[11px] text-muted-foreground max-w-sm mt-0.5">
                    Click &quot;Add Custom Attribute&quot; to assign custom broker metadata such as Tax Exemption Codes, Fleet IDs, or Treaty terms.
                  </p>
                  <button
                    type="button"
                    onClick={handleAddCustomAttribute}
                    className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-background border border-border hover:bg-muted text-xs font-medium text-foreground cursor-pointer transition-colors"
                  >
                    <Plus size={13} /> Add First Attribute
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {customAttributes.map((attr, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-border bg-background shadow-xs hover:border-primary/40 transition-colors"
                    >
                      <div className="flex-1 space-y-1 min-w-0">
                        <input
                          type="text"
                          value={attr.key}
                          onChange={(e) => handleUpdateCustomAttribute(idx, "key", e.target.value)}
                          placeholder="Attribute Label (e.g. Tax Code)"
                          className="w-full text-[11px] font-semibold text-muted-foreground bg-transparent border-none p-0 focus:outline-none focus:text-primary placeholder:text-muted-foreground/40 truncate"
                        />
                        <input
                          type="text"
                          value={attr.value}
                          onChange={(e) => handleUpdateCustomAttribute(idx, "value", e.target.value)}
                          placeholder="Enter value..."
                          className="w-full text-xs font-medium text-foreground bg-transparent border-none p-0 focus:outline-none placeholder:text-muted-foreground/40"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomAttribute(idx)}
                        className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors border-none bg-transparent cursor-pointer shrink-0"
                        title="Remove Attribute"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>

        {/* ── Bottom Save Action Bar ── */}
        <div className="flex items-center justify-between pt-2 pb-8 border-t border-border/60 w-full">
          <p className="text-xs text-muted-foreground">
            All updates persist locally in your secure vault and sync instantaneously.
          </p>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 h-10 px-6 rounded-xl bg-primary text-primary-foreground text-xs font-semibold shadow-md hover:bg-primary/90 transition-all border-none cursor-pointer disabled:opacity-50"
          >
            <FloppyDisk size={16} weight="bold" />
            <span>{saving ? "Saving Changes..." : "Save Profile Details"}</span>
          </button>
        </div>

      </form>

      {/* ── Confirmation Modal for Unlocked Regulatory/Classification Changes ── */}
      {confirmModal && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs animate-in fade-in duration-150">
          <div 
            className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150"
            style={{ backgroundColor: "hsl(var(--card))" }}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0 text-amber-500">
                <WarningCircle size={22} weight="duotone" />
              </div>
              <div className="space-y-1 flex-1">
                <h3 className="text-sm font-bold text-foreground leading-snug">
                  {confirmModal.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {confirmModal.description || confirmModal.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border/60">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer border border-border"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm || handleConfirmModalProceed}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm transition-all cursor-pointer border-none"
              >
                {confirmModal.confirmLabel || "Confirm Change"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// ─── 3. LEAD INFO TAB ────────────────────────────────────────────────────────
function LeadInfoTab({ client }) {
  return (
    <div className="flex min-h-full flex-col bg-background p-6 space-y-6">
      <div className="border-b border-border pb-4">
        <h2 className="text-base font-bold text-foreground">Lead Source & Acquisition Analytics</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Origin channels and conversion milestones.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Acquisition Channel</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Lead Source:</span>
              <span className="font-semibold text-foreground">{client?.leadSource || client?.source || "Direct Referral"}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Referral Partner:</span>
              <span className="font-medium text-foreground">{client?.referredBy || "—"}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Acquired Date:</span>
              <span className="font-medium text-foreground">{client?.createdAt ? formatDateHuman(client.createdAt) : "—"}</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Conversion Status</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Status:</span>
              <span className="font-semibold text-emerald-500">Active Client</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-border/50">
              <span className="text-muted-foreground">Assigned Agent:</span>
              <span className="font-medium text-foreground">Primary Broker</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── 4. CERTIFICATES & COVER NOTES TAB (ENTERPRISE COI ISSUANCE) ─────────────
function getRegionalCertificateInfo(settings = {}, client = {}) {
  const reg = String(settings?.regionCode || settings?.regionPreset?.code || settings?.countryCode || client?.countryCode || "").toUpperCase();
  const regName = String(settings?.regionPreset?.name || settings?.region || client?.country || "").toUpperCase();
  const curr = String(settings?.currency || settings?.regionPreset?.currency || "").toUpperCase();

  if (reg === "MY" || regName.includes("MALAYSIA") || curr === "MYR") {
    return {
      standardTitle: "PIAM / BNM Statutory Cover Note",
      standardSub: "Bank Negara Malaysia & PIAM compliance",
      formatBadge: "PIAM Statutory Cover Note",
      code: "MY_BNM",
      holderPlaceholder: "e.g. Maybank Islamic Berhad / Landlord / Main Contractor",
      holderAddressPlaceholder: "e.g. Menara Maybank, 100 Jalan Tun Perak, 50050 Kuala Lumpur",
    };
  }
  if (reg === "SG" || regName.includes("SINGAPORE") || curr === "SGD") {
    return {
      standardTitle: "GIA / MAS Statutory Cover Note",
      standardSub: "MAS & General Insurance Assoc. approved",
      formatBadge: "GIA Statutory Cover Note",
      code: "SG_MAS",
      holderPlaceholder: "e.g. DBS Bank Ltd / Jurong Town Corporation",
      holderAddressPlaceholder: "e.g. 12 Marina Boulevard, MBFC Tower 3, Singapore 018982",
    };
  }
  if (reg === "IN" || regName.includes("INDIA") || curr === "INR") {
    return {
      standardTitle: "IRDAI Statutory Cover Note",
      standardSub: "Section 64VB statutory compliance",
      formatBadge: "IRDAI Statutory Cover Note",
      code: "IN_IRDAI",
      holderPlaceholder: "e.g. State Bank of India / HDFC Bank / Principal Contractor",
      holderAddressPlaceholder: "e.g. Nariman Point, Mumbai, Maharashtra 400021",
    };
  }
  if (reg === "AE" || reg === "UAE" || regName.includes("EMIRATES") || regName.includes("UAE") || curr === "AED") {
    return {
      standardTitle: "CBUAE Commercial Cover Note",
      standardSub: "CBUAE & Dubai Customs compliance",
      formatBadge: "CBUAE Statutory Cover Note",
      code: "UAE_CBUAE",
      holderPlaceholder: "e.g. Dubai Port Authority / First Abu Dhabi Bank (FAB)",
      holderAddressPlaceholder: "e.g. Jebel Ali Free Zone, Gate 4, Dubai, UAE",
    };
  }
  if (reg === "UK" || reg === "GB" || regName.includes("UNITED KINGDOM") || regName.includes("AUSTRALIA") || curr === "GBP" || curr === "AUD") {
    return {
      standardTitle: "FCA Certificate of Currency",
      standardSub: "FCA & Commonwealth statutory proof",
      formatBadge: "FCA Certificate of Currency",
      code: "UK_FCA",
      holderPlaceholder: "e.g. Barclays Bank PLC / Landlord / Commercial Lender",
      holderAddressPlaceholder: "e.g. 1 Churchill Place, Canary Wharf, London E14 5HP",
    };
  }
  if (reg === "US" || regName.includes("UNITED STATES") || curr === "USD") {
    return {
      standardTitle: "ACORD 25 Standard",
      standardSub: "Recognized by US lenders & authorities",
      formatBadge: "ACORD 25 Certificate of Liability",
      code: "US_ACORD",
      holderPlaceholder: "e.g. JPMorgan Chase Bank, N.A. / Property Owner",
      holderAddressPlaceholder: "e.g. 270 Park Ave, New York, NY 10017",
    };
  }
  return {
    standardTitle: "Universal ISO Certificate of Currency",
    standardSub: "Recognized by international authorities",
    formatBadge: "Universal ISO Certificate",
    code: "GLOBAL",
    holderPlaceholder: "e.g. Interested Party / Mortgagee / Commercial Landlord",
    holderAddressPlaceholder: "e.g. Commercial Registry & Address",
  };
}

function CertificatesTab({ client, policies = [], settings = {}, onPrintPolicy }) {
  const [copiedId, setCopiedId] = useState(null);
  const [customizingPolicy, setCustomizingPolicy] = useState(null);
  const regionalCertInfo = useMemo(() => getRegionalCertificateInfo(settings, client), [settings, client]);

  const clientPolicies = useMemo(() => {
    return Array.isArray(policies)
      ? policies.filter((p) => p && p.clientId === client?.id)
      : [];
  }, [policies, client?.id]);

  const copyToClipboard = (text, id) => {
    try {
      navigator.clipboard?.writeText(text).catch(() => {});
    } catch {}
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handlePrintCOI = (policy) => {
    const isMotor = String(policy?.policyType || policy?.planName || "").toLowerCase().includes("motor") ||
                    String(policy?.policyType || policy?.planName || "").toLowerCase().includes("auto") ||
                    String(policy?.policyType || policy?.planName || "").toLowerCase().includes("vehicle");
    const options = isMotor ? { certType: "PIAM_MOTOR" } : {};
    const html = generateCertificateOfCurrencyHtml(policy, client, settings, options);
    const certRef = resolveCertificateNumber(policy, settings, options);
    openPrintDocument(html, `Certificate_of_Insurance_${certRef}.pdf`);
  };

  const handlePrintAutoCard = (policy) => {
    const region = String(settings?.regionCode || settings?.countryCode || "MY").toUpperCase();
    let html = "";
    let certRef = "";
    if (region === "US") {
      html = generateAcord50AutoIdCardHtml(policy, client, settings);
      certRef = resolveCertificateNumber(policy, settings, {}, "AID");
    } else if (region === "UK" || region === "GB") {
      html = generateUkMotorCertificateHtml(policy, client, settings);
      certRef = resolveCertificateNumber(policy, settings, {}, "CMI");
    } else if (region === "IN") {
      html = generateIndiaForm51CertificateHtml(policy, client, settings);
      certRef = resolveCertificateNumber(policy, settings, {}, "F51");
    } else {
      html = generateCertificateOfCurrencyHtml(policy, client, settings, { certType: "PIAM_MOTOR" });
      certRef = resolveCertificateNumber(policy, settings, { certType: "PIAM_MOTOR" }, "CN");
    }
    openPrintDocument(html, `Motor_Cover_Note_${certRef}.pdf`);
  };

  const handlePrintDecPage = (policy) => {
    const html = generatePolicySummaryHtml(policy, client, settings, []);
    const polNo = policy.policyNumber || policy.policyNo || "POL-2026";
    openPrintDocument(html, `Policy_Dec_Page_${polNo}.pdf`);
  };

  const handlePrintDebitNote = (policy) => {
    const html = generateClientDebitNoteHtml(policy, client, settings);
    const polNo = policy.policyNumber || policy.policyNo || "INV-2026";
    openPrintDocument(html, `Tax_Invoice_${polNo}.pdf`);
  };

  const handlePrintReceipt = (policy) => {
    const primaryTx = {
      transactionDate: policy.effectiveDate || new Date(),
      txType: "Policy Inception Premium Deposit",
      policyNo: policy.policyNumber || policy.policyNo,
      insurer: policy.carrier || policy.insurer || "Underwriter",
      amount: policy.grossPremium || policy.premium || policy.annualPremium || 0,
      totalPayable: policy.totalPayable || policy.grossPremium || policy.premium || 0,
      paymentMethod: "Direct Carrier Settlement / Paid",
      status: "Completed",
    };
    const html = generateTransactionReceiptHtml(primaryTx, client, settings);
    openPrintDocument(html, `Payment_Receipt_${policy.policyNumber || "RCT"}.pdf`);
  };

  const handlePrintFullPack = (policy) => {
    const html = generateCompletePolicyPackHtml(policy, client, settings, []);
    const polNo = policy.policyNumber || policy.policyNo || "PACK";
    openPrintDocument(html, `Complete_Policy_Pack_${polNo}.pdf`);
  };

  const cleanPhone = (client?.phone || client?.mobile || "").replace(/[^0-9+]/g, "");

  const handleSendWhatsAppCOI = (policy) => {
    if (!cleanPhone) {
      showToast("No valid phone number found for this client.", "warning");
      return;
    }
    const certRef = resolveCertificateNumber(policy, settings);
    const clientName = client?.name || client?.displayName || "Valued Policyholder";
    const agencyName = settings?.agencyName || settings?.brokerName || "PelSure";
    const msg = `Dear ${clientName},\n\nAttached is your official Certificate of Currency / Proof of Insurance (${certRef}) for Policy #${policy.policyNumber || policy.policyNo} with ${policy.carrier || policy.insurer}.\n\nCoverage Period: ${formatDisplayDate(policy.effectiveDate)} to ${formatDisplayDate(policy.expiryDate)}.\n\nPlease let us know if you need specific Certificate Holder endorsements.\n\nBest regards,\n${agencyName}`;
    const url = `https://wa.me/${cleanPhone.replace("+", "")}?text=${encodeURIComponent(msg)}`;
    openExternalUrl(url);
  };

  return (
    <div className="flex min-h-full flex-col bg-background p-5 lg:p-6 space-y-6">
      {/* ── Top Header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap pb-1">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-foreground tracking-tight">Certificates &amp; Cover Notes</h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              <ShieldCheck size={13} weight="bold" />
              {clientPolicies.length} {clientPolicies.length === 1 ? "Active Certificate" : "Active Certificates"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Issue official Proof of Coverage, statutory e-Certificates, and cover notes for landlords, lenders, and certificate holders.
          </p>
        </div>

        {clientPolicies.length > 0 && (
          <button
            type="button"
            onClick={() => setCustomizingPolicy(clientPolicies[0])}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 shadow-sm transition-all cursor-pointer border-none"
          >
            <Certificate size={15} weight="bold" />
            <span>Issue Certificate</span>
          </button>
        )}
      </div>

      {/* ── Top Executive KPI Ribbon ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full">
        {/* Card 1: Active Certificates */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Active e-Certificates</p>
          <p className="text-xl font-bold text-foreground tracking-tight">{clientPolicies.length} In-Force</p>
          <p className="text-[11px] text-emerald-500 font-medium">Valid statutory compliance</p>
        </div>

        {/* Card 2: Verification Security */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Instant Verification</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <p className="text-sm font-bold text-foreground">Digital QR e-Check Active</p>
          </div>
          <p className="text-[11px] text-muted-foreground">Scannable 3rd-party authenticity</p>
        </div>

        {/* Card 3: Standard Format */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Document Standard</p>
          <p className="text-sm font-bold text-foreground tracking-tight truncate">{regionalCertInfo.standardTitle}</p>
          <p className="text-[11px] text-muted-foreground truncate">{regionalCertInfo.standardSub}</p>
        </div>

        {/* Card 4: Issuing Broker */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Issuing Brokerage</p>
          <p className="text-sm font-bold text-foreground tracking-tight truncate">
            {settings?.brokerName || settings?.agencyName || "Principal Broker"}
          </p>
          <p className="text-[11px] text-muted-foreground">Authorized digital signer</p>
        </div>
      </div>

      {/* ── Certificates Cards Grid ── */}
      {clientPolicies.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card/60 p-12 text-center flex flex-col items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
            <Certificate size={24} weight="duotone" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">No Policies Bound for Certificates</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1 leading-relaxed">
              Certificates of Currency and Cover Notes are automatically generated once a policy is underwritten and active.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {clientPolicies.map((p) => {
            const certNo = resolveCertificateNumber(p, settings);
            const polNo = p.policyNumber || p.policyNo || `POL-${p.id?.slice(0, 6)}`;
            const carrier = p.carrier || p.insurer || p.insurerName || "Underwriter";
            const plan = p.policyType || p.planName || "Commercial Policy";
            const effDate = formatDisplayDate(p.effectiveDate || p.startDate);
            const expDate = formatDisplayDate(p.expiryDate || p.endDate);

            return (
              <div key={p.id} className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-sm hover:border-primary/30 transition-all flex flex-col justify-between">
                <div>
                  {/* Top Bar */}
                  <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                        <Certificate size={18} weight="duotone" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-foreground tracking-tight">{certNo}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(certNo, certNo)}
                            className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded hover:bg-muted border-none bg-transparent cursor-pointer"
                            title="Copy Certificate Number"
                          >
                            {copiedId === certNo ? <Check size={13} className="text-emerald-500 font-bold" /> : <Copy size={13} />}
                          </button>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">{plan}</p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      Valid &amp; In-Force
                    </span>
                  </div>

                  {/* Body Attributes */}
                  <div className="grid grid-cols-2 gap-3 text-xs pt-3">
                    <div>
                      <p className="text-muted-foreground text-[11px]">Bound Policy Ref</p>
                      <p className="font-mono font-bold text-foreground mt-0.5">{polNo}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-[11px]">Primary Underwriter</p>
                      <p className="font-semibold text-foreground mt-0.5">{carrier}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-[11px]">Coverage Period</p>
                      <p className="font-medium text-foreground mt-0.5">{effDate} &rarr; {expDate}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-[11px]">Certificate Recipient</p>
                      <p className="font-medium text-foreground mt-0.5">To Whom It May Concern</p>
                    </div>
                  </div>
                </div>

                {/* Actions Footer & Quick Document Hub */}
                <div className="pt-3 border-t border-border/60 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                      <span className="flex items-center gap-1">
                        <FileText size={12} className="text-primary" />
                        Quick Statutory &amp; Broker Documents
                      </span>
                      <span className="font-mono text-[9.5px] text-muted-foreground">
                        {regionalCertInfo.formatBadge}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handlePrintCOI(p)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-card border border-border hover:bg-muted hover:border-primary/40 text-[11px] font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
                        title="Print Certificate of Insurance / Cover Note"
                      >
                        <ShieldCheck size={12} className="text-primary" />
                        <span>COI / Cert</span>
                      </button>

                      {(String(plan).toLowerCase().includes("motor") || String(plan).toLowerCase().includes("auto") || String(plan).toLowerCase().includes("vehicle")) && (
                        <button
                          type="button"
                          onClick={() => handlePrintAutoCard(p)}
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-[11px] font-semibold text-amber-500 transition-all cursor-pointer shadow-2xs whitespace-nowrap"
                          title="Print Official PIAM Motor Cover Note &amp; JPJ Road Tax Evidence"
                        >
                          <Car size={12} />
                          <span>Motor Note</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handlePrintDecPage(p)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-card border border-border hover:bg-muted hover:border-primary/40 text-[11px] font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
                        title="Print Policy Schedule / Dec Page"
                      >
                        <FileText size={12} className="text-sky-500" />
                        <span>Dec Page</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePrintDebitNote(p)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-card border border-border hover:bg-muted hover:border-primary/40 text-[11px] font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
                        title="Print Official Tax Invoice / Debit Note"
                      >
                        <CreditCard size={12} className="text-emerald-500" />
                        <span>Invoice</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePrintReceipt(p)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-card border border-border hover:bg-muted hover:border-primary/40 text-[11px] font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
                        title="Print Payment Receipt Voucher"
                      >
                        <Receipt size={12} className="text-primary" />
                        <span>Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePrintFullPack(p)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-primary/10 border border-primary/30 hover:bg-primary/20 text-[11px] font-bold text-primary transition-all cursor-pointer shadow-2xs"
                        title="Print 1-Click Complete Policy Pack (Schedule + Receipt + Certificate)"
                      >
                        <Stack size={12} weight="bold" />
                        <span>Full Pack</span>
                      </button>
                    </div>
                  </div>

                  {/* Secondary Actions Row */}
                  <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-muted-foreground">
                      Authorized Issuance
                    </span>

                    <div className="flex items-center gap-2">
                      {cleanPhone && (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsAppCOI(p)}
                          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 text-xs font-semibold transition-colors cursor-pointer"
                          title="Send COI to Client on WhatsApp"
                        >
                          <WhatsappLogo size={13} weight="fill" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCustomizingPolicy(p)}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
                        title="Customize Certificate Holder &amp; Endorsement"
                      >
                        <SlidersHorizontal size={13} />
                        <span>Customize</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Custom Certificate Modal ── */}
      {customizingPolicy && (
        <IssueCustomCertificateModal
          policy={customizingPolicy}
          client={client}
          settings={settings}
          onClose={() => setCustomizingPolicy(null)}
        />
      )}
    </div>
  );
}

// ─── REGIONAL CERTIFICATE CONFIGURATION ──────────────────────────────────────
const REGIONAL_CERTIFICATE_CONFIG = {
  MY: {
    regionName: "Malaysia",
    regulator: "Bank Negara Malaysia (BNM) & PIAM",
    flag: "🇲🇾",
    types: [
      { id: "PIAM_MOTOR", name: "PIAM Statutory Motor Cover Note (JPJ / RTA 1987)", sub: "Compulsory Road Transport Act & JPJ MySIKAP road tax evidence", prefix: "CN", lob: "motor" },
      { id: "COC_MOTOR", name: "Certificate of Currency (Motor Hire-Purchase Financier)", sub: "Clause 89 financier proof for Maybank / Public Bank / CIMB / RHB", prefix: "COC", lob: "motor" },
      { id: "TPPD_CROSS", name: "Cross-Border Motor Transit & Third-Party Liability", sub: "Compulsory cross-border transit (Singapore/Thailand) & port entry", prefix: "COC", lob: "motor" },
      { id: "FLEET_AUTH", name: "Commercial Fleet & Authorized Driver Endorsement", sub: "Corporate fleet authorization & platform delivery compliance", prefix: "CN", lob: "motor" },
      { id: "PIAM_FIRE", name: "PIAM Statutory Cover Note (Fire, Commercial & Property)", sub: "Standard tariff interim cover note under Insurance Act 1996", prefix: "CN", lob: "property" },
      { id: "COC_BANK", name: "Certificate of Currency (Mortgagee / Commercial Bank)", sub: "Official evidence of cover for Malaysian banking institutions", prefix: "COC", lob: "commercial" },
      { id: "CAR_LIAB", name: "Contractor's All Risks (CAR) & Principal Indemnity", sub: "With Indemnity to Principal & Cross-Liability clauses", prefix: "COC", lob: "engineering" },
      { id: "MARINE_CARGO", name: "Marine Cargo & Transit Cover Note", sub: "For Royal Malaysian Customs & Port Klang clearance", prefix: "CN", lob: "marine" },
    ],
    quickFill: [
      { name: "Maybank Hire Purchase / Auto Finance", address: "Menara Maybank, 100 Jalan Tun Perak, 50050 Kuala Lumpur", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "Public Bank Berhad (Hire Purchase)", address: "Menara Public Bank, 146 Jalan Ampang, 50450 Kuala Lumpur", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "CIMB Bank Berhad (Auto Loan)", address: "Menara CIMB, Jalan Stesen Sentral 2, 50470 Kuala Lumpur", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "RHB Bank Berhad (Hire Purchase)", address: "Tower 1, RHB Centre, Jalan Tun Razak, 50400 Kuala Lumpur", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "Jabatan Pengangkutan Jalan (JPJ)", address: "Ibu Pejabat JPJ, Presint 4, 62100 Putrajaya", role: "Certificate Holder Only", lob: "motor" },
      { name: "Maybank Commercial Mortgage", address: "Menara Maybank, 100 Jalan Tun Perak, 50050 Kuala Lumpur", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "Jabatan Kerja Raya (JKR) / CIDB", address: "Ibu Pejabat JKR, Jalan Sultan Salahuddin, 50480 Kuala Lumpur", role: "Principal & Main Contractor", lob: "commercial" },
      { name: "Commercial Property Landlord", address: "Building Owner & Property Management Office, Malaysia", role: "Landlord / Property Owner", lob: "commercial" },
      { name: "Port Klang Authority & Customs", address: "Pelabuhan Klang, 42005 Port Klang, Selangor", role: "Certificate Holder Only", lob: "commercial" },
    ],
    formatCode: "MY_BNM",
  },
  SG: {
    regionName: "Singapore",
    regulator: "Monetary Authority of Singapore (MAS) & GIA",
    flag: "🇸🇬",
    types: [
      { id: "GIA_MOTOR", name: "GIA Statutory Motor Cover Note (LTA / Cap. 189)", sub: "Compulsory motor vehicle third-party risks evidence", prefix: "CN", lob: "motor" },
      { id: "COC_MOTOR", name: "Certificate of Currency (Motor Hire Purchase Financier)", sub: "Financier endorsement for DBS, OCBC, UOB auto loans", prefix: "COC", lob: "motor" },
      { id: "GIA_GENERAL", name: "GIA Statutory Cover Note (General Insurance)", sub: "MAS & GIA certified proof of insurance", prefix: "CN", lob: "commercial" },
      { id: "COC_FINANCE", name: "Certificate of Currency (Bank / JTC / Landlord)", sub: "Official proof of coverage for Singapore institutions", prefix: "COC", lob: "commercial" },
      { id: "SG_WICA", name: "MOM WICA (Work Injury Compensation) Certificate", sub: "Statutory compliance under Ministry of Manpower guidelines", prefix: "WICA", lob: "liability" },
      { id: "MARINE_LOG", name: "Marine Cargo & Logistics Transit Certificate", sub: "For PSA Singapore & Customs clearance", prefix: "CN", lob: "marine" },
    ],
    quickFill: [
      { name: "DBS Bank Ltd (Auto Financing)", address: "12 Marina Boulevard, MBFC Tower 3, Singapore 018982", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "OCBC Bank (Hire Purchase)", address: "65 Chulia Street, OCBC Centre, Singapore 049513", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "Land Transport Authority (LTA)", address: "1 Hampshire Road, Singapore 219428", role: "Certificate Holder Only", lob: "motor" },
      { name: "United Overseas Bank (UOB)", address: "80 Raffles Place, UOB Plaza, Singapore 048624", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "JTC Corporation", address: "The JTC Summit, 8 Jurong Town Hall Road, Singapore 609434", role: "Landlord / Property Owner", lob: "commercial" },
    ],
    formatCode: "SG_MAS",
  },
  IN: {
    regionName: "India",
    regulator: "Insurance Regulatory and Development Authority (IRDAI)",
    flag: "🇮🇳",
    types: [
      { id: "FORM_51", name: "Form 51 Motor Certificate of Insurance", sub: "Rule 141 CMVR 1989 & VAHAN compliance", prefix: "F51", lob: "motor" },
      { id: "BANK_HYPOTH_MOTOR", name: "Motor Agreed Bank Clause (Hypothecation)", sub: "Auto loan noted in favor of SBI, HDFC, ICICI", prefix: "HYP", lob: "motor" },
      { id: "IRDAI_64VB", name: "Section 64VB Statutory Cover Note", sub: "Compulsory Section 64VB compliance declaration", prefix: "CN", lob: "commercial" },
      { id: "BANK_HYPOTH", name: "Agreed Bank Clause Certificate (Commercial Hypothecation)", sub: "Commercial banking charge endorsement", prefix: "HYP", lob: "commercial" },
      { id: "IAR_FIRE", name: "Industrial All Risks & Standard Fire Certificate", sub: "Comprehensive risk coverage evidence", prefix: "CN", lob: "property" },
      { id: "MARINE_TRANS", name: "Marine Inland Transit Cover Note", sub: "Statutory transit declaration", prefix: "CN", lob: "marine" },
    ],
    quickFill: [
      { name: "HDFC Bank (Auto Loan Division)", address: "HDFC Bank House, Senapati Bapat Marg, Lower Parel, Mumbai", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "State Bank of India (Car Loan)", address: "State Bank Bhavan, Madame Cama Road, Nariman Point, Mumbai", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "Regional Transport Office (RTO / Parivahan)", address: "Ministry of Road Transport & Highways, New Delhi", role: "Certificate Holder Only", lob: "motor" },
      { name: "State Bank of India (Commercial)", address: "Commercial Branch, Nariman Point, Mumbai 400021", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "ICICI Bank Limited (Commercial)", address: "ICICI Bank Towers, BKC, Mumbai 400051", role: "Mortgagee & Loss Payee", lob: "commercial" },
    ],
    formatCode: "IN_IRDAI",
  },
  AE: {
    regionName: "UAE & GCC",
    regulator: "Central Bank of the UAE (CBUAE)",
    flag: "🇦🇪",
    types: [
      { id: "RTA_MOTOR", name: "RTA Unified Motor Vehicle Insurance Certificate", sub: "Unified Motor Policy certified for UAE Traffic Police & RTA licensing", prefix: "RTA", lob: "motor" },
      { id: "BANK_ASSIGN_MOTOR", name: "Auto Loan Bank Assignment (FAB / ENBD / ADCB)", sub: "Vehicle mortgage & non-cancellation undertaking", prefix: "CN", lob: "motor" },
      { id: "CBUAE_COMM", name: "CBUAE Commercial Cover Note", sub: "Standard UAE commercial cover note", prefix: "CN", lob: "commercial" },
      { id: "BANK_ASSIGN", name: "Mortgagee & Loss Payee Certificate (FAB / ENBD)", sub: "Commercial bank assignment & undertaking", prefix: "CN", lob: "commercial" },
      { id: "DED_MUNICIPAL", name: "Dubai DED & Municipal Evidence of Coverage", sub: "Trade license and municipal renewal proof", prefix: "CN", lob: "commercial" },
      { id: "MARINE_LOG", name: "Marine Cargo & Port Logistics Cover Note", sub: "For Dubai Customs and JAFZA clearance", prefix: "CN", lob: "marine" },
    ],
    quickFill: [
      { name: "Emirates NBD (Auto Finance)", address: "Baniyas Road, Deira, PO Box 777, Dubai, UAE", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "Dubai Roads and Transport Authority (RTA)", address: "Marrakech Street, Umm Ramool, Dubai, UAE", role: "Certificate Holder Only", lob: "motor" },
      { name: "First Abu Dhabi Bank (FAB)", address: "FAB Building, Khalifa Business Park, Abu Dhabi, UAE", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "DP World / Dubai Port Authority", address: "Jebel Ali Free Zone, Gate 4, Dubai, UAE", role: "Principal & Main Contractor", lob: "commercial" },
    ],
    formatCode: "UAE_CBUAE",
  },
  UK: {
    regionName: "United Kingdom",
    regulator: "Financial Conduct Authority (FCA)",
    flag: "🇬🇧",
    types: [
      { id: "UK_MOTOR", name: "Certificate of Motor Insurance (CMI)", sub: "Road Traffic Act 1988 & MID compliance", prefix: "CMI", lob: "motor" },
      { id: "EL_COMPULSORY", name: "Employers' Liability (EL) Compulsory Insurance", sub: "Compliant with Employers' Liability Act 1969", prefix: "EL", lob: "liability" },
      { id: "FCA_COC", name: "FCA Certificate of Currency", sub: "Standard UK statutory certificate of insurance", prefix: "COC", lob: "commercial" },
      { id: "PL_INDEMNITY", name: "Public & Products Liability (Indemnity to Principal)", sub: "With waiver of subrogation and principal indemnity", prefix: "COC", lob: "liability" },
    ],
    quickFill: [
      { name: "Barclays Bank PLC (Motor Finance)", address: "1 Churchill Place, Canary Wharf, London E14 5HP", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "Driver and Vehicle Licensing Agency (DVLA)", address: "Longview Road, Morriston, Swansea SA6 7JL", role: "Certificate Holder Only", lob: "motor" },
      { name: "Barclays Bank PLC (Commercial)", address: "1 Churchill Place, Canary Wharf, London E14 5HP", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "HSBC UK Bank PLC (Commercial)", address: "1 Centenary Square, Birmingham B1 1HQ", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "Commercial Property Landlord", address: "Registered Landlord & Managing Agent, UK", role: "Landlord / Property Owner", lob: "commercial" },
    ],
    formatCode: "UK_FCA",
  },
  US: {
    regionName: "United States",
    regulator: "ACORD Standard & State DOI Guidelines",
    flag: "🇺🇸",
    types: [
      { id: "ACORD_50", name: "ACORD 50 Auto ID Card (2-Up)", sub: "State motor vehicle financial responsibility cards", prefix: "AID", lob: "motor" },
      { id: "ACORD_25", name: "ACORD 25 Certificate of Liability Insurance", sub: "Standard US commercial general liability certificate", prefix: "ACD", lob: "liability" },
      { id: "ACORD_28", name: "ACORD 28 Evidence of Commercial Property Insurance", sub: "Named perils and building/equipment coverage", prefix: "ACD28", lob: "property" },
      { id: "ACORD_101", name: "ACORD 101 Additional Remarks Schedule", sub: "Endorsements, named insureds, and special conditions", prefix: "REM", lob: "commercial" },
      { id: "ADDL_INSURED", name: "Additional Insured Endorsement Certificate", sub: "CG 20 10 / CG 20 26 endorsement wording", prefix: "ACD", lob: "liability" },
    ],
    quickFill: [
      { name: "Ally Auto Finance / Chase Auto", address: "Auto Financing Division, Detroit, MI", role: "Hire Purchase Owner / Financier", lob: "motor" },
      { name: "State Department of Motor Vehicles (DMV)", address: "State Highway Patrol & DMV Licensing", role: "Certificate Holder Only", lob: "motor" },
      { name: "JPMorgan Chase Bank, N.A.", address: "270 Park Ave, New York, NY 10017", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "Bank of America, N.A.", address: "100 N Tryon St, Charlotte, NC 28255", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "Commercial Property Owner / Landlord", address: "Property Management & Leasing Office, USA", role: "Landlord / Property Owner", lob: "commercial" },
    ],
    formatCode: "US_ACORD",
  },
  GLOBAL: {
    regionName: "Global / Universal",
    regulator: "International ISO Insurance Standard",
    flag: "🌐",
    types: [
      { id: "GLOBAL_MOTOR", name: "International Motor Transit & Green Card Evidence", sub: "Cross-border vehicle liability & road traffic compliance", prefix: "CN", lob: "motor" },
      { id: "ISO_COC", name: "Universal ISO Certificate of Currency", sub: "Recognized internationally by commercial institutions", prefix: "COC", lob: "commercial" },
      { id: "CROSS_BORDER", name: "Multinational Evidence of Insurance", sub: "Worldwide territorial scope declaration", prefix: "COC", lob: "commercial" },
    ],
    quickFill: [
      { name: "International Commercial Bank", address: "Commercial Banking Division", role: "Mortgagee & Loss Payee", lob: "commercial" },
      { name: "Commercial Landlord & Freeholder", address: "Property Management Department", role: "Landlord / Property Owner", lob: "commercial" },
    ],
    formatCode: "GLOBAL",
  },
};

// ─── ISSUE CUSTOM CERTIFICATE MODAL (ENTERPRISE REGIONAL STUDIO) ────────────
function IssueCustomCertificateModal({
  policy,
  client,
  settings = {},
  onClose,
}) {
  const defaultCertSettings = settings?.certificateSettings || {};
  
  // Resolve current active region key
  const activeRegionKey = useMemo(() => {
    const reg = String(settings?.regionCode || settings?.regionPreset?.code || settings?.countryCode || client?.countryCode || "").toUpperCase();
    const regName = String(settings?.regionPreset?.name || settings?.region || client?.country || "").toUpperCase();
    const curr = String(settings?.currency || settings?.regionPreset?.currency || "").toUpperCase();

    if (reg === "MY" || regName.includes("MALAYSIA") || curr === "MYR") return "MY";
    if (reg === "SG" || regName.includes("SINGAPORE") || curr === "SGD") return "SG";
    if (reg === "IN" || regName.includes("INDIA") || curr === "INR") return "IN";
    if (reg === "AE" || reg === "UAE" || regName.includes("EMIRATES") || regName.includes("UAE") || curr === "AED") return "AE";
    if (reg === "UK" || reg === "GB" || regName.includes("UNITED KINGDOM") || regName.includes("AUSTRALIA") || curr === "GBP" || curr === "AUD") return "UK";
    if (reg === "US" || regName.includes("UNITED STATES") || curr === "USD") return "US";
    return "GLOBAL";
  }, [settings, client]);

  const regionConfig = REGIONAL_CERTIFICATE_CONFIG[activeRegionKey] || REGIONAL_CERTIFICATE_CONFIG.GLOBAL;

  const isMotorPolicy = useMemo(() => {
    return String(policy?.policyType || policy?.policy_type || policy?.planName || "").toLowerCase().includes("motor") ||
           String(policy?.policyType || policy?.policy_type || policy?.planName || "").toLowerCase().includes("auto") ||
           String(policy?.policyType || policy?.policy_type || policy?.planName || "").toLowerCase().includes("vehicle") ||
           Boolean(policy?.vehicles?.length) ||
           Boolean(policy?.vehicleInfo?.regNo);
  }, [policy]);

  const [certFilterTab, setCertFilterTab] = useState("recommended"); // "recommended" | "all"

  const recommendedTypes = useMemo(() => {
    if (isMotorPolicy) {
      return regionConfig.types.filter((t) => t.lob === "motor");
    }
    return regionConfig.types.filter((t) => t.lob !== "motor");
  }, [isMotorPolicy, regionConfig]);

  const visibleTypes = useMemo(() => {
    if (certFilterTab === "recommended" && recommendedTypes.length > 0) {
      return recommendedTypes;
    }
    return regionConfig.types;
  }, [certFilterTab, recommendedTypes, regionConfig]);

  const defaultTypeId = useMemo(() => {
    if (recommendedTypes.length > 0) return recommendedTypes[0].id;
    return regionConfig.types[0]?.id || "DEFAULT";
  }, [recommendedTypes, regionConfig]);
  
  // Cross-border / foreign override toggle
  const [showForeignFormats, setShowForeignFormats] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState(regionConfig.formatCode);
  const [selectedCertTypeId, setSelectedCertTypeId] = useState(defaultTypeId);

  // Synchronize selectedCertTypeId if it falls outside visibleTypes
  useEffect(() => {
    if (!visibleTypes.some((t) => t.id === selectedCertTypeId)) {
      if (visibleTypes[0]?.id) {
        setSelectedCertTypeId(visibleTypes[0].id);
      }
    }
  }, [visibleTypes, selectedCertTypeId]);

  const visibleQuickFills = useMemo(() => {
    if (!regionConfig.quickFill) return [];
    if (certFilterTab === "recommended") {
      if (isMotorPolicy) {
        return regionConfig.quickFill.filter((q) => q.lob === "motor" || !q.lob);
      }
      return regionConfig.quickFill.filter((q) => q.lob !== "motor");
    }
    return regionConfig.quickFill;
  }, [regionConfig, certFilterTab, isMotorPolicy]);
  
  // Beneficiary details
  const [certHolderName, setCertHolderName] = useState(defaultCertSettings.defaultHolderText || "To Whom It May Concern / Interested Parties");
  const [certHolderAddress, setCertHolderAddress] = useState("");
  const [holderRole, setHolderRole] = useState(isMotorPolicy ? "Hire Purchase Owner / Financier" : "Mortgagee & Loss Payee");
  const [noticeDays, setNoticeDays] = useState(30);

  // Statutory clauses & endorsements
  const [includeAddlInsured, setIncludeAddlInsured] = useState(defaultCertSettings.includeAddlInsured ?? true);
  const [includeSubrogationWaived, setIncludeSubrogationWaived] = useState(defaultCertSettings.includeSubrogationWaived ?? true);
  const [includeLossPayee, setIncludeLossPayee] = useState(defaultCertSettings.includeLossPayee ?? true);
  const [includeNonVitiation, setIncludeNonVitiation] = useState(true);
  const [includeCrossLiability, setIncludeCrossLiability] = useState(true);
  const [customRemarks, setCustomRemarks] = useState(defaultCertSettings.customRemarks || "");

  // Digital Verification QR Destination
  const [qrMode, setQrMode] = useState(defaultCertSettings?.qrSettings?.mode || "WHATSAPP");
  const [qrCustomUrl, setQrCustomUrl] = useState(defaultCertSettings?.qrSettings?.customUrl || "");
  const [showQrOptions, setShowQrOptions] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!policy) return null;

  const currentTypeObj = regionConfig.types.find((t) => t.id === selectedCertTypeId) || regionConfig.types[0];

  const handleApplyQuickFill = (preset) => {
    setCertHolderName(preset.name);
    setCertHolderAddress(preset.address);
    if (preset.role) setHolderRole(preset.role);
    if (preset.role === "Mortgagee & Loss Payee" || preset.role === "Hire Purchase Owner / Financier") {
      setIncludeLossPayee(true);
    } else if (preset.role === "Principal & Main Contractor") {
      setIncludeAddlInsured(true);
      setIncludeSubrogationWaived(true);
      setIncludeCrossLiability(true);
    }
  };

  const handleGenerate = () => {
    const options = {
      format: selectedFormat,
      certType: selectedCertTypeId,
      prefix: currentTypeObj?.prefix,
      certTypeTitle: currentTypeObj?.name,
      certificateHolderName: certHolderName,
      certificateHolderAddress: certHolderAddress,
      holderRole,
      noticeDays,
      includeAddlInsured,
      includeSubrogationWaived,
      includeLossPayee,
      includeNonVitiation,
      includeCrossLiability,
      remarks: customRemarks,
      qrSettings: {
        mode: qrMode,
        customUrl: qrCustomUrl,
        whatsappPhone: settings.phone,
      },
    };
    const html = generateCertificateOfCurrencyHtml(policy, client, settings, options);
    const certRef = resolveCertificateNumber(policy, settings, options);
    openPrintDocument(html, `Certificate_of_Insurance_${certRef}.pdf`);
    onClose();
  };

  const cleanPhone = (client?.phone || client?.mobile || "").replace(/[^0-9+]/g, "");

  const handleWhatsApp = () => {
    if (!cleanPhone) {
      showToast("No valid phone number found for this client.", "warning");
      return;
    }
    const certRef = resolveCertificateNumber(policy, settings, {
      format: selectedFormat,
      certType: selectedCertTypeId,
      prefix: currentTypeObj?.prefix,
    });
    const clientName = client?.name || client?.displayName || "Valued Policyholder";
    const agencyName = settings?.agencyName || settings?.brokerName || "PelSure";
    const msg = `Dear ${clientName},\n\nAttached is your official Certificate of Currency / Proof of Insurance (${certRef}) for Policy #${policy.policyNumber || policy.policyNo} with ${policy.carrier || policy.insurer}.\n\nDocument: ${currentTypeObj?.name}\nCertificate Holder: ${certHolderName} (${holderRole})\nCoverage Period: ${formatDisplayDate(policy.effectiveDate)} to ${formatDisplayDate(policy.expiryDate)}.\n\nBest regards,\n${agencyName}`;
    const url = `https://wa.me/${cleanPhone.replace("+", "")}?text=${encodeURIComponent(msg)}`;
    openExternalUrl(url);
    onClose();
  };

  const modalJsx = (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden text-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Jurisdiction Badge */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
              <Certificate size={22} weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-foreground text-base tracking-tight">Issue Official Certificate / Cover Note</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-primary/10 text-primary border border-primary/25">
                  <span>{regionConfig.flag}</span>
                  <span>{regionConfig.regionName}</span>
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Policy #{policy.policyNumber || policy.policyNo} &bull; {policy.carrier || policy.insurer} &bull; <span className="font-medium text-foreground/80">{regionConfig.regulator}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors border-none bg-transparent cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto max-h-[75vh]">
          {/* Section 1: Regional Statutory Document Class */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                Statutory Certificate Standard ({regionConfig.regionName})
              </label>
              <button
                type="button"
                onClick={() => setShowForeignFormats(!showForeignFormats)}
                className="text-[11px] font-medium text-primary hover:underline bg-transparent border-none p-0 cursor-pointer"
              >
                {showForeignFormats ? "Hide Foreign Formats" : "Switch to Cross-Border / Foreign Standard..."}
              </button>
            </div>

            {/* LOB Category Tab Switcher */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-muted/40 border border-border/60 w-fit">
              <button
                type="button"
                onClick={() => setCertFilterTab("recommended")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                  certFilterTab === "recommended"
                    ? "bg-card text-foreground shadow-xs border border-border"
                    : "bg-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {isMotorPolicy ? <Car size={13} className="text-primary" /> : <Buildings size={13} className="text-primary" />}
                <span>{isMotorPolicy ? "Motor Vehicle Suite (Recommended)" : "Commercial & Property Suite (Recommended)"}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-bold">
                  {recommendedTypes.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCertFilterTab("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                  certFilterTab === "all"
                    ? "bg-card text-foreground shadow-xs border border-border"
                    : "bg-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Stack size={13} />
                <span>All Classes (Advanced)</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-muted text-muted-foreground font-bold">
                  {regionConfig.types.length}
                </span>
              </button>
            </div>

            {/* Regional Native Document Types Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visibleTypes.map((type) => {
                const isSelected = selectedCertTypeId === type.id;
                return (
                  <div
                    key={type.id}
                    onClick={() => {
                      setSelectedCertTypeId(type.id);
                      setSelectedFormat(regionConfig.formatCode);
                      if (type.lob === "motor") {
                        setHolderRole("Hire Purchase Owner / Financier");
                      } else if (type.lob === "engineering") {
                        setHolderRole("Principal & Main Contractor");
                      } else if (type.lob === "property" || type.lob === "commercial") {
                        setHolderRole("Mortgagee & Loss Payee");
                      }
                    }}
                    className={`p-3 rounded-xl border transition-all cursor-pointer select-none flex flex-col justify-between gap-1 ${
                      isSelected
                        ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary/40"
                        : "border-border bg-background hover:border-border/80 hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-bold text-foreground leading-tight">{type.name}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {type.lob && (
                          <span className={`text-[9.5px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wider ${
                            type.lob === "motor"
                              ? "bg-sky-500/10 text-sky-500 border border-sky-500/20"
                              : type.lob === "marine"
                              ? "bg-cyan-500/10 text-cyan-500 border border-cyan-500/20"
                              : type.lob === "engineering"
                              ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                              : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                          }`}>
                            {type.lob}
                          </span>
                        )}
                        {isSelected && <Check size={14} className="text-primary shrink-0" weight="bold" />}
                      </div>
                    </div>
                    <span className="text-[10.5px] text-muted-foreground leading-snug">{type.sub}</span>
                  </div>
                );
              })}
            </div>

            {/* Cross-Class Notice when user selects non-motor class for motor policy */}
            {isMotorPolicy && currentTypeObj?.lob && currentTypeObj.lob !== "motor" && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs">
                <Warning size={15} className="shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Cross-Class Notice: </span>
                  You selected <strong>{currentTypeObj.name}</strong>. PelSure will render an authentic {currentTypeObj.lob} schedule with statutory cargo/works warranties rather than private car particulars.
                </div>
              </div>
            )}

            {/* Optional Foreign Standards Selector (for international trade) */}
            {showForeignFormats && (
              <div className="mt-2 p-3 rounded-xl border border-dashed border-border bg-muted/20 space-y-1.5 animate-in fade-in duration-150">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  International &amp; Cross-Border Formats
                </span>
                <DesignSystemSelect
                  value={selectedFormat}
                  onChange={setSelectedFormat}
                  options={[
                    { value: "MY_BNM", label: "🇲🇾 Malaysia PIAM / BNM Statutory Cover Note", sublabel: "Bank Negara Malaysia Standard" },
                    { value: "SG_MAS", label: "🇸🇬 Singapore GIA / MAS Statutory Cover Note", sublabel: "Monetary Authority of Singapore Standard" },
                    { value: "UAE_CBUAE", label: "🇦🇪 UAE CBUAE Commercial Cover Note", sublabel: "Central Bank of UAE Standard" },
                    { value: "IN_IRDAI", label: "🇮🇳 India IRDAI Section 64VB Cover Note", sublabel: "Section 64VB Insurance Act 1938" },
                    { value: "UK_FCA", label: "🇬🇧 UK & Commonwealth FCA Certificate", sublabel: "Financial Conduct Authority Standard" },
                    { value: "US_ACORD", label: "🇺🇸 US ACORD 25 Certificate of Liability", sublabel: "ACORD Standard Liability Certificate" },
                    { value: "GLOBAL", label: "🌐 Universal ISO Certificate of Currency", sublabel: "International Trade Standard" },
                  ]}
                />
              </div>
            )}
          </div>

          {/* Section 2: Quick-Fill Recognized Beneficiaries */}
          {visibleQuickFills.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                1-Click Quick Fill ({regionConfig.regionName} {isMotorPolicy && certFilterTab === "recommended" ? "Auto Financiers & JPJ" : "Banks & Authorities"})
              </label>
              <div className="flex flex-wrap gap-1.5">
                {visibleQuickFills.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleApplyQuickFill(preset)}
                    className="h-7 px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-[11px] font-medium text-foreground transition-colors cursor-pointer"
                  >
                    + {preset.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Section 3: Certificate Holder & Capacity */}
          <div className="space-y-3 p-4 rounded-xl border border-border bg-muted/10">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-foreground">Certificate Holder / Beneficiary Name</label>
                <input
                  type="text"
                  value={certHolderName}
                  onChange={(e) => setCertHolderName(e.target.value)}
                  placeholder="e.g. Maybank Islamic Berhad / Landlord Name"
                  className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Insurable Capacity</label>
                <DesignSystemSelect
                  value={holderRole}
                  onChange={setHolderRole}
                  options={[
                    { value: "Mortgagee & Loss Payee", label: "Mortgagee & Loss Payee", sublabel: "For Banks & Financiers" },
                    { value: "Hire Purchase Owner / Financier", label: "Hire Purchase Owner / Financier", sublabel: "For Motor Auto Finance" },
                    { value: "Landlord / Property Owner", label: "Landlord / Property Owner", sublabel: "For Building Owners" },
                    { value: "Principal & Main Contractor", label: "Principal & Main Contractor", sublabel: "For JKR / CIDB / Developers" },
                    { value: "Certificate Holder Only", label: "Certificate Holder Only", sublabel: "Third-Party / JPJ Proof" },
                    { value: "Joint Insured", label: "Joint Insured", sublabel: "Named Co-Insured" },
                  ]}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Official Address / Registered Location</label>
              <input
                type="text"
                value={certHolderAddress}
                onChange={(e) => setCertHolderAddress(e.target.value)}
                placeholder="e.g. Menara Maybank, 100 Jalan Tun Perak, 50050 Kuala Lumpur"
                className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Section 4: Statutory Endorsements & Notice Days */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                Statutory Endorsements &amp; Undertakings
              </label>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-[11px] text-muted-foreground">Cancellation Notice:</span>
                <DesignSystemSelect
                  value={noticeDays}
                  onChange={(val) => setNoticeDays(Number(val))}
                  size="sm"
                  className="w-44"
                  options={[
                    { value: 30, label: "30 Days Written Notice" },
                    { value: 14, label: "14 Days Notice" },
                    { value: 60, label: "60 Days Notice" },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setIncludeLossPayee(!includeLossPayee)}
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                  includeLossPayee
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/30"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
                    includeLossPayee ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 bg-transparent"
                  }`}
                >
                  {includeLossPayee && <Check size={11} weight="bold" />}
                </div>
                <span className="font-semibold text-xs text-foreground">Bankers' / Loss Payee</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeAddlInsured(!includeAddlInsured)}
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                  includeAddlInsured
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/30"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
                    includeAddlInsured ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 bg-transparent"
                  }`}
                >
                  {includeAddlInsured && <Check size={11} weight="bold" />}
                </div>
                <span className="font-semibold text-xs text-foreground">Indemnity to Principal</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeSubrogationWaived(!includeSubrogationWaived)}
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                  includeSubrogationWaived
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/30"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
                    includeSubrogationWaived ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 bg-transparent"
                  }`}
                >
                  {includeSubrogationWaived && <Check size={11} weight="bold" />}
                </div>
                <span className="font-semibold text-xs text-foreground">Waiver of Subrogation</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeNonVitiation(!includeNonVitiation)}
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                  includeNonVitiation
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/30"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
                    includeNonVitiation ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 bg-transparent"
                  }`}
                >
                  {includeNonVitiation && <Check size={11} weight="bold" />}
                </div>
                <span className="font-semibold text-xs text-foreground">Non-Vitiation Clause</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeCrossLiability(!includeCrossLiability)}
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-all sm:col-span-2 ${
                  includeCrossLiability
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/30"
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
                    includeCrossLiability ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 bg-transparent"
                  }`}
                >
                  {includeCrossLiability && <Check size={11} weight="bold" />}
                </div>
                <span className="font-semibold text-xs text-foreground">Cross Liability Provision (Each Party Insured)</span>
              </button>
            </div>
          </div>

          {/* Section 5: Custom Operations Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Special Risk Description / Operations Scope</label>
            <textarea
              value={customRemarks}
              onChange={(e) => setCustomRemarks(e.target.value)}
              rows={2}
              placeholder="Leave blank for automatic statutory text or enter project site / warehouse operations description..."
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-primary placeholder:text-muted-foreground resize-y leading-relaxed"
            />
          </div>

          {/* Section 6: Digital Verification QR Code Target */}
          <div className="pt-2 border-t border-border/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-foreground">Digital Verification QR Code</span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  ({qrMode === "WEBSITE" ? "Opens Agency Website" : qrMode === "DIGITAL_CARD" ? "Offline Encrypted Summary" : "Opens WhatsApp Concierge"})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowQrOptions(!showQrOptions)}
                className="text-xs text-primary hover:underline font-medium cursor-pointer border-none bg-transparent"
              >
                {showQrOptions ? "Hide QR Settings" : "Customize QR Destination"}
              </button>
            </div>

            {showQrOptions && (
              <div className="mt-2.5 p-3.5 rounded-xl border border-border bg-muted/20 space-y-3 animate-in fade-in duration-150">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Action when QR Code is scanned on Phone:</label>
                  <DesignSystemSelect
                    value={qrMode}
                    onChange={setQrMode}
                    options={[
                      {
                        value: "WHATSAPP",
                        label: "WhatsApp Broker Support (Default)",
                        sublabel: "1-Tap WhatsApp chat with broker",
                        icon: <WhatsappLogo size={15} weight="fill" className="text-foreground shrink-0" />,
                      },
                      {
                        value: "WEBSITE",
                        label: "Agency Website / Verification Portal",
                        sublabel: "Opens agency website or custom verification link",
                        icon: <Globe size={15} weight="bold" className="text-foreground shrink-0" />,
                      },
                      {
                        value: "DIGITAL_CARD",
                        label: "Digital Offline Verification Token",
                        sublabel: "Displays encrypted text record directly on phone",
                        icon: <QrCode size={15} weight="bold" className="text-foreground shrink-0" />,
                      },
                      {
                        value: "PHONE",
                        label: "Direct Phone Call",
                        sublabel: "Dials broker support line directly",
                        icon: <Phone size={15} weight="fill" className="text-foreground shrink-0" />,
                      },
                    ]}
                  />
                </div>

                {(qrMode === "WEBSITE" || qrMode === "CUSTOM") && (
                  <div className="space-y-1 animate-in fade-in duration-150">
                    <label className="text-xs font-medium text-foreground">Custom Destination URL / Portal Link:</label>
                    <input
                      type="text"
                      value={qrCustomUrl}
                      onChange={(e) => setQrCustomUrl(e.target.value)}
                      placeholder="e.g. https://myagency.com/verify?ref={policyNo}"
                      className="w-full h-8.5 rounded-xl border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary font-mono"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Supports placeholders: <code>{`{policyNo}`}</code>, <code>{`{clientName}`}</code>, <code>{`{certNo}`}</code>
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-border px-6 py-4 bg-muted/20 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {cleanPhone && (
              <button
                type="button"
                onClick={handleWhatsApp}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 text-xs font-semibold transition-colors cursor-pointer"
              >
                <WhatsappLogo size={14} weight="fill" />
                <span>Send WhatsApp</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleGenerate}
              className="inline-flex items-center gap-1.5 h-8 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 shadow-sm transition-all cursor-pointer border-none"
            >
              <Printer size={14} />
              <span>Generate &amp; Print Certificate</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}

// ─── Client Policy Action Menu (Floating Portal Kebab) ───────────────────────
function ClientPolicyActionMenu({ policy, onPrint, onEndorse }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const toggle = (e) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const menuHeight = 110;
      if (spaceBelow < menuHeight) {
        setCoords({
          top: Math.max(10, rect.top - menuHeight - 4),
          left: Math.max(10, rect.right - 200),
        });
      } else {
        setCoords({
          top: rect.bottom + 4,
          left: Math.max(10, rect.right - 200),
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
              width: 200,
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
                onPrint?.(policy);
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
                onEndorse?.(policy);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-purple-500/10 hover:text-purple-400 transition-colors cursor-pointer font-medium"
            >
              <NotePencil size={15} className="text-purple-400 shrink-0" />
              <span className="text-purple-400">Endorse Policy (MTA)</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}

// ─── 4. POLICIES TAB (ENTERPRISE DUAL-REFERENCE POLICY BOOK) ──────────────────
function PoliciesTab({
  client,
  policies = [],
  fmt = (v) => `$${v}`,
  onPrintPolicy,
  onSelectPolicy,
  onUpdatePolicy,
  onEndorsePolicy,
}) {
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const clientPolicies = useMemo(() => {
    return Array.isArray(policies)
      ? policies
          .filter((p) => p && p.clientId === client?.id)
          .sort((a, b) => new Date(b.effectiveDate || b.createdAt || 0) - new Date(a.effectiveDate || a.createdAt || 0))
      : [];
  }, [policies, client?.id]);

  // Aggregate metrics
  const metrics = useMemo(() => {
    let totalInForcePremium = 0;
    let activeCount = 0;
    let expiringSoonCount = 0;
    const now = new Date();

    clientPolicies.forEach((p) => {
      const gross = Number(p.premium ?? p.premiumAmount ?? p.annualPremium ?? 0);
      const isAct = (p.status || "Active").toLowerCase() === "active";
      if (isAct) {
        activeCount += 1;
        totalInForcePremium += gross;
      }
      if (p.expiryDate) {
        const exp = new Date(p.expiryDate);
        const days = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));
        if (days >= 0 && days <= 60) {
          expiringSoonCount += 1;
        }
      }
    });

    return { totalInForcePremium, activeCount, expiringSoonCount, totalCount: clientPolicies.length };
  }, [clientPolicies]);

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-background p-6 lg:p-8 space-y-6">
      {/* ── Header Bar ── */}
      <div className="flex items-center justify-between border-b border-border pb-4 gap-4 w-full">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-foreground tracking-tight">Active Underwritten Policies</h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              <ShieldCheck size={13} weight="bold" /> {clientPolicies.length} {clientPolicies.length === 1 ? "Policy" : "Policies"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Client underwritten policy portfolio, carrier bound contract numbers, and coverage schedules.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Active Contracts: <strong className="text-emerald-500">{metrics.activeCount}</strong>
          </span>
        </div>
      </div>

      {/* ── Top Summary KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 lg:gap-4 w-full">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">Total In-Force Book</p>
          <p className="text-xl font-bold text-foreground tracking-tight whitespace-nowrap">{fmt(metrics.totalInForcePremium)}</p>
          <p className="text-[11px] text-muted-foreground truncate">Active underwritten annual premium</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">In-Force Policies</p>
          <p className="text-xl font-bold text-emerald-500 tracking-tight whitespace-nowrap">{metrics.activeCount} Active</p>
          <p className="text-[11px] text-muted-foreground truncate">
            {metrics.totalCount} total historical contracts
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">Renewal Pipeline</p>
          <p className="text-xl font-bold text-amber-500 tracking-tight whitespace-nowrap">{metrics.expiringSoonCount} Expiring Soon</p>
          <p className="text-[11px] text-muted-foreground truncate">Renewals due within next 60 days</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">Portfolio Status</p>
          <div className="flex items-center gap-1.5 pt-0.5 whitespace-nowrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <CheckCircle size={13} weight="bold" /> Good Standing
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground truncate">All statutory coverage compliant</p>
        </div>
      </div>

      {/* ── Policies Table / Empty State ── */}
      {clientPolicies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 rounded-2xl border border-dashed border-border bg-card/40 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-muted/40 border border-border flex items-center justify-center text-muted-foreground">
            <ShieldCheck size={24} weight="duotone" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">No Policies In Force</h3>
            <p className="text-xs text-muted-foreground max-w-md mt-1">
              Create a quote and bind it to issue the client’s first active policy schedule and carrier contract.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm w-full">
          <div className="overflow-x-auto w-full">
            <table className="w-full min-w-[960px] text-xs text-left border-collapse table-auto">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[170px]">Policy & Docket Ref</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[170px]">Carrier & Bound Policy #</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[150px]">Coverage Line</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[180px]">Policy Period (Term)</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[120px] text-right">Gross Premium</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[110px] text-center">Status</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[100px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clientPolicies.map((p) => {
                  const polNo = p.policyNumber || p.policyNo || `POL-${p.id?.slice(0, 6)}`;
                  const carrierPolNo = p.carrierPolicyNo || p.data?.carrierPolicyNo || "";
                  const carrierName = p.carrier || p.insurer || p.insurerName || "Underwriter";
                  const planName = p.planName || p.policyType || p.coverage || "Commercial Policy";
                  const gross = Number(p.premium ?? p.premiumAmount ?? p.annualPremium ?? 0);
                  const status = p.status || "Active";
                  const effFormatted = formatDisplayDate(p.effectiveDate || p.startDate);
                  const expFormatted = formatDisplayDate(p.expiryDate || p.endDate);

                  return (
                    <tr
                      key={p.id}
                      onClick={() => onSelectPolicy?.(p)}
                      className="hover:bg-muted/20 transition-colors cursor-pointer"
                    >
                      {/* 1. Policy & Docket Ref */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground text-sm tracking-tight whitespace-nowrap">{polNo}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyToClipboard(polNo, `pol-${p.id}`);
                              }}
                              className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded hover:bg-muted border-none bg-transparent cursor-pointer"
                              title="Copy Policy Number"
                            >
                              {copiedId === `pol-${p.id}` ? (
                                <Check size={14} className="text-emerald-500 font-bold" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono whitespace-nowrap">
                            <span className="font-medium">Docket:</span>
                            <span className="text-foreground/80 font-semibold">{p.policyNumber || p.id?.slice(0, 8)}</span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Carrier & Bound Policy # */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="font-bold text-foreground text-sm whitespace-nowrap">{carrierName}</div>
                          <div className="flex items-center text-xs font-mono">
                            {carrierPolNo ? (
                              <span className="text-primary font-semibold whitespace-nowrap">
                                Carrier Pol: {carrierPolNo}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingPolicy(p);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] text-amber-500 hover:text-amber-400 font-medium cursor-pointer border-none bg-transparent p-0"
                              >
                                <span>+ Record Carrier Pol #</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 3. Coverage Line */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-muted/80 text-foreground border border-border whitespace-nowrap">
                            {planName}
                          </span>
                          <div className="text-xs text-muted-foreground whitespace-nowrap">
                            Plan: Standard Comprehensive
                          </div>
                        </div>
                      </td>

                      {/* 4. Policy Period (Term) */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="font-semibold text-foreground text-xs whitespace-nowrap">
                            {effFormatted} <span className="text-muted-foreground font-normal">to</span> {expFormatted}
                          </div>
                          <div className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md border border-border/50 whitespace-nowrap">
                            <Clock size={11} className="text-primary" />
                            <span>1 Year Coverage Term</span>
                          </div>
                        </div>
                      </td>

                      {/* 5. Gross Premium */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div className="font-bold text-foreground text-sm whitespace-nowrap">{fmt(gross)}</div>
                          <div className="text-xs text-muted-foreground whitespace-nowrap">
                            {(() => {
                              const plan = String(p.paymentPlan || p.payment_plan || (p.data && typeof p.data === "object" ? p.data.paymentPlan : "") || "").toUpperCase();
                              const isFinanced = plan && plan !== "LUMP_SUM" && plan !== "ANNUAL" && !plan.includes("LUMP");
                              if (isFinanced) {
                                return p.paymentTerms || p.payment_terms || (p.data && typeof p.data === "object" ? p.data.paymentTerms : "") || "Monthly Financing";
                              }
                              return "Annual Premium";
                            })()}
                          </div>
                        </div>
                      </td>

                      {/* 6. Status */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap ${
                            status.toLowerCase() === "active"
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                              : status.toLowerCase().includes("expir")
                              ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                              : status.toLowerCase().includes("cancel")
                              ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              status.toLowerCase() === "active"
                                ? "bg-emerald-500"
                                : status.toLowerCase().includes("expir")
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                          />
                          {status}
                        </span>
                      </td>

                      {/* 7. Quick Actions + Kebab Overflow */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectPolicy?.(p);
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                            title="View Full Policy Details"
                          >
                            <Eye size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingPolicy(p);
                            }}
                            className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                            title="Edit Carrier Reference & Bound Policy #"
                          >
                            <PencilSimple size={15} />
                          </button>

                          <ClientPolicyActionMenu
                            policy={p}
                            onPrint={onPrintPolicy}
                            onEndorse={onEndorsePolicy}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Carrier Reference & Invoice Modal ── */}
      {editingPolicy && (
        <CarrierInvoiceModal
          policy={editingPolicy}
          client={client}
          fmt={fmt}
          onClose={() => setEditingPolicy(null)}
          onSave={async (updatedData, attachedDoc) => {
            if (typeof onUpdatePolicy === "function") {
              await onUpdatePolicy(editingPolicy.id, updatedData);
            }
            setEditingPolicy(null);
          }}
        />
      )}
    </div>
  );
}

// ─── 6. CLAIMS TAB (ENTERPRISE LOSS REGISTER & ADJUDICATION) ──────────────────
function parseClaimIncidentData(claim) {
  if (!claim) return { incidentType: "", lossTime: "", description: "", lossLocation: "", summary: "", structured: null };

  let structured = null;
  const rawRemarks = claim.remarks;
  const rawDesc = claim.description;

  const candidates = [rawRemarks, rawDesc];
  for (const c of candidates) {
    if (typeof c === "object" && c !== null) {
      structured = c;
      break;
    }
    if (typeof c === "string" && c.trim().startsWith("{") && c.trim().endsWith("}")) {
      try {
        structured = JSON.parse(c);
        break;
      } catch {
        // continue
      }
    }
  }

  const incidentType = claim.incidentType || structured?.incidentType || "";
  const lossTime = claim.lossTime || structured?.lossTime || "";
  const lossLocation = claim.lossLocation || structured?.lossLocation || structured?.premiseAddress || "";

  let description = "";
  if (typeof rawDesc === "string" && !rawDesc.trim().startsWith("{")) {
    description = rawDesc.trim();
  }
  if (!description && structured) {
    description = structured.remarks || structured.description || structured.lossDescription || structured.notes || "";
  }
  if (!description && typeof rawRemarks === "string" && !rawRemarks.trim().startsWith("{")) {
    description = rawRemarks.trim();
  }

  let summary = "";
  if (description) {
    summary = description;
  } else if (incidentType) {
    summary = incidentType + (lossTime ? ` (${lossTime})` : "");
  } else if (lossLocation) {
    summary = `Location: ${lossLocation}`;
  }

  const policeReport = structured?.policeReport || structured?.hasReport || false;
  const reportNo = structured?.reportNo || structured?.policeStation || "";
  const driverName = structured?.driver?.name || structured?.driverName || "";
  const thirdPartyPlate = structured?.thirdParty?.plateNo || "";
  const thirdPartyInsurer = structured?.thirdParty?.insurer || "";
  const workshopName = structured?.workshop?.name || structured?.repairerName || "";
  const estimateNo = structured?.workshop?.estimateNo || "";

  return {
    incidentType,
    lossTime,
    description,
    lossLocation,
    policeReport,
    reportNo,
    driverName,
    thirdPartyPlate,
    thirdPartyInsurer,
    workshopName,
    estimateNo,
    summary,
    structured,
  };
}

function ClaimsTab({
  client,
  claims = [],
  policies = [],
  settings = {},
  fmt = (v) => `$${v}`,
  onAddClaim,
  onUpdateClaim,
  onDeleteClaim,
}) {
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const clientClaims = useMemo(() => {
    return Array.isArray(claims)
      ? claims
          .filter((c) => c && c.clientId === client?.id)
          .sort((a, b) => new Date(b.filedDate || b.createdAt || 0) - new Date(a.filedDate || a.createdAt || 0))
      : [];
  }, [claims, client?.id]);

  // Aggregate metrics
  const metrics = useMemo(() => {
    let totalIncurred = 0;
    let settledAmount = 0;
    let settledCount = 0;
    let pendingCount = 0;

    clientClaims.forEach((c) => {
      const amt = Number(c.claimAmount ?? c.amount ?? 0);
      totalIncurred += amt;
      const st = (c.status || "Submitted").toLowerCase();
      if (st === "settled" || st === "closed") {
        settledAmount += Number(c.settledAmount ?? amt);
        settledCount += 1;
      } else if (st === "rejected") {
        // rejected
      } else {
        pendingCount += 1;
      }
    });

    return {
      totalIncurred,
      settledAmount,
      settledCount,
      pendingCount,
      totalCount: clientClaims.length,
    };
  }, [clientClaims]);

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handlePrintClaim = (claim) => {
    const matchedPolicy = (policies || []).find(
      (p) => p && (p.id === claim.policyId || p.policyNumber === claim.policyNumber || p.policyNo === claim.policyNumber)
    );
    const enrichedClaim = {
      ...claim,
      policyNumber: matchedPolicy?.policyNumber || matchedPolicy?.policyNo || claim.policyNumber || claim.policyNo || "—",
      insurer: matchedPolicy?.carrier || matchedPolicy?.insurer || claim.insurer || claim.carrier || "Underwriter",
      claimAmount: claim.claimAmount ?? claim.amount ?? 0,
      incidentDate: claim.filedDate || claim.lossDate || claim.dateOfLoss || claim.createdAt,
      claimType: claim.claimType || matchedPolicy?.policyType || claim.policyType || "General",
    };
    const html = generateClaimVoucherHtml(enrichedClaim, client, settings);
    const claimRef = claim.claimNumber || claim.claimNo || "CLM";
    openPrintDocument(html, `Claim_Voucher_${claimRef}.pdf`);
  };

  return (
    <div className="flex min-h-full flex-col bg-background p-5 lg:p-6 space-y-6">
      {/* ── Top Header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap pb-1">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-foreground tracking-tight">Claims Portfolio</h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              <ShieldCheck size={13} weight="bold" />
              {clientClaims.length} {clientClaims.length === 1 ? "Claim Record" : "Claim Records"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Loss register, incident documentation, insurer adjudication status, and settlement vouchers.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddClaim}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 shadow-sm transition-all cursor-pointer border-none"
        >
          <Plus size={14} weight="bold" />
          <span>File New Claim</span>
        </button>
      </div>

      {/* ── Top Executive KPI Ribbon ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full">
        {/* Card 1: Total Incurred Losses */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Total Claims Incurred</p>
          <p className="text-xl font-bold text-foreground tracking-tight">{fmt(metrics.totalIncurred)}</p>
          <p className="text-[11px] text-muted-foreground">Cumulative client loss filings</p>
        </div>

        {/* Card 2: Settled & Recovered */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Settled & Recovered</p>
          <p className="text-xl font-bold text-emerald-500 tracking-tight">{fmt(metrics.settledAmount)}</p>
          <p className="text-[11px] text-emerald-500 font-medium">
            {metrics.settledCount} of {metrics.totalCount} claims paid out
          </p>
        </div>

        {/* Card 3: Open / Under Review */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Active Loss Adjudication</p>
          <p className="text-xl font-bold text-foreground tracking-tight">{metrics.pendingCount} Active</p>
          <p className="text-[11px] text-amber-500 font-medium">
            {metrics.pendingCount > 0 ? "Pending insurer review" : "Zero open loss reserves"}
          </p>
        </div>

        {/* Card 4: Loss Standing */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Loss Ratio & Standing</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <p className="text-sm font-bold text-foreground">
              {metrics.totalIncurred === 0 ? "Clean Record" : "Standard Rating"}
            </p>
          </div>
          <p className="text-[11px] text-muted-foreground">Adjudication history verified</p>
        </div>
      </div>

      {/* ── Claims Ledger / Table ── */}
      {clientClaims.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-muted/40 text-muted-foreground flex items-center justify-center mx-auto border border-border">
            <ShieldCheck size={24} />
          </div>
          <h3 className="text-sm font-bold text-foreground">No Claims on File</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            This client has an impeccable loss history with zero recorded incident claims or loss dockets.
          </p>
          <button
            type="button"
            onClick={onAddClaim}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer border-none"
          >
            <Plus size={13} weight="bold" />
            <span>Record Incident Claim</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Claim Docket & Policy</th>
                  <th className="py-3 px-4">Incident & Loss Category</th>
                  <th className="py-3 px-4">Loss / Filed Date</th>
                  <th className="py-3 px-4">Claimed Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {clientClaims.map((claim) => {
                  const claimNo = claim.claimNumber || claim.claimNo || `CLM-${claim.id?.slice(0, 6)}`;
                  const matchedPolicy = (policies || []).find(
                    (p) => p && (p.id === claim.policyId || p.policyNumber === claim.policyNumber || p.policyNo === claim.policyNumber)
                  );
                  const policyNo = matchedPolicy?.policyNumber || matchedPolicy?.policyNo || claim.policyNumber || "POL-Docket";
                  const carrier = matchedPolicy?.carrier || matchedPolicy?.insurer || claim.insurer || claim.carrier || "Underwriter";
                  const claimType = claim.claimType || claim.type || "Loss Incident";
                  const amount = Number(claim.claimAmount ?? claim.amount ?? 0);
                  const filedFormatted = formatDisplayDate(claim.filedDate || claim.lossDate || claim.dateOfLoss || claim.createdAt);
                  const settledFormatted = claim.settledDate ? formatDisplayDate(claim.settledDate) : null;
                  const status = claim.status || "Submitted";
                  const incidentData = parseClaimIncidentData(claim);

                  const getStatusStyle = (st) => {
                    const s = String(st || "").toLowerCase();
                    if (s === "settled" || s === "approved") {
                      return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
                    }
                    if (s === "rejected") {
                      return "bg-rose-500/10 text-rose-500 border-rose-500/20";
                    }
                    if (s === "closed") {
                      return "bg-muted text-muted-foreground border-border";
                    }
                    return "bg-amber-500/10 text-amber-500 border-amber-500/20";
                  };

                  return (
                    <tr
                      key={claim.id}
                      className="hover:bg-muted/20 transition-colors group cursor-pointer"
                      onClick={() => setSelectedClaim(claim)}
                    >
                      {/* Column 1: Claim Docket & Policy */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-foreground text-xs">{claimNo}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(claimNo, claim.id);
                            }}
                            className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded hover:bg-muted border-none bg-transparent cursor-pointer"
                            title="Copy Claim Number"
                          >
                            {copiedId === claim.id ? <Check size={13} className="text-emerald-500 font-bold" /> : <Copy size={13} />}
                          </button>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Policy: <strong className="text-foreground">{policyNo}</strong> • {carrier}
                        </p>
                      </td>

                      {/* Column 2: Incident & Loss Category */}
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-foreground text-xs">{claimType}</p>
                        {incidentData.summary && (
                          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1 max-w-xs" title={incidentData.summary}>
                            {incidentData.summary}
                          </p>
                        )}
                      </td>

                      {/* Column 3: Loss / Filed Date */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <p className="font-medium text-foreground">
                            {formatDisplayDate(claim.lossDate || claim.filedDate || claim.claimDate || claim.createdAt)}
                          </p>
                          {settledFormatted ? (
                            <p className="text-[10px] text-emerald-500 font-medium">
                              Settled: {settledFormatted}
                            </p>
                          ) : claim.filedDate && claim.lossDate && String(claim.filedDate).slice(0, 10) !== String(claim.lossDate).slice(0, 10) ? (
                            <div className="flex flex-col text-[10px] text-muted-foreground">
                              <span>Filed: <strong className="text-foreground/90 font-medium">{formatDisplayDate(claim.filedDate)}</strong></span>
                              {claim.reportDate && String(claim.reportDate).slice(0, 10) !== String(claim.filedDate).slice(0, 10) && (
                                <span className="text-[9px] text-muted-foreground/70">Notice: {formatDisplayDate(claim.reportDate)}</span>
                              )}
                            </div>
                          ) : (
                            <p className="text-[10px] text-amber-500/90 font-medium">Under adjudication</p>
                          )}
                        </div>
                      </td>

                      {/* Column 4: Claimed Amount & Financial State */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <p className="font-bold text-foreground text-xs">{fmt(amount)}</p>
                          {String(status).toLowerCase() === "settled" ? (
                            <p className="text-[10px] text-emerald-500 font-medium">
                              Payout: {fmt(Number(claim.settledAmount || amount))}
                            </p>
                          ) : Number(claim.reserveAmount) > 0 ? (
                            <p className="text-[10px] text-muted-foreground">
                              Reserve: {fmt(Number(claim.reserveAmount))}
                            </p>
                          ) : (
                            <p className="text-[10px] text-amber-500 font-medium">Pending</p>
                          )}
                        </div>
                      </td>

                      {/* Column 5: Status */}
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusStyle(status)}`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          {status}
                        </span>
                      </td>

                      {/* Column 6: Actions (Icon-Only Enterprise Standards) */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePrintClaim(claim)}
                            className="w-7 h-7 rounded-lg border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center transition-colors cursor-pointer"
                            title="Print Official Claim Voucher"
                          >
                            <Printer size={14} className="text-primary" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedClaim(claim)}
                            className="w-7 h-7 rounded-lg border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center transition-colors cursor-pointer"
                            title="Inspect & Adjudicate Claim"
                          >
                            <Eye size={14} />
                          </button>
                          {onDeleteClaim && (
                            <button
                              type="button"
                              onClick={() => onDeleteClaim(claim)}
                              className="w-7 h-7 rounded-lg border border-border bg-card hover:bg-rose-500/10 hover:border-rose-500/30 text-muted-foreground hover:text-rose-500 flex items-center justify-center transition-colors cursor-pointer"
                              title="Audit Governance & Close Guard"
                            >
                              <Trash size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Claim Inspector Modal ── */}
      {selectedClaim && (
        <ClaimInspectorModal
          claim={selectedClaim}
          client={client}
          policies={policies}
          settings={settings}
          fmt={fmt}
          onUpdateClaim={async (updated) => {
            if (typeof onUpdateClaim === "function") {
              await onUpdateClaim(updated);
              setSelectedClaim((prev) => (prev ? { ...prev, ...updated } : null));
            }
          }}
          onPrint={() => handlePrintClaim(selectedClaim)}
          onClose={() => setSelectedClaim(null)}
        />
      )}
    </div>
  );
}

// ─── CLAIM INSPECTOR MODAL (WIDE ENTERPRISE ADJUDICATION DOSSIER) ───────────────
function ClaimInspectorModal({
  claim,
  client,
  policies = [],
  settings = {},
  fmt = (v) => `$${v}`,
  onUpdateClaim,
  onPrint,
  onClose,
}) {
  const [copiedId, setCopiedId] = useState(null);
  const [status, setStatus] = useState(claim?.status || "Submitted");
  const [settledAmountInput, setSettledAmountInput] = useState(
    claim?.settledAmount != null && Number(claim.settledAmount) > 0
      ? String(claim.settledAmount)
      : String(claim?.claimAmount ?? claim?.amount ?? "")
  );
  const [settledDateInput, setSettledDateInput] = useState(
    claim?.settledDate
      ? String(claim.settledDate).slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  if (!claim) return null;

  const claimNo = claim.claimNumber || claim.claimNo || `CLM-${claim.id?.slice(0, 6)}`;
  const sourceRef = claim.sourceRecordId || claim.source_record_id || null;
  const matchedPolicy = (policies || []).find(
    (p) => p && (p.id === claim.policyId || p.policyNumber === claim.policyNumber || p.policyNo === claim.policyNumber || p.carrierPolicyNo === claim.policyNumber)
  );
  const policyNo = matchedPolicy?.policyNumber || matchedPolicy?.policyNo || claim.policyNumber || "POL-Docket";
  const carrierPolicyNo = matchedPolicy?.carrierPolicyNo || matchedPolicy?.data?.carrierPolicyNo || claim.carrierPolicyNo || "";
  const carrier = matchedPolicy?.carrier || matchedPolicy?.insurer || claim.insurer || claim.carrier || "Underwriter";
  const claimType = claim.claimType || claim.type || matchedPolicy?.policyType || "Loss Incident";
  
  // Financial valuations
  const amount = Number(claim.claimAmount ?? claim.amount ?? 0);
  const reserveAmt = Number(claim.reserveAmount ?? 0);
  const recoveryAmt = Number(claim.recoveryAmount ?? 0);
  const currentSettledAmt = Number(claim.settledAmount ?? 0);

  const isSettled = String(status || "").toLowerCase() === "settled" || String(status || "").toLowerCase() === "closed";
  const isOriginalSettled = String(claim.status || "").toLowerCase() === "settled" || String(claim.status || "").toLowerCase() === "closed";

  const displayedSettledPayout = isOriginalSettled
    ? (currentSettledAmt > 0 ? currentSettledAmt : amount)
    : (isSettled ? (Number(settledAmountInput) || amount) : 0);

  const netExposure = isSettled
    ? Math.max(0, displayedSettledPayout - recoveryAmt)
    : Math.max(0, (reserveAmt > 0 ? reserveAmt : amount) - recoveryAmt);

  // 4-Stage Chronological Dates
  const lossDateFormatted = formatDisplayDate(claim.lossDate || claim.filedDate || claim.claimDate);
  const reportDateFormatted = formatDisplayDate(claim.reportDate || claim.filedDate || claim.lossDate);
  const filedDateFormatted = formatDisplayDate(claim.filedDate || claim.claimDate || claim.lossDate || claim.createdAt);
  const settledDateFormatted = claim.settledDate
    ? formatDisplayDate(claim.settledDate)
    : isSettled
      ? formatDisplayDate(settledDateInput)
      : "Pending Adjudication";

  const incidentData = parseClaimIncidentData(claim);

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSaveClaim = async (overrideStatus = status) => {
    if (typeof onUpdateClaim !== "function") return;
    setIsSaving(true);
    try {
      const willBeSettled = String(overrideStatus || "").toLowerCase() === "settled" || String(overrideStatus || "").toLowerCase() === "closed";
      const payload = {
        ...claim,
        status: overrideStatus,
        settledAmount: willBeSettled ? Number(settledAmountInput || amount) : 0,
        settledDate: willBeSettled ? (settledDateInput || claim.settledDate || new Date().toISOString()) : null,
      };
      await onUpdateClaim(payload);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusSelect = (st) => {
    setStatus(st);
    if (st === "Settled" && (!settledAmountInput || Number(settledAmountInput) === 0)) {
      setSettledAmountInput(String(amount));
    }
    handleSaveClaim(st);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[94vh] rounded-2xl border border-border/80 bg-[#0f172a] shadow-2xl flex flex-col overflow-hidden text-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Dialog Header ── */}
        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4 bg-muted/20 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
              <ShieldCheck size={24} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono font-bold text-foreground text-lg tracking-tight">{claimNo}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(claimNo, "modal-claim")}
                  className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded-md hover:bg-muted border-none bg-transparent cursor-pointer"
                  title="Copy Claim Docket"
                >
                  {copiedId === "modal-claim" ? <Check size={14} className="text-emerald-500 font-bold" /> : <Copy size={14} />}
                </button>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  isSettled
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : status === "Approved"
                      ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                      : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                }`}>
                  {status}
                </span>
                {sourceRef && (
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-muted/50 text-muted-foreground border border-border/60" title="Legacy Migration Source ID">
                    Ref: {sourceRef}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 truncate flex items-center gap-1.5 flex-wrap">
                <span>Underwritten by <strong className="text-foreground">{carrier}</strong></span>
                <span>•</span>
                <span>Policy #{policyNo}</span>
                {carrierPolicyNo ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20">
                    Carrier: {carrierPolicyNo}
                  </span>
                ) : null}
                <span>•</span>
                <span>Class: <span className="text-primary font-medium">{claimType}</span></span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onPrint && (
              <button
                type="button"
                onClick={() => {
                  onPrint({
                    ...claim,
                    policyNumber: policyNo,
                    carrierPolicyNo,
                  });
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-card border border-border hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                title="Print Official Claim Voucher"
              >
                <Printer size={14} className="text-primary" />
                <span>Print Voucher</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors border-none bg-transparent cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Dialog Body ── */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 min-h-0">

          {/* 1. Five-Card Executive Financial Ribbon */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl border border-border bg-card p-4 space-y-1 shadow-xs">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Gross Claim Loss</p>
              <p className="text-xl font-bold text-foreground tracking-tight">{fmt(amount)}</p>
              <p className="text-[11px] text-muted-foreground">Original loss filing</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1 shadow-xs">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Loss Reserve</p>
              <p className="text-xl font-bold text-amber-400 tracking-tight">{fmt(reserveAmt)}</p>
              <p className="text-[11px] text-amber-400/80 font-medium">Actuarial reserve held</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1 shadow-xs">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Salvage & Recovery</p>
              <p className="text-xl font-bold text-blue-400 tracking-tight">{fmt(recoveryAmt)}</p>
              <p className="text-[11px] text-blue-400/80 font-medium">Subrogation & salvage</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1 shadow-xs">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Settled Payout</p>
              <p className={`text-xl font-bold tracking-tight ${isSettled ? "text-emerald-400" : "text-muted-foreground"}`}>
                {isSettled ? fmt(displayedSettledPayout) : fmt(0)}
              </p>
              <p className={`text-[11px] font-medium ${isSettled ? "text-emerald-400" : "text-muted-foreground"}`}>
                {isSettled ? "Paid & discharged" : "Pending adjudication"}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1 shadow-xs col-span-2 sm:col-span-1">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Net Loss Exposure</p>
              <p className="text-xl font-bold text-foreground tracking-tight">{fmt(netExposure)}</p>
              <p className="text-[11px] text-muted-foreground">Net liability after salvage</p>
            </div>
          </div>

          {/* 2. Four-Stage Chronological Loss Timeline */}
          <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between border-b border-border/50 pb-2">
              <p className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Clock size={13} className="text-primary" /> Chronological Adjudication Timeline
              </p>
              <span className="text-[11px] text-muted-foreground">Audit-trail verified</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Stage 1: Loss Occurrence</span>
                <p className="font-semibold text-sm text-foreground">{lossDateFormatted}</p>
                <p className="text-[11px] text-muted-foreground">Physical loss event date</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Stage 2: First Notice of Loss</span>
                <p className="font-semibold text-sm text-foreground">{reportDateFormatted}</p>
                <p className="text-[11px] text-muted-foreground">Notice received by underwriter</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Stage 3: Formal Registration</span>
                <p className="font-semibold text-sm text-foreground">{filedDateFormatted}</p>
                <p className="text-[11px] text-muted-foreground">Claim docket registered</p>
              </div>

              <div className={`rounded-xl border p-3 space-y-1 ${
                isSettled ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/60 bg-muted/20"
              }`}>
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Stage 4: Settlement / Release</span>
                <p className={`font-semibold text-sm ${isSettled ? "text-emerald-400" : "text-foreground"}`}>
                  {settledDateFormatted}
                </p>
                <p className={`text-[11px] ${isSettled ? "text-emerald-400/80 font-medium" : "text-muted-foreground"}`}>
                  {isSettled ? "Discharge voucher released" : "Awaiting final adjustment"}
                </p>
              </div>
            </div>
          </div>

          {/* 3. Adjudication Status & Settlement Control Box */}
          <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-foreground uppercase tracking-wider">
                Adjudication Lifecycle Status & Settlement Controls
              </p>
              <div className="flex items-center gap-2">
                {isSaving && <span className="text-[11px] text-primary animate-pulse font-medium">Saving changes...</span>}
                {saveSuccess && <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1"><Check size={12} weight="bold" /> Saved</span>}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {["Submitted", "Under Review", "Approved", "Settled", "Closed", "Rejected"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleStatusSelect(st)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    status === st
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-muted/30 text-foreground border-border hover:bg-muted"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Inline Settlement Payout Editor if status is Settled */}
            {isSettled && (
              <div className="mt-3 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle size={14} weight="fill" /> Settlement Payout Verification
                  </p>
                  <span className="text-[11px] text-muted-foreground">Local synchronization active</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-[11px] text-muted-foreground block mb-1">Approved Settlement Amount</label>
                    <input
                      type="number"
                      value={settledAmountInput}
                      onChange={(e) => setSettledAmountInput(e.target.value)}
                      placeholder={String(amount)}
                      className="w-full h-8 px-3 rounded-lg border border-border bg-background text-foreground text-xs font-mono font-bold focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground block mb-1">Settlement / Voucher Date</label>
                    <DateField
                      value={settledDateInput}
                      onChange={setSettledDateInput}
                      placeholder="Select date"
                      className="w-full h-8 px-2.5 rounded-lg border border-border bg-background text-foreground text-xs"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => handleSaveClaim(status)}
                      disabled={isSaving}
                      className="w-full h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors border-none"
                    >
                      <FloppyDisk size={13} weight="bold" />
                      <span>{isSaving ? "Saving..." : "Save Settlement Changes"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Two-Column Policy & Insured Dossier */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Policy Context */}
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider border-b border-border/50 pb-2 flex items-center gap-1.5">
                <FileText size={13} className="text-primary" /> Underwriting & Policy Context
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground text-[11px]">Associated Policy</p>
                  <p className="font-mono font-bold text-primary mt-0.5">{policyNo}</p>
                  {carrierPolicyNo ? (
                    <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                      Carrier: <span className="font-semibold text-foreground">{carrierPolicyNo}</span>
                    </p>
                  ) : null}
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Underwriting Carrier</p>
                  <p className="font-semibold text-foreground mt-0.5">{carrier}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Policy Class / Line</p>
                  <p className="font-semibold text-foreground mt-0.5">{matchedPolicy?.policyType || claimType}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Policy Period</p>
                  <p className="font-medium text-foreground mt-0.5">
                    {matchedPolicy?.startDate ? `${formatDisplayDate(matchedPolicy.startDate)} – ${formatDisplayDate(matchedPolicy.endDate)}` : "In-Force"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Servicing Producer</p>
                  <p className="font-medium text-foreground mt-0.5">{matchedPolicy?.producer || settings.agencyName || "PelSure Primary"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Gross Policy Premium</p>
                  <p className="font-medium text-foreground mt-0.5">{matchedPolicy?.premium ? fmt(matchedPolicy.premium) : "—"}</p>
                </div>
              </div>
            </div>

            {/* Client & Claimant Profile */}
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider border-b border-border/50 pb-2 flex items-center gap-1.5">
                <User size={13} className="text-primary" /> Insured & Claimant Identity
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground text-[11px]">Client Legal Name</p>
                  <p className="font-semibold text-foreground mt-0.5">{client?.name || "Unknown"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">NRIC / SSM / Reg No</p>
                  <p className="font-mono font-bold text-foreground mt-0.5">{client?.idNumber || client?.panNumber || client?.sstRegNo || "—"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Designated Claimant</p>
                  <p className="font-semibold text-foreground mt-0.5">{claim.claimantName || claim.claimant || client?.name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Account Type</p>
                  <p className="font-medium text-foreground mt-0.5">{client?.clientType || "Personal"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Primary Contact Phone</p>
                  <p className="font-medium text-foreground mt-0.5">{client?.phone || client?.mobile || "—"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Contact Email</p>
                  <p className="font-medium text-foreground mt-0.5 truncate">{client?.email || "—"}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Incident Documentation & Surveyor / Adjuster Remarks */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider border-b border-border/50 pb-2 flex items-center gap-1.5">
              <ClipboardText size={13} className="text-primary" /> Incident Documentation & Loss Particulars
            </h4>

            {incidentData.description && (
              <div className="p-3.5 rounded-xl bg-muted/30 border border-border/50">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Loss Narrative & Adjuster Inspection Record
                </p>
                <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap">
                  {incidentData.description}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs pt-1">
              <div>
                <p className="text-muted-foreground text-[11px]">Incident Category</p>
                <p className="font-semibold text-foreground mt-0.5">{claimType}</p>
              </div>
              {incidentData.lossLocation && (
                <div>
                  <p className="text-muted-foreground text-[11px]">Loss Location</p>
                  <p className="font-semibold text-foreground mt-0.5">{incidentData.lossLocation}</p>
                </div>
              )}
              {incidentData.lossTime && (
                <div>
                  <p className="text-muted-foreground text-[11px]">Time of Loss</p>
                  <p className="font-semibold text-foreground mt-0.5">{incidentData.lossTime}</p>
                </div>
              )}
              {incidentData.policeReport && (
                <div>
                  <p className="text-muted-foreground text-[11px]">Police Report</p>
                  <span className="inline-flex items-center gap-1 mt-0.5 text-xs font-semibold text-emerald-400">
                    <CheckCircle size={12} weight="fill" /> Filed {incidentData.reportNo ? `(${incidentData.reportNo})` : ""}
                  </span>
                </div>
              )}
              {incidentData.driverName && (
                <div>
                  <p className="text-muted-foreground text-[11px]">Driver / Operator</p>
                  <p className="font-semibold text-foreground mt-0.5">{incidentData.driverName}</p>
                </div>
              )}
              {incidentData.thirdPartyPlate && (
                <div>
                  <p className="text-muted-foreground text-[11px]">Third-Party Vehicle</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {incidentData.thirdPartyPlate} {incidentData.thirdPartyInsurer ? `(${incidentData.thirdPartyInsurer})` : ""}
                  </p>
                </div>
              )}
              {incidentData.workshopName && (
                <div>
                  <p className="text-muted-foreground text-[11px]">Repair Workshop</p>
                  <p className="font-semibold text-foreground mt-0.5">
                    {incidentData.workshopName} {incidentData.estimateNo ? `(Est #${incidentData.estimateNo})` : ""}
                  </p>
                </div>
              )}
              {claim.adjusterName && (
                <div>
                  <p className="text-muted-foreground text-[11px]">Assigned Adjuster</p>
                  <p className="font-semibold text-foreground mt-0.5">{claim.adjusterName}</p>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* ── Dialog Footer ── */}
        <div className="border-t border-border/70 px-6 py-3.5 bg-muted/20 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono flex-wrap">
            <span>Client: <strong className="text-foreground">{client?.name || "Client"}</strong></span>
            <span>•</span>
            <span>Docket: <strong className="text-primary">{claimNo}</strong></span>
            {sourceRef && (
              <>
                <span>•</span>
                <span>Source: <strong className="text-foreground">{sourceRef}</strong></span>
              </>
            )}
            <span>•</span>
            <span className="text-[11px] opacity-75">ID: {claim.id?.slice(0, 8)}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="h-8 px-3.5 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
              >
                <Printer size={13} className="text-primary" />
                <span>Print Voucher</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer border-none shadow-2xs"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

// ─── Policy Notes Parser Helper ───────────────────────────────────────────────
function parsePolicyNotes(notesStr) {
  if (!notesStr) return { cleanNotes: "", sourceValues: null };

  // Match markers like "--- Original Source Values:", "Original Source Values:", etc.
  const markerRegex = /(?:---+|===+)?\s*Original Source Values:?/i;
  if (!markerRegex.test(notesStr)) {
    return { cleanNotes: notesStr.trim(), sourceValues: null };
  }

  const parts = notesStr.split(markerRegex);
  const cleanNotes = parts[0]?.replace(/^[-\s]+/, "").trim() || "";
  const sourceRaw = parts[1]?.trim() || "";

  const entries = [];
  // Split by line
  const lines = sourceRaw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim().replace(/^[-*•]\s*/, "");
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0) {
      const key = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1).trim();
      if (key && val) {
        entries.push({ key, val });
      }
    }
  }

  if (entries.length === 0) {
    const regex = /([A-Za-z0-9\s/]+):\s*([^:\n]+?)(?=\s+[A-Za-z0-9\s/]+:|$)/g;
    let match;
    while ((match = regex.exec(sourceRaw)) !== null) {
      const key = match[1]?.trim();
      const val = match[2]?.trim();
      if (key && val) {
        entries.push({ key, val });
      }
    }
  }

  return { cleanNotes, sourceValues: entries.length > 0 ? entries : null };
}

// ─── ENTERPRISE POLICY INSPECTOR MODAL ───────────────────────────────────────
function PolicyInspectorModal({
  policy,
  client,
  fmt = (v) => `$${v}`,
  symbol = "$",
  onPrint,
  onEdit,
  onClose,
}) {
  const [copiedId, setCopiedId] = useState(null);

  if (!policy) return null;

  const polNo = policy.policyNumber || policy.policyNo || `POL-${policy.id?.slice(0, 6)}`;
  const carrierPolNo = policy.carrierPolicyNo || policy.data?.carrierPolicyNo || "";
  const carrierInvNo = policy.carrierInvoiceNo || policy.data?.carrierInvoiceNo || "";
  const carrierName = policy.carrier || policy.insurer || policy.insurerName || "Underwriter";
  const planName = policy.planName || policy.policyType || policy.coverage || "Commercial Policy";
  const gross = Number(policy.premium ?? policy.premiumAmount ?? policy.annualPremium ?? 0);
  const tax = Number(policy.taxAmount ?? policy.data?.taxAmount ?? (gross * 0.06));
  const comm = Number(policy.commissionAmount ?? policy.data?.commissionAmount ?? (gross * 0.15));
  const status = policy.status || "Active";
  const effFormatted = formatDisplayDate(policy.effectiveDate || policy.startDate);
  const expFormatted = formatDisplayDate(policy.expiryDate || policy.endDate);
  const paymentStatus = policy.paymentStatus || policy.data?.paymentStatus || "Direct to Carrier (Paid)";
  const paymentMethod = policy.paymentMethod || policy.data?.paymentMethod || "Direct to Carrier (Portal)";

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Parse notes and migration source values
  const { cleanNotes, sourceValues } = parsePolicyNotes(policy.notes || policy.data?.notes || "");

  // Parse extra structured data
  let extraData = {};
  try {
    if (typeof policy.data === "string") {
      extraData = JSON.parse(policy.data);
    } else if (typeof policy.data === "object" && policy.data !== null) {
      extraData = policy.data;
    }
  } catch (e) {
    // silent
  }

  const paymentPlan = String(policy.paymentPlan || policy.payment_plan || extraData?.paymentPlan || "").toUpperCase();
  const isFinanced = Boolean(paymentPlan && paymentPlan !== "LUMP_SUM" && paymentPlan !== "ANNUAL" && !paymentPlan.includes("LUMP"));
  const paymentTerms = policy.paymentTerms || policy.payment_terms || extraData?.paymentTerms || (isFinanced ? `${paymentPlan.replace("_", " ")} Financing` : "Full Upfront (Annual)");
  const inceptionAmount = Number(policy.inceptionAmount || policy.inception_amount || extraData?.inceptionAmount || 0);

  const vehicles = extraData.vehicles || extraData.quoteData?.vehicles || [];
  const hasVehicles = Array.isArray(vehicles) && vehicles.length > 0;
  const isDwelling = String(policy.policyType || "").toLowerCase().includes("dwelling") || String(policy.policyType || "").toLowerCase().includes("home");
  const isCommercial = String(policy.policyType || "").toLowerCase().includes("business") || String(policy.policyType || "").toLowerCase().includes("commercial") || String(policy.policyType || "").toLowerCase().includes("marine");

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden text-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header Bar ── */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-muted/20">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
              <ShieldCheck size={22} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-bold text-foreground text-base tracking-tight">{polNo}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(polNo, "modal-pol")}
                  className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded hover:bg-muted border-none bg-transparent cursor-pointer"
                  title="Copy Policy Number"
                >
                  {copiedId === "modal-pol" ? <Check size={14} className="text-emerald-500 font-bold" /> : <Copy size={14} />}
                </button>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    status.toLowerCase() === "active"
                      ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  {status}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-muted text-muted-foreground border border-border">
                  {planName}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Underwritten by <strong className="text-foreground">{carrierName}</strong> • Docket #{policy.policyNumber || policy.id}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-card border border-border hover:bg-muted hover:border-primary/40 text-foreground text-xs font-semibold transition-all cursor-pointer shadow-xs"
                title="Print Policy Schedule Pack"
              >
                <Printer size={14} className="text-primary" weight="bold" />
                <span className="hidden sm:inline">Print Schedule</span>
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 text-xs font-semibold transition-all cursor-pointer shadow-xs"
                title="Edit Carrier Reference"
              >
                <PencilSimple size={14} weight="bold" />
                <span className="hidden sm:inline">Edit Carrier Docs</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors border-none bg-transparent cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Scrollable Body ── */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Top KPI Ribbon */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full">
            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-sm space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Gross Annual Premium</p>
              <p className="text-lg font-bold text-foreground tracking-tight">{fmt(gross)}</p>
              <p className="text-[10px] text-muted-foreground">Statutory Tax: +{fmt(tax)}</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-sm space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Carrier Bound Policy #</p>
              <p className="text-base font-bold text-primary font-mono tracking-tight truncate">
                {carrierPolNo || "Pending Carrier Issuance"}
              </p>
              <p className="text-[10px] text-muted-foreground">Carrier: {carrierName}</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-sm space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Coverage Term</p>
              <p className="text-sm font-bold text-foreground tracking-tight">{effFormatted} → {expFormatted}</p>
              <p className="text-[10px] text-emerald-500 font-medium">1 Year Annual Contract</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-sm space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Brokerage Commission</p>
              <p className="text-lg font-bold text-emerald-500 tracking-tight">{fmt(comm)}</p>
              <p className="text-[10px] text-muted-foreground">Yield: 15.0% on gross book</p>
            </div>
          </div>

          {/* Bento Grid: Policy Details & Underwriter */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Section 1: Underwriting & Dual References */}
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2 border-b border-border/50 pb-2">
                <ShieldCheck size={16} className="text-primary" />
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">Contract & Reference Keys</h4>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground text-[11px]">PelSure System Ref</p>
                  <p className="font-mono font-bold text-foreground mt-0.5">{polNo}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Carrier / Underwriter</p>
                  <p className="font-semibold text-foreground mt-0.5">{carrierName}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Carrier Policy No</p>
                  <p className="font-mono font-semibold text-primary mt-0.5">
                    {carrierPolNo || <span className="text-muted-foreground/60 italic font-normal">Not recorded</span>}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Carrier Invoice Ref</p>
                  <p className="font-mono font-semibold text-foreground mt-0.5">
                    {carrierInvNo || <span className="text-muted-foreground/60 italic font-normal">Not recorded</span>}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Coverage Line</p>
                  <p className="font-medium text-foreground mt-0.5">{planName}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Settlement Channel</p>
                  <p className="font-medium text-foreground mt-0.5">{paymentMethod}</p>
                </div>
              </div>
            </div>

            {/* Section 2: Policy Term & Key Schedule */}
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2 border-b border-border/50 pb-2">
                <Clock size={16} className="text-primary" />
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">Policy Period & Financials</h4>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground text-[11px]">Effective Date</p>
                  <p className="font-semibold text-foreground mt-0.5">{effFormatted}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Expiry Date</p>
                  <p className="font-semibold text-foreground mt-0.5">{expFormatted}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Gross Annual Premium</p>
                  <p className="font-bold text-foreground mt-0.5">{fmt(gross)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Payment Mode &amp; Schedule</p>
                  <p className="font-semibold text-primary mt-0.5">{paymentTerms}</p>
                </div>
                {isFinanced && inceptionAmount > 0 && (
                  <div>
                    <p className="text-muted-foreground text-[11px]">Inception Milestone (1st Pay)</p>
                    <p className="font-bold text-emerald-500 mt-0.5">{fmt(inceptionAmount)}</p>
                  </div>
                )}
                <div>
                  <p className="text-muted-foreground text-[11px]">Statutory Tax / VAT</p>
                  <p className="font-semibold text-foreground mt-0.5">{fmt(tax)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Total Contract Invoiced</p>
                  <p className="font-bold text-foreground text-sm mt-0.5">{fmt(gross + tax)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Settlement Status</p>
                  <span className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                    <CheckCircle size={12} weight="bold" /> {paymentStatus}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Migration / Source Values (Parsed Structured Badges) */}
          {sourceValues && sourceValues.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between border-b border-border/50 pb-2">
                <div className="flex items-center gap-2">
                  <ClipboardText size={16} className="text-primary" />
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">Historical Source Attributes</h4>
                </div>
                <span className="text-[10px] text-muted-foreground font-mono">Imported Record</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {sourceValues.map((item, idx) => (
                  <div key={idx} className="bg-muted/40 p-2.5 rounded-xl border border-border/50 space-y-0.5">
                    <p className="text-[10px] font-medium text-muted-foreground truncate">{item.key}</p>
                    <p className="text-xs font-bold text-foreground font-mono truncate">{item.val}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 4: Clean Notes */}
          {cleanNotes && (
            <div className="rounded-2xl border border-border bg-card p-5 space-y-2 shadow-sm">
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">Policy Notes & Special Endorsements</h4>
              <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap bg-muted/20 p-3 rounded-xl border border-border/40">
                {cleanNotes}
              </p>
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="border-t border-border px-6 py-3.5 bg-muted/20 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono flex-wrap">
            <span>Client: <strong className="text-foreground">{client?.name || "Client"}</strong> ({client?.taxId || client?.registrationNumber || client?.idNumber || client?.clientNumber || client?.trn || "CLI-001"})</span>
            <span>•</span>
            <span>Docket: <strong className="text-primary">{polNo}</strong></span>
            {carrierPolNo && (
              <>
                <span>•</span>
                <span>Carrier: <strong className="text-foreground">{carrierPolNo}</strong></span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

// ─── 5. INVOICES & PREMIUM BILLING TAB (ENTERPRISE DUAL-REFERENCE LEDGER) ─────
function InvoicesTab({ client, policies = [], settings = {}, fmt = (v) => `$${v}`, onUpdatePolicy, onUpdateClient }) {
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const clientPolicies = useMemo(() => {
    return Array.isArray(policies)
      ? policies.filter((p) => p && p.clientId === client?.id)
      : [];
  }, [policies, client?.id]);

  // Aggregate metrics
  const metrics = useMemo(() => {
    let totalGross = 0;
    let totalPaid = 0;
    let totalCommission = 0;
    let pendingCount = 0;

    clientPolicies.forEach((p) => {
      const gross = Number(p.premium ?? p.premiumAmount ?? 0);
      const isPaid = (p.paymentStatus || p.data?.paymentStatus || "Paid").toLowerCase().includes("paid");
      const comm = Number(p.commissionAmount ?? p.commission ?? (gross * 0.15));

      totalGross += gross;
      if (isPaid) totalPaid += gross;
      else pendingCount += 1;
      totalCommission += comm;
    });

    return { totalGross, totalPaid, totalCommission, pendingCount };
  }, [clientPolicies]);

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenReceipt = (policy) => {
    const primaryTx = {
      id: `TXN-${policy.id}`,
      receiptNo: policy.invoiceNumber || policy.invoiceNo || `INV-${policy.policyNumber || policy.id}`,
      transactionDate: policy.invoiceDate || policy.effectiveDate || new Date().toISOString(),
      amount: policy.premium ?? policy.premiumAmount ?? 0,
      paymentMethod: policy.paymentMethod || policy.data?.paymentMethod || "Direct to Carrier",
      carrier: policy.carrier || policy.insurer || "Carrier",
      policyNo: policy.policyNumber || policy.id,
      carrierPolicyNo: policy.carrierPolicyNo || policy.data?.carrierPolicyNo || "",
      carrierInvoiceNo: policy.carrierInvoiceNo || policy.data?.carrierInvoiceNo || "",
      taxId: policy.carrierTxnId || policy.data?.carrierTxnId || "",
    };

    setPreviewDoc({
      policy,
      client,
      agency: settings,
      transactions: [primaryTx],
    });
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-background p-6 lg:p-8 space-y-6">
      
      {/* ── Header Bar ── */}
      <div className="flex items-center justify-between border-b border-border pb-4 gap-4 w-full">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-foreground tracking-tight">Premium Invoices & Billing Ledger</h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              <Receipt size={12} weight="bold" /> {clientPolicies.length} {clientPolicies.length === 1 ? "Docket" : "Dockets"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Audit-grade premium billing ledger, carrier tax invoices, payment proof tracking, and broker commission ledger.
          </p>
        </div>

        {clientPolicies.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:inline">
              Carrier Bound Policies: <strong className="text-foreground">{clientPolicies.length}</strong>
            </span>
          </div>
        )}
      </div>

      {/* ── Top Summary KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 lg:gap-4 w-full">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">Total Invoiced Premium</p>
          <p className="text-xl font-bold text-foreground tracking-tight whitespace-nowrap">{fmt(metrics.totalGross)}</p>
          <p className="text-[11px] text-muted-foreground truncate">Cumulative gross across all contracts</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">Cleared with Carrier</p>
          <p className="text-xl font-bold text-emerald-500 tracking-tight whitespace-nowrap">{fmt(metrics.totalPaid)}</p>
          <p className="text-[11px] text-muted-foreground truncate">
            {metrics.pendingCount === 0 ? "100% contracts settled" : `${metrics.pendingCount} pending settlement`}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">Broker Commission Accrued</p>
          <p className="text-xl font-bold text-primary tracking-tight whitespace-nowrap">{fmt(metrics.totalCommission)}</p>
          <p className="text-[11px] text-muted-foreground truncate">Gross brokerage yield on book</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider truncate">Settlement Method</p>
          <div className="flex items-center gap-1.5 pt-0.5 whitespace-nowrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <ShieldCheck size={13} weight="bold" /> Direct to Carrier
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground truncate">No third-party gateway liability</p>
        </div>
      </div>

      {/* ── Ledger Table / Empty State ── */}
      {clientPolicies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 rounded-2xl border border-dashed border-border bg-card/40 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-muted/40 border border-border flex items-center justify-center text-muted-foreground">
            <Receipt size={24} weight="duotone" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">No Invoices or Bound Policies Yet</h3>
            <p className="text-xs text-muted-foreground max-w-md mt-1">
              Once you bind a policy or create an active quote for this client, their carrier invoice dockets and premium receipts will appear here automatically.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm w-full">
          <div className="overflow-x-auto w-full">
            <table className="w-full min-w-[880px] text-xs text-left border-collapse table-auto">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[160px]">Invoice & Docket Ref</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[160px]">Carrier & Bound Refs</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[140px]">Coverage Line</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[160px]">Billing Date & Channel</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[120px] text-right">Gross Premium & Tax</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[120px] text-center">Settlement Status</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap min-w-[80px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clientPolicies.map((p) => {
                  const invRef = p.invoiceNumber || p.invoiceNo || `INV-${p.policyNumber || p.id}`;
                  const carrierInv = p.carrierInvoiceNo || p.data?.carrierInvoiceNo || "";
                  const carrierPol = p.carrierPolicyNo || p.data?.carrierPolicyNo || "";
                  const carrierName = p.carrier || p.insurer || p.insurerName || "AXA Gulf";
                  const gross = Number(p.premium ?? p.premiumAmount ?? 0);
                  const tax = Number(p.taxAmount ?? p.data?.taxAmount ?? (gross * 0.06));
                  const status = p.paymentStatus || p.data?.paymentStatus || "Paid to Carrier";
                  const method = p.paymentMethod || p.data?.paymentMethod || "Direct to Carrier (Portal)";
                  const billDate = p.invoiceDate || p.effectiveDate || p.startDate || "18 Aug 2026";
                  const hasAttachedFile = Boolean(p.attachedInvoiceName || p.data?.attachedInvoiceName || (p.attachedInvoices && p.attachedInvoices.length > 0));

                  return (
                    <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                      {/* 1. Invoice & Docket Ref */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground text-sm tracking-tight whitespace-nowrap">{invRef}</span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(invRef, `inv-${p.id}`)}
                              className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded hover:bg-muted border-none bg-transparent cursor-pointer"
                              title="Copy Invoice ID"
                            >
                              {copiedId === `inv-${p.id}` ? (
                                <Check size={14} className="text-emerald-500 font-bold" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono whitespace-nowrap">
                            <span className="font-medium">Docket:</span>
                            <span className="text-foreground/80 font-semibold">{p.policyNumber || p.id}</span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Carrier & Bound Refs */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="font-bold text-foreground text-sm whitespace-nowrap">{carrierName}</div>
                          <div className="flex flex-col text-xs font-mono space-y-0.5 whitespace-nowrap">
                            {carrierInv ? (
                              <span className="text-primary font-semibold">Carrier Inv: {carrierInv}</span>
                            ) : (
                              <span className="text-muted-foreground/60 italic">No Carrier Inv #</span>
                            )}
                            {carrierPol ? (
                              <span className="text-muted-foreground font-medium">Carrier Pol: {carrierPol}</span>
                            ) : (
                              <span className="text-muted-foreground/60 italic">No Carrier Pol #</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 3. Coverage Line */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-muted/80 text-foreground border border-border whitespace-nowrap">
                            {p.planName || p.policyType || p.coverage || "Commercial Policy"}
                          </span>
                          <div className="text-xs text-muted-foreground whitespace-nowrap">
                            Term: {p.effectiveDate ? `${p.effectiveDate.slice(0, 10)} to ${p.expiryDate?.slice(0, 10) || "1 Yr"}` : "Annual"}
                          </div>
                        </div>
                      </td>

                      {/* 4. Billing Date & Channel */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="font-semibold text-foreground text-xs whitespace-nowrap">{billDate.slice(0, 10)}</div>
                          <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md border border-border/50 whitespace-nowrap">
                            {method.includes("Wire") || method.includes("Transfer") ? (
                              <Bank size={12} className="text-primary" />
                            ) : method.includes("Card") ? (
                              <CreditCard size={12} className="text-primary" />
                            ) : (
                              <Globe size={12} className="text-primary" />
                            )}
                            <span className="font-medium whitespace-nowrap">{method}</span>
                          </div>
                        </div>
                      </td>

                      {/* 5. Gross Premium & Tax */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div className="font-bold text-foreground text-sm whitespace-nowrap">{fmt(gross)}</div>
                          {tax > 0 && (
                            <div className="text-xs text-muted-foreground whitespace-nowrap">
                              + Tax: {fmt(tax)}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 6. Settlement Status */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap ${
                            status.toLowerCase().includes("paid")
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                              : status.toLowerCase().includes("pending")
                              ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                              : status.toLowerCase().includes("installment")
                              ? "bg-sky-500/10 text-sky-500 border-sky-500/20"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              status.toLowerCase().includes("paid")
                                ? "bg-emerald-500"
                                : status.toLowerCase().includes("pending")
                                ? "bg-amber-500"
                                : "bg-sky-500"
                            }`}
                          />
                          {status}
                        </span>
                      </td>

                      {/* 7. Icon-Only Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          {/* Print / Preview Receipt Voucher */}
                          <button
                            type="button"
                            onClick={() => handleOpenReceipt(p)}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-card border border-border hover:bg-muted hover:text-primary hover:border-primary/40 text-foreground transition-all cursor-pointer shadow-xs shrink-0"
                            title="Print / View Payment Receipt Voucher"
                          >
                            <Printer size={15} />
                          </button>

                          {/* Edit Carrier Invoice / Reference Details */}
                          <button
                            type="button"
                            onClick={() => setEditingPolicy(p)}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-card border border-border hover:bg-muted hover:text-primary hover:border-primary/40 text-foreground transition-all cursor-pointer shadow-xs shrink-0 relative"
                            title="Edit Carrier Reference & Invoice Details"
                          >
                            <PencilSimple size={15} />
                            {hasAttachedFile && (
                              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-primary" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modal 1: Carrier Invoice & Payment Record Modal ── */}
      {editingPolicy && (
        <CarrierInvoiceModal
          policy={editingPolicy}
          client={client}
          fmt={fmt}
          onClose={() => setEditingPolicy(null)}
          onSave={async (updatedData, attachedDoc) => {
            if (typeof onUpdatePolicy === "function") {
              await onUpdatePolicy(editingPolicy.id, updatedData);
            }
            if (attachedDoc && typeof onUpdateClient === "function" && client?.id) {
              const currentDocs = Array.isArray(client.documents) ? client.documents : [];
              const exists = currentDocs.some((d) => d.name === attachedDoc.name);
              if (!exists) {
                const docEntry = {
                  id: `DOC-${Date.now()}`,
                  name: attachedDoc.name,
                  size: attachedDoc.size,
                  type: `Carrier Tax Invoice (${updatedData.carrier || "Carrier"})`,
                  data: attachedDoc.data,
                  dataUrl: attachedDoc.data,
                  policyId: editingPolicy.id,
                  policyNo: editingPolicy.policyNumber || editingPolicy.id,
                  uploadedAt: new Date().toISOString(),
                };
                await onUpdateClient(client.id, {
                  documents: [docEntry, ...currentDocs],
                });
              }
            }
            setEditingPolicy(null);
          }}
        />
      )}

      {/* ── Modal 2: Interactive Document Preview & Print Modal (Defaults to Receipt Voucher) ── */}
      {previewDoc && (
        <DocumentPreviewModal
          isOpen={Boolean(previewDoc)}
          onClose={() => setPreviewDoc(null)}
          mode="policy"
          title="Payment Receipt Voucher"
          policy={previewDoc.policy}
          client={previewDoc.client}
          agency={previewDoc.agency}
          transactions={previewDoc.transactions}
          defaultDoc="receipt"
        />
      )}

    </div>
  );
}

// ─── CARRIER INVOICE & SETTLEMENT RECORD MODAL ────────────────────────────────
function CarrierInvoiceModal({ policy, client, fmt = (v) => `$${v}`, onClose, onSave }) {
  const [formData, setFormData] = useState({
    carrierInvoiceNo: policy.carrierInvoiceNo || policy.data?.carrierInvoiceNo || "",
    carrierPolicyNo: policy.carrierPolicyNo || policy.data?.carrierPolicyNo || "",
    carrier: policy.carrier || policy.insurer || policy.insurerName || "AXA Gulf",
    paymentStatus: policy.paymentStatus || policy.data?.paymentStatus || "Paid to Carrier",
    paymentMethod: policy.paymentMethod || policy.data?.paymentMethod || "Direct to Carrier (Portal)",
    carrierTxnId: policy.carrierTxnId || policy.data?.carrierTxnId || "",
    invoiceDate: policy.invoiceDate || policy.effectiveDate || new Date().toISOString().slice(0, 10),
    premium: policy.premium ?? policy.premiumAmount ?? 0,
    taxAmount: policy.taxAmount ?? policy.data?.taxAmount ?? ((policy.premium ?? 0) * 0.06),
    commissionRate: policy.commissionRate ?? 15,
    commissionAmount: policy.commissionAmount ?? ((policy.premium ?? 0) * 0.15),
    notes: policy.invoiceNotes || policy.data?.invoiceNotes || "",
    attachedFile: policy.attachedInvoiceName
      ? {
          name: policy.attachedInvoiceName,
          size: "Attached PDF",
          data: policy.attachedInvoiceData || policy.data?.attachedInvoiceData || null,
        }
      : null,
  });

  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const agencyInvRef = policy.invoiceNumber || policy.invoiceNo || `INV-${policy.policyNumber || policy.id}`;

  const handleChange = (field, val) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setFormData((prev) => ({
          ...prev,
          attachedFile: {
            name: file.name,
            size: `${(file.size / 1024).toFixed(1)} KB`,
            data: reader.result,
            type: file.type || "application/pdf",
            uploadedAt: new Date().toISOString(),
          },
        }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const payload = {
        carrierInvoiceNo: formData.carrierInvoiceNo,
        carrierPolicyNo: formData.carrierPolicyNo,
        carrier: formData.carrier,
        paymentStatus: formData.paymentStatus,
        paymentMethod: formData.paymentMethod,
        carrierTxnId: formData.carrierTxnId,
        invoiceDate: formData.invoiceDate,
        premium: Number(formData.premium) || 0,
        taxAmount: Number(formData.taxAmount) || 0,
        commissionRate: Number(formData.commissionRate) || 0,
        commissionAmount: Number(formData.commissionAmount) || 0,
        invoiceNotes: formData.notes,
        attachedInvoiceName: formData.attachedFile?.name || null,
        attachedInvoiceData: formData.attachedFile?.data || null,
        data: {
          ...(policy.data || {}),
          carrierInvoiceNo: formData.carrierInvoiceNo,
          carrierPolicyNo: formData.carrierPolicyNo,
          paymentStatus: formData.paymentStatus,
          paymentMethod: formData.paymentMethod,
          carrierTxnId: formData.carrierTxnId,
          taxAmount: Number(formData.taxAmount) || 0,
          invoiceNotes: formData.notes,
          attachedInvoiceName: formData.attachedFile?.name || null,
          attachedInvoiceData: formData.attachedFile?.data || null,
        },
      };

      await onSave?.(payload, formData.attachedFile);
    } catch (err) {
      console.error("[CarrierInvoiceModal] Failed to save", err);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const modalContent = (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Receipt size={18} weight="duotone" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Record Carrier Invoice & Payment Details</h3>
              <p className="text-[11px] text-muted-foreground">
                Docket: <span className="font-mono text-foreground font-semibold">{policy.policyNumber || policy.id}</span>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5 flex-1 text-xs">
          
          {/* Card 1: Dual Numbering Identifiers */}
          <div className="rounded-xl border border-border/80 bg-background p-4 space-y-3">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <IdentificationCard size={15} className="text-primary" />
              <span>Dual Numbering & Contract Identifiers</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-muted-foreground font-medium mb-1">PelSure Agency Invoice Ref</label>
                <input
                  type="text"
                  value={agencyInvRef}
                  disabled
                  className="w-full h-9 rounded-lg border border-border bg-muted/40 px-3 text-xs font-mono font-semibold text-foreground cursor-not-allowed opacity-80"
                />
              </div>

              <div>
                <label className="block text-muted-foreground font-medium mb-1">
                  Carrier Official Tax Invoice # <span className="text-primary font-bold">(From Portal)</span>
                </label>
                <input
                  type="text"
                  value={formData.carrierInvoiceNo}
                  onChange={(e) => handleChange("carrierInvoiceNo", e.target.value)}
                  placeholder="e.g. AXA-INV-992384 or ALLZ-TX-8812"
                  className="w-full h-9 rounded-lg border border-border bg-card px-3 text-xs font-mono font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-muted-foreground font-medium mb-1">
                  Carrier Bound Policy # <span className="text-primary font-bold">(From Insurer)</span>
                </label>
                <input
                  type="text"
                  value={formData.carrierPolicyNo}
                  onChange={(e) => handleChange("carrierPolicyNo", e.target.value)}
                  placeholder="e.g. AXA-COMM-9928172"
                  className="w-full h-9 rounded-lg border border-border bg-card px-3 text-xs font-mono font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-muted-foreground font-medium mb-1">Insurance Carrier / Underwriter</label>
                <input
                  type="text"
                  value={formData.carrier}
                  onChange={(e) => handleChange("carrier", e.target.value)}
                  placeholder="e.g. AXA Gulf, Zurich, Allianz"
                  className="w-full h-9 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Settlement Verification & Payment Channel */}
          <div className="rounded-xl border border-border/80 bg-background p-4 space-y-3">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <CreditCard size={15} className="text-primary" />
              <span>Settlement Verification & Payment Proof</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-muted-foreground font-medium mb-1">Payment Status</label>
                <Select value={formData.paymentStatus} onValueChange={(val) => handleChange("paymentStatus", val)}>
                  <SelectTrigger className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Paid to Carrier">Paid to Carrier</SelectItem>
                    <SelectItem value="Pending Settlement">Pending Settlement</SelectItem>
                    <SelectItem value="Installment Schedule">Installment Schedule</SelectItem>
                    <SelectItem value="Overdue">Overdue</SelectItem>
                    <SelectItem value="Cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-muted-foreground font-medium mb-1">Payment Channel / Method</label>
                <Select value={formData.paymentMethod} onValueChange={(val) => handleChange("paymentMethod", val)}>
                  <SelectTrigger className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Direct to Carrier (Portal)">Direct to Carrier (Portal)</SelectItem>
                    <SelectItem value="Bank Wire / Transfer (TT)">Bank Wire / Transfer (TT)</SelectItem>
                    <SelectItem value="Client Corporate Card">Client Corporate Card</SelectItem>
                    <SelectItem value="Company Cheque">Company Cheque</SelectItem>
                    <SelectItem value="Direct Debit">Direct Debit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-muted-foreground font-medium mb-1">Carrier Txn ID / Gateway Trace</label>
                <input
                  type="text"
                  value={formData.carrierTxnId}
                  onChange={(e) => handleChange("carrierTxnId", e.target.value)}
                  placeholder="e.g. TXN-998273615 or Bank Ref"
                  className="w-full h-9 rounded-lg border border-border bg-card px-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-muted-foreground font-medium mb-1">Billing / Settlement Date</label>
                <DateField
                  value={formData.invoiceDate}
                  onChange={(val) => handleChange("invoiceDate", val)}
                />
              </div>
            </div>
          </div>

          {/* Card 3: Financial Figures & Commission */}
          <div className="rounded-xl border border-border/80 bg-background p-4 space-y-3">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Money size={15} className="text-primary" />
              <span>Financial Ledger & Commission</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-muted-foreground font-medium mb-1">Gross Premium</label>
                <input
                  type="number"
                  value={formData.premium}
                  onChange={(e) => {
                    const prem = Number(e.target.value) || 0;
                    handleChange("premium", prem);
                    handleChange("commissionAmount", (prem * (formData.commissionRate / 100)).toFixed(2));
                  }}
                  className="w-full h-9 rounded-lg border border-border bg-card px-3 text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-muted-foreground font-medium mb-1">Tax / VAT / SST</label>
                <input
                  type="number"
                  value={formData.taxAmount}
                  onChange={(e) => handleChange("taxAmount", Number(e.target.value) || 0)}
                  className="w-full h-9 rounded-lg border border-border bg-card px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-muted-foreground font-medium mb-1">Broker Commission</label>
                <input
                  type="number"
                  value={formData.commissionAmount}
                  onChange={(e) => handleChange("commissionAmount", Number(e.target.value) || 0)}
                  className="w-full h-9 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>
          </div>

          {/* Card 4: Attach Carrier Invoice PDF */}
          <div className="rounded-xl border border-border/80 bg-background p-4 space-y-3">
            <div className="text-xs font-semibold text-foreground flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Paperclip size={15} className="text-primary" />
                <span>Attach Carrier Tax Invoice / Receipt PDF</span>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept=".pdf,.png,.jpg,.jpeg"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-muted hover:bg-muted/80 text-foreground text-[11px] font-medium border border-border cursor-pointer transition-colors"
              >
                <UploadSimple size={12} />
                <span>{formData.attachedFile ? "Replace File" : "Upload File"}</span>
              </button>
            </div>

            {formData.attachedFile ? (
              <div className="flex items-center justify-between p-2.5 rounded-lg border border-primary/20 bg-primary/5">
                <div className="flex items-center gap-2 min-w-0">
                  <FilePdf size={18} className="text-primary shrink-0" weight="duotone" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground truncate">{formData.attachedFile.name || "Carrier_Tax_Invoice.pdf"}</p>
                    <p className="text-[10px] text-muted-foreground">{formData.attachedFile.size || "PDF Document"}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleChange("attachedFile", null)}
                  className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors border-none bg-transparent cursor-pointer"
                  title="Remove attached file"
                >
                  <Trash size={13} />
                </button>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 p-3 rounded-lg border border-dashed border-border hover:border-primary/40 bg-muted/10 cursor-pointer transition-colors text-muted-foreground"
              >
                <UploadSimple size={14} />
                <span className="text-[11px]">Click to upload Carrier Tax Invoice / Receipt (PDF or Image)</span>
              </div>
            )}
          </div>

          {/* Remarks */}
          <div>
            <label className="block text-muted-foreground font-medium mb-1">Settlement Memo & Remarks</label>
            <textarea
              value={formData.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
              placeholder="e.g. Paid via client corporate card on AXA portal on 18 Aug. Receipt verified."
              rows={2}
              className="w-full rounded-lg border border-border bg-background p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          {/* Footer Save Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-medium transition-colors border-none cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-9 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold shadow-md hover:bg-primary/90 transition-all border-none cursor-pointer disabled:opacity-50"
            >
              <FloppyDisk size={15} weight="bold" />
              <span>{saving ? "Saving..." : "Save Ledger Record"}</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

// ─── Placeholder tab ───────────────────────────────────────────────────────────
function PlaceholderTab({ label }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted">
          <ClipboardText size={20} className="text-muted-foreground" />
        </div>
        <p className="text-sm font-semibold text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">No records to display</p>
      </div>
    </div>
  );
}

// ─── UNIFIED DOCUMENTS REPOSITORY TAB (KYC + CARRIER INVOICES & SCHEDULES) ─────
function DocumentsTab({ client, policies = [], claims = [], onUploadDocuments, onRemoveDocument }) {
  const [viewingDoc, setViewingDoc] = useState(null);
  const [filterSource, setFilterSource] = useState("all");

  // Aggregate direct client documents + policy attached invoices + claim attached files/evidence
  const allDocs = useMemo(() => {
    const directDocs = (Array.isArray(client?.documents) ? client.documents : []).map((d) => {
      const resolvedData = d.data || d.dataUrl || d.url || null;
      return {
        ...d,
        data: resolvedData,
        dataUrl: resolvedData,
        source: d.source || d.type || "Client KYC",
        category: d.source?.toLowerCase().includes("claim") ? "claim" : (d.source?.toLowerCase().includes("policy") ? "policy" : "client"),
      };
    });

    const clientPolicies = (Array.isArray(policies) ? policies : []).filter(
      (p) => p && String(p.clientId || p.client_id) === String(client?.id)
    );

    const policyDocs = [];
    clientPolicies.forEach((p) => {
      if (p.attachedInvoiceName) {
        const alreadyInDirect = directDocs.some((d) => d.name === p.attachedInvoiceName);
        if (!alreadyInDirect) {
          const invData = p.attachedInvoiceData || p.data?.attachedInvoiceData || p.data?.invoiceData || p.invoiceData || null;
          policyDocs.push({
            name: p.attachedInvoiceName,
            type: `Carrier Tax Invoice (${p.carrier || "Carrier"})`,
            size: "Carrier File",
            data: invData,
            dataUrl: invData,
            policyNo: p.policyNumber || p.policyNo || p.id,
            source: `Policy: ${p.policyNumber || p.policyNo || p.id}`,
            category: "policy",
            isPolicyDoc: true,
          });
        }
      }
      const pAtts = Array.isArray(p.attachments) ? p.attachments : (Array.isArray(p.documents) ? p.documents : []);
      pAtts.forEach((att) => {
        if (att && att.name) {
          const already = directDocs.some(d => d.name === att.name) || policyDocs.some(d => d.name === att.name);
          if (!already) {
            const attData = att.data || att.dataUrl || att.url || null;
            policyDocs.push({
              name: att.name,
              type: att.type || "Policy Schedule / Endorsement",
              size: typeof att.size === "number" ? `${(att.size / 1024).toFixed(1)} KB` : (att.size || "Policy File"),
              data: attData,
              dataUrl: attData,
              policyNo: p.policyNumber || p.policyNo || p.id,
              source: `Policy: ${p.policyNumber || p.policyNo || p.id}`,
              category: "policy",
              isPolicyDoc: true,
            });
          }
        }
      });
    });

    const clientClaims = (Array.isArray(claims) ? claims : []).filter(
      (c) => c && String(c.clientId || c.client_id) === String(client?.id)
    );

    const claimDocs = [];
    clientClaims.forEach((c) => {
      let claimAtts = c.attachments;
      if (typeof claimAtts === "string") {
        try { claimAtts = JSON.parse(claimAtts); } catch (e) { claimAtts = []; }
      }
      if (!Array.isArray(claimAtts) || claimAtts.length === 0) {
        if (c.remarks && typeof c.remarks === "string" && c.remarks.trim().startsWith("{")) {
          try {
            const parsed = JSON.parse(c.remarks);
            if (Array.isArray(parsed.attachments)) claimAtts = parsed.attachments;
          } catch (e) { claimAtts = []; }
        }
      }

      if (Array.isArray(claimAtts)) {
        claimAtts.forEach((att) => {
          if (att && att.name) {
            const claimRef = c.claimNumber || c.claimNo || c.id;
            const already = directDocs.some(d => d.name === att.name) || claimDocs.some(d => d.name === att.name);
            if (!already) {
              const cData = att.data || att.dataUrl || att.url || null;
              claimDocs.push({
                name: att.name,
                type: att.tag || att.type || "Claim Evidence",
                size: typeof att.size === "number" ? `${(att.size / 1024).toFixed(1)} KB` : (att.size || "Claim File"),
                data: cData,
                dataUrl: cData,
                claimNo: claimRef,
                policyNo: c.policyNumber || c.policyNo || "",
                source: `Claim: ${claimRef}`,
                tag: att.tag || "Official Report",
                uploadedAt: att.uploadedAt || c.createdAt || c.filedDate,
                category: "claim",
                isClaimDoc: true,
              });
            }
          }
        });
      }
    });

    return [...directDocs, ...policyDocs, ...claimDocs];
  }, [client, policies, claims]);

  const filteredDocs = useMemo(() => {
    if (filterSource === "all") return allDocs;
    return allDocs.filter((d) => d.category === filterSource);
  }, [allDocs, filterSource]);

  const directCount = useMemo(() => allDocs.filter(d => d.category === "client").length, [allDocs]);
  const claimCount = useMemo(() => allDocs.filter(d => d.category === "claim").length, [allDocs]);
  const policyCount = useMemo(() => allDocs.filter(d => d.category === "policy").length, [allDocs]);

  const handleDownloadDoc = async (doc) => {
    const dataUrl = doc?.data || doc?.dataUrl || doc?.url;
    if (!dataUrl) {
      useAppStore.getState().showNotification?.(
        `No downloadable data found for "${doc?.name || "document"}".`,
        "warning"
      );
      return;
    }
    const fileName = doc.name || "document";

    // 1. Try native Tauri save dialog if available (opens native Windows file save dialog)
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const { writeFile } = await import("@tauri-apps/plugin-fs");

      const ext = (fileName || "").split(".").pop() || "bin";
      const chosenPath = await save({
        defaultPath: fileName,
        filters: [{ name: "Document", extensions: [ext] }],
      });

      if (chosenPath) {
        const pathStr = typeof chosenPath === "string" ? chosenPath : chosenPath?.path || String(chosenPath);
        let bytes;
        const base64Index = dataUrl.indexOf(";base64,");
        if (base64Index !== -1) {
          const base64Data = dataUrl.substring(base64Index + 8);
          const binaryStr = atob(base64Data);
          bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
        } else if (dataUrl.startsWith("data:")) {
          const parts = dataUrl.split(",");
          const binaryStr = atob(parts[1] || "");
          bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
        } else {
          const response = await fetch(dataUrl);
          const buf = await response.arrayBuffer();
          bytes = new Uint8Array(buf);
        }

        await writeFile(pathStr, bytes);
        useAppStore.getState().showNotification?.(
          `"${fileName}" downloaded successfully.`,
          "success"
        );
        showDownloadToast(fileName);
        return;
      } else {
        return; // User cancelled save dialog
      }
    } catch (tauriErr) {
      console.warn("[handleDownloadDoc] Tauri native save not used, falling back to blob", tauriErr);
    }

    // 2. Fallback using Blob & URL.createObjectURL
    try {
      let blob;
      if (dataUrl.startsWith("data:")) {
        const [header, base64] = dataUrl.split(";base64,");
        const mimeType = header ? header.replace("data:", "") : "application/octet-stream";
        const binaryStr = atob(base64 || "");
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        blob = new Blob([bytes], { type: mimeType });
      } else {
        const response = await fetch(dataUrl);
        blob = await response.blob();
      }

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.style.display = "none";
      a.href = objectUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(objectUrl);
      }, 2000);

      useAppStore.getState().showNotification?.(
        `"${fileName}" downloaded successfully.`,
        "success"
      );
      showDownloadToast(fileName);
    } catch (err) {
      console.error("[handleDownloadDoc] Failed to download file", err);
      useAppStore.getState().showNotification?.(
        `Failed to download "${fileName}".`,
        "error"
      );
    }
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-background p-6 space-y-5">
      <div className="shrink-0 border-b border-border pb-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-foreground">Client Document Repository</h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              {allDocs.length} {allDocs.length === 1 ? "File" : "Files"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Unified archive of client KYC credentials, claims evidence &amp; police reports, carrier invoices, and policy schedules.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold shadow-sm hover:bg-primary/90 transition-all cursor-pointer">
          <UploadSimple size={14} weight="bold" />
          <span>Upload Document</span>
          <input type="file" multiple className="hidden" onChange={onUploadDocuments} />
        </label>
      </div>

      {/* Quick Filter Chips */}
      {allDocs.length > 0 && (
        <div className="flex items-center gap-2 pb-1 border-b border-border/50 text-xs">
          <button
            type="button"
            onClick={() => setFilterSource("all")}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer border ${
              filterSource === "all"
                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                : "bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
            }`}
          >
            All Files ({allDocs.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterSource("client")}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer border ${
              filterSource === "client"
                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                : "bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
            }`}
          >
            KYC &amp; Profile ({directCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterSource("claim")}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer border ${
              filterSource === "claim"
                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                : "bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
            }`}
          >
            Claims &amp; Evidence ({claimCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterSource("policy")}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer border ${
              filterSource === "policy"
                ? "bg-primary text-primary-foreground border-primary shadow-xs"
                : "bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
            }`}
          >
            Policies &amp; Invoices ({policyCount})
          </button>
        </div>
      )}

      <div className="flex-1">
        {filteredDocs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 rounded-2xl border border-dashed border-border bg-card/40 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-muted/40 border border-border flex items-center justify-center text-muted-foreground">
              <FolderOpen size={24} weight="duotone" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">No Documents Found</h3>
              <p className="text-xs text-muted-foreground max-w-sm mt-1">
                {filterSource === "all"
                  ? "Upload trade licenses, passports, NRIC, or attach documents in Claims and Policy modules."
                  : `No documents found in the "${filterSource}" category.`}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredDocs.map((doc, index) => {
              const fileName = doc?.name || `Document ${index + 1}`;
              const fileType = doc?.type || "Document";
              const docData = doc?.data || doc?.dataUrl || doc?.url || null;
              const hasData = typeof docData === "string" && docData.length > 0;
              const isPdf =
                fileName.toLowerCase().endsWith(".pdf") ||
                fileType.toLowerCase().includes("pdf") ||
                fileType.toLowerCase().includes("invoice");
              const isImage =
                fileName.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|svg)$/i) ||
                fileType.toLowerCase().includes("image");

              return (
                <div
                  key={`${fileName}-${index}`}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm hover:border-primary/40 transition-all flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      {isPdf ? (
                        <FilePdf size={20} weight="duotone" />
                      ) : isImage ? (
                        <FileImage size={20} weight="duotone" />
                      ) : (
                        <FileText size={20} weight="duotone" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-foreground" title={fileName}>
                        {fileName}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-muted text-muted-foreground border border-border/50">
                          {fileType}
                        </span>
                        {doc.category === "claim" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            {doc.source}
                          </span>
                        )}
                        {doc.category === "policy" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                            {doc.source}
                          </span>
                        )}
                        {doc.category === "client" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            Client KYC
                          </span>
                        )}
                      </div>
                      {doc.policyNo && doc.category !== "policy" && (
                        <p className="text-[10px] text-muted-foreground font-mono mt-1">
                          Policy: {doc.policyNo}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border/50">
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {doc.size || (doc.uploadedAt ? doc.uploadedAt.slice(0, 10) : "Verified File")}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {hasData ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setViewingDoc({ ...doc, data: docData, dataUrl: docData })}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold transition-colors cursor-pointer border-none"
                            title="View Document"
                          >
                            <Eye size={12} weight="bold" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc({ ...doc, data: docData, dataUrl: docData })}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            title="Download File"
                          >
                            <DownloadSimple size={12} />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-muted-foreground/60 italic px-1">
                          No file data
                        </span>
                      )}
                      {!doc.isPolicyDoc && !doc.isClaimDoc && (
                        <button
                          type="button"
                          onClick={() => onRemoveDocument?.(index)}
                          className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors border-none bg-transparent cursor-pointer"
                          title="Remove document"
                        >
                          <Trash size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Document Viewer Modal ── */}
      {viewingDoc && (
        <DocumentViewerModal
          doc={viewingDoc}
          onDownload={() => handleDownloadDoc(viewingDoc)}
          onClose={() => setViewingDoc(null)}
        />
      )}
    </div>
  );
}

// ─── INTERACTIVE DOCUMENT VIEWER MODAL ────────────────────────────────────────
function DocumentViewerModal({ doc, onDownload, onClose }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!doc) return null;
  const docData = doc.data || doc.dataUrl || doc.url || null;
  const isImage =
    docData?.startsWith("data:image/") ||
    /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(doc.name || "");
  const isPdf =
    docData?.startsWith("data:application/pdf") ||
    /\.pdf$/i.test(doc.name || "");

  const modalJsx = (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className={`w-full ${isPdf ? "max-w-5xl" : "max-w-4xl"} max-h-[94vh] rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 bg-muted/20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              {isPdf ? (
                <FilePdf size={18} weight="duotone" />
              ) : isImage ? (
                <FileImage size={18} weight="duotone" />
              ) : (
                <FileText size={18} weight="duotone" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-foreground truncate">{doc.name || "Document Preview"}</h3>
              <p className="text-[11px] text-muted-foreground">{doc.type || "Document File"}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {docData && (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors border-none cursor-pointer"
                title="Download File"
              >
                <DownloadSimple size={13} weight="bold" />
                <span>Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors border-none bg-transparent cursor-pointer"
              title="Close Preview"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Content Preview */}
        <div className="flex-1 overflow-auto bg-black/20 flex flex-col items-center justify-center min-h-[420px]">
          {isPdf && docData ? (
            <PdfViewer
              data={docData}
              fileName={doc.name}
              onDownload={onDownload}
              className="h-full w-full"
            />
          ) : isImage && docData ? (
            <div className="p-4 flex items-center justify-center max-h-[75vh]">
              <img
                src={docData}
                alt={doc.name}
                className="max-h-[72vh] max-w-full rounded-lg object-contain shadow-md"
              />
            </div>
          ) : docData ? (
            <div className="text-center space-y-3 p-8">
              <div className="w-14 h-14 rounded-2xl bg-muted/60 mx-auto flex items-center justify-center text-muted-foreground">
                <FileText size={28} weight="duotone" />
              </div>
              <p className="text-sm font-semibold text-foreground">{doc.name}</p>
              <p className="text-xs text-muted-foreground">Preview not directly supported for this format.</p>
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors border-none cursor-pointer"
              >
                <DownloadSimple size={14} weight="bold" />
                <span>Download {doc.name}</span>
              </button>
            </div>
          ) : (
            <div className="text-center text-xs text-muted-foreground p-8">
              File content data is not available. Please re-upload this document.
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}

// ─── Client sidebar ────────────────────────────────────────────────────────────
function ClientSidebar(props) {
  return <ClientSidebarRail {...props} />;
}

// ─── Root export ───────────────────────────────────────────────────────────────
// ─── Activity Tab helpers ──────────────────────────────────────────────────────
const EVENT_META = {
  "New Business":  { color: "#22c55e", bg: "#dcfce7", label: "New Business"  },
  "Endorsement":   { color: "#3b82f6", bg: "#dbeafe", label: "Endorsement"   },
  "Renewal":       { color: "#8b5cf6", bg: "#ede9fe", label: "Renewal"       },
  "Rebound":       { color: "#0ea5e9", bg: "#e0f2fe", label: "Rebound"       },
  "Requoted":      { color: "#f59e0b", bg: "#fef3c7", label: "Requoted"      },
  "Cancellation":  { color: "#ef4444", bg: "#fee2e2", label: "Cancelled"     },
  "Reinstatement": { color: "#10b981", bg: "#d1fae5", label: "Reinstated"    },
  "Edited":        { color: "#6b7280", bg: "#f3f4f6", label: "Correction"    },
};

function EventBadge({ event }) {
  const m = EVENT_META[event] || { color: "#6b7280", bg: "#f3f4f6", label: event || "—" };
  const icons = {
    "New Business":  <ArrowCircleDown size={13} weight="fill" />,
    "Endorsement":   <PencilSimple    size={13} weight="fill" />,
    "Renewal":       <ArrowCounterClockwise size={13} weight="bold" />,
    "Rebound":       <Swap            size={13} weight="bold" />,
    "Requoted":      <Swap            size={13} weight="bold" />,
    "Cancellation":  <XCircle         size={13} weight="fill" />,
    "Reinstatement": <ArrowCircleUp   size={13} weight="fill" />,
    "Edited":        <Pen             size={13} weight="fill" />,
  };
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
      style={{ background: m.bg, color: m.color }}>
      {icons[event] || null}
      {m.label}
    </span>
  );
}

function ActivityRow({ txn, symbol, isLast }) {
  const [open, setOpen] = useState(false);
  const m = EVENT_META[txn.event] || { color: "#6b7280", bg: "#f3f4f6" };
  const icons = {
    "New Business":  <ArrowCircleDown size={14} weight="fill" />,
    "Endorsement":   <PencilSimple    size={14} weight="fill" />,
    "Renewal":       <ArrowCounterClockwise size={14} weight="bold" />,
    "Rebound":       <Swap            size={14} weight="bold" />,
    "Requoted":      <Swap            size={14} weight="bold" />,
    "Cancellation":  <XCircle         size={14} weight="fill" />,
    "Reinstatement": <ArrowCircleUp   size={14} weight="fill" />,
    "Edited":        <Pen             size={14} weight="fill" />,
  };
  const hasDetails = txn.details && (
    txn.details.driversAdded?.length   ||
    txn.details.driversRemoved?.length ||
    txn.details.addonsAdded?.length    ||
    txn.details.addonsRemoved?.length  ||
    txn.details.coverageChanges?.length||
    txn.details.vehicleChanged         ||
    txn.details.carrierChanged
  );
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center shrink-0" style={{ width: 28 }}>
        <div className="flex h-7 w-7 items-center justify-center rounded-full shrink-0 mt-0.5"
          style={{ background: m.bg, color: m.color }}>
          {icons[txn.event] || <PencilSimple size={13} />}
        </div>
        {!isLast && <div className="w-px flex-1 mt-1" style={{ background: "var(--border)", minHeight: 16 }} />}
      </div>
      <div className="flex-1 mb-4 rounded border border-border bg-card overflow-hidden shadow-sm">
        <div className="flex items-start justify-between gap-3 px-4 py-3 cursor-pointer select-none"
          onClick={() => hasDetails && setOpen((o) => !o)}>
          <div className="flex flex-col gap-1.5 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <EventBadge event={txn.event} />
              <span className="text-xs text-muted-foreground font-mono">{txn.policyNumber || txn.policyNo || "—"}</span>
              {txn.carrier && <span className="text-xs text-muted-foreground">· {txn.carrier}</span>}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[11px] text-muted-foreground">
                {txn.createdAt ? (
                  `${formatDateHuman(txn.createdAt)} ${new Date(txn.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                ) : "—"}
              </span>
              {txn.policyType    && <span className="text-[11px] text-muted-foreground capitalize">{txn.policyType}</span>}
              {txn.effectiveDate && <span className="text-[11px] text-muted-foreground">Eff: {formatDisplayDate(txn.effectiveDate)}</span>}
              {txn.expiryDate    && <span className="text-[11px] text-muted-foreground">Exp: {formatDisplayDate(txn.expiryDate)}</span>}
            </div>
            {txn.note && <p className="text-xs text-muted-foreground italic">{txn.note}</p>}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {txn.premium != null && txn.premium !== 0 && (
              <div className="text-right">
                <p className="text-sm font-bold text-foreground">{symbol}{Number(txn.premium).toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground">premium</p>
              </div>
            )}
            {hasDetails && (
              <span className="text-muted-foreground">
                {open ? <CaretUp size={14} /> : <CaretDown size={14} />}
              </span>
            )}
          </div>
        </div>
        {open && hasDetails && (
          <div className="border-t border-border px-4 py-3 flex flex-col gap-2 bg-muted/20">
            {txn.details?.driversAdded?.length > 0 && (
              <div className="flex gap-2 text-xs">
                <span className="text-muted-foreground shrink-0 w-32">Drivers Added</span>
                <span className="font-medium text-foreground">{txn.details.driversAdded.join(", ")}</span>
              </div>
            )}
            {txn.details?.driversRemoved?.length > 0 && (
              <div className="flex gap-2 text-xs">
                <span className="text-muted-foreground shrink-0 w-32">Drivers Removed</span>
                <span className="text-foreground">{txn.details.driversRemoved.join(", ")}</span>
              </div>
            )}
            {txn.details?.addonsAdded?.length > 0 && (
              <div className="flex gap-2 text-xs">
                <span className="text-muted-foreground shrink-0 w-32">Add-ons Added</span>
                <span className="font-medium text-foreground">{txn.details.addonsAdded.join(", ")}</span>
              </div>
            )}
            {txn.details?.addonsRemoved?.length > 0 && (
              <div className="flex gap-2 text-xs">
                <span className="text-muted-foreground shrink-0 w-32">Add-ons Removed</span>
                <span className="text-foreground">{txn.details.addonsRemoved.join(", ")}</span>
              </div>
            )}
            {txn.details?.vehicleChanged && (
              <div className="flex gap-2 text-xs">
                <span className="text-muted-foreground shrink-0 w-32">Vehicle Changed</span>
                <span className="font-medium text-foreground">{txn.details.vehicleChanged}</span>
              </div>
            )}
            {txn.details?.carrierChanged && (
              <div className="flex gap-2 text-xs">
                <span className="text-muted-foreground shrink-0 w-32">Carrier Changed</span>
                <span className="text-foreground">{txn.details.carrierChanged}</span>
              </div>
            )}
            {Array.isArray(txn.details?.coverageChanges) && txn.details.coverageChanges.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Coverage Changes</span>
                {txn.details.coverageChanges.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground w-32 shrink-0">{c.field}</span>
                    <span className="text-destructive line-through opacity-70">{c.from || "—"}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="text-foreground font-medium">{c.to || "—"}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ActivityTab({ clientActivity, symbol }) {
  const [filter, setFilter] = useState("All");
  const eventTypes = ["All", ...Array.from(new Set(clientActivity.map((t) => t.event).filter(Boolean)))];
  const filtered   = filter === "All" ? clientActivity : clientActivity.filter((t) => t.event === filter);

  const handleExport = () => {
    const headers = ["Date","Policy No.","Event","Carrier","Policy Type","Premium","Effective","Expiry","Note"];
    const rows = filtered.map((t) => [
      t.createdAt ? formatDisplayDate(t.createdAt) : "",
      t.policyNumber || t.policyNo || "",
      t.event || "",
      t.carrier || "",
      t.policyType || "",
      t.premium || "",
      t.effectiveDate ? formatDisplayDate(t.effectiveDate) : "",
      t.expiryDate ? formatDisplayDate(t.expiryDate) : "",
      (t.note || "").replace(/,/g, ";"),
    ]);
    const csv  = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = `activity-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-auto bg-background flex flex-col">
      <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 shrink-0 flex-wrap">
        <div>
          <p className="text-sm font-semibold text-foreground">Policy Activity</p>
          <p className="text-xs text-muted-foreground mt-0.5">Full history of changes, renewals, endorsements and cancellations.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <FunnelSimple size={13} className="text-muted-foreground shrink-0" />
          {eventTypes.map((e) => (
            <button key={e} type="button" onClick={() => setFilter(e)}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer border transition-colors"
              style={{
                borderColor: filter === e ? "hsl(var(--primary))" : "var(--border)",
                background:  filter === e ? "color-mix(in srgb, hsl(var(--primary)) 10%, transparent)" : "transparent",
                color:       filter === e ? "hsl(var(--primary))" : "var(--muted-foreground)",
              }}>
              {e}{e !== "All" && <span className="ml-1 opacity-60">({clientActivity.filter((t) => t.event === e).length})</span>}
            </button>
          ))}
          <button type="button" onClick={handleExport} disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-sm border border-border bg-background text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ml-2">
            <DownloadSimple size={13} /> Export CSV
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {filtered.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-xs text-muted-foreground">
            No activity recorded yet for this client.
          </div>
        ) : (
          <div className="flex flex-col">
            {filtered.map((txn, i) => (
              <ActivityRow key={txn.id || i} txn={txn} symbol={symbol} isLast={i === filtered.length - 1} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main ──────────────────────────────────────────────────────────────────────
export default function ClientView({
  clientId,
  initialTab = "overview",
  onTabChange,
  onBack,
  setActivePage: setActivePageProp,
  selectedClient,
  setSelectedClient,
  setViewingClient,
  setClientBreadcrumbSource,
  clientBreadcrumbSource,
}) {
  const { settings }      = useSettings();
  const { fmt, symbol }   = useCurrency();
  const clients           = useAppStore((s) => s.clients);
  const policyDraft       = useAppStore((s) => s.policyDraft ?? s.draftContext);
  const setActivePage     = setActivePageProp ?? useAppStore((s) => s.setActivePage);
  const activityFocus        = useAppStore((s) => s.activityFocus);
  const setPolicyDraft    = useAppStore((s) => s.setPolicyDraft ?? s.setDraftContext);
  const setActiveClientId = useAppStore((s) => s.setActiveClientId);
  const activeClientId = useAppStore((s) => s.activeClientId);
  const clearActivityFocus   = useAppStore((s) => s.clearActivityFocus);
  const allTxnsRaw  = useAppStore((s) => s.transactions);
  const allPoliciesRaw = useAppStore((s) => s.policies);
  const allClaimsRaw   = useAppStore((s) => s.claims);
  const allCommissionsRaw = useAppStore((s) => s.commissions);
  const addClaim    = useAppStore((s) => s.addClaim);
  const updateClaim = useAppStore((s) => s.updateClaim);
  const deleteClaim = useAppStore((s) => s.deleteClaim);
  const updateClient = useAppStore((s) => s.updateClient);
  const updatePolicy = useAppStore((s) => s.updatePolicy);
  const reactivateClient = useAppStore((s) => s.reactivateClient);
  const getClientActivity = useAppStore((s) => s.getClientActivity);
  const quoteDraftsStore = useAppStore((s) => s.quoteDrafts ?? []);

  const handleBack = () => {
    if (typeof onBack === "function") {
      onBack();
    } else if (typeof setActivePageProp === "function") {
      setActivePageProp("Clients");
    } else if (typeof setActivePage === "function") {
      setActivePage("Clients");
    }
  };

  const allTxns = useMemo(
    () => (allTxnsRaw ?? []).filter((txn) => txn && txn.id),
    [allTxnsRaw]
  );
  const [dbClientPolicies, setDbClientPolicies] = useState([]);

  const rawPropId = typeof clientId === "object" ? clientId?.id : clientId;
  // Priority: explicit prop > selectedClient prop > activeClientId > policyDraft clientId
  const resolvedId = rawPropId || selectedClient?.id || activeClientId || policyDraft?.clientId;

  useEffect(() => {
    if (!resolvedId) return;
    let isMounted = true;
    (async () => {
      try {
        const { dbInspectClientDependencies } = await import("../db/queries");
        const deps = await dbInspectClientDependencies(resolvedId);
        if (isMounted && Array.isArray(deps?.policies)) {
          setDbClientPolicies(deps.policies);
        }
      } catch (err) {
        console.warn("[ClientView] Failed to fetch client-specific policies:", err);
      }
    })();
    return () => { isMounted = false; };
  }, [resolvedId]);

  const allPolicies = useMemo(() => {
    const list = [...(allPoliciesRaw ?? [])];
    const seen = new Set(list.map((p) => String(p?.id || "")));
    for (const p of dbClientPolicies) {
      if (p && p.id && !seen.has(String(p.id))) {
        list.push(p);
        seen.add(String(p.id));
      }
    }
    return list.filter((policy) => policy && policy.id);
  }, [allPoliciesRaw, dbClientPolicies]);

  const allClaims = useMemo(
    () => (allClaimsRaw ?? []).filter((claim) => claim && claim.id),
    [allClaimsRaw]
  );

  const [fetchedDbClient, setFetchedDbClient] = useState(null);
  const [isLoadingClient, setIsLoadingClient] = useState(false);

  useEffect(() => {
    if (!resolvedId) return;
    const strResolved = String(resolvedId);
    if (typeof setViewingClient === "function") {
      setViewingClient((prev) => {
        const prevId = typeof prev === "object" ? prev?.id : prev;
        return String(prevId || "") === strResolved ? prev : resolvedId;
      });
    }
    if (typeof setActiveClientId === "function" && String(activeClientId || "") !== strResolved) {
      setActiveClientId(resolvedId);
    }
  }, [resolvedId, activeClientId, setViewingClient, setActiveClientId]);

  const premiumBook = useMemo(
    () => selectClientPremiumBook(allPolicies, resolvedId),
    [allPolicies, resolvedId]
  );

  const rawClient = useMemo(() => {
    if (!resolvedId) return null;
    const strId = String(resolvedId).trim().toLowerCase();

    // 1. Check in-memory store clients
    const fromStore = (clients || []).find((c) => {
      if (!c) return false;
      return (
        String(c.id || "").toLowerCase() === strId ||
        String(c.clientNumber || "").toLowerCase() === strId ||
        String(c.sourceRecordId || "").toLowerCase() === strId
      );
    });
    if (fromStore) return fromStore;

    // 2. Check selectedClient prop if provided
    if (
      selectedClient &&
      (String(selectedClient.id || "").toLowerCase() === strId ||
        String(selectedClient.clientNumber || "").toLowerCase() === strId ||
        String(selectedClient.sourceRecordId || "").toLowerCase() === strId)
    ) {
      return selectedClient;
    }

    // 3. Check fetchedDbClient state
    if (
      fetchedDbClient &&
      (String(fetchedDbClient.id || "").toLowerCase() === strId ||
        String(fetchedDbClient.clientNumber || "").toLowerCase() === strId ||
        String(fetchedDbClient.sourceRecordId || "").toLowerCase() === strId)
    ) {
      return fetchedDbClient;
    }

    return null;
  }, [clients, resolvedId, selectedClient, fetchedDbClient]);

  // Asynchronous SQLite fallback if client is not in memory
  useEffect(() => {
    if (!resolvedId || rawClient) {
      setIsLoadingClient(false);
      return;
    }

    let isMounted = true;
    setIsLoadingClient(true);

    const fetchDirect = async () => {
      try {
        const getFn = useAppStore.getState().getClientById;
        let found = null;
        if (typeof getFn === "function") {
          found = await getFn(resolvedId);
        }
        if (!found) {
          const { dbGetClientById } = await import("../db/queries");
          found = await dbGetClientById(resolvedId);
        }
        if (isMounted) {
          if (found) {
            setFetchedDbClient(found);
            const currentClients = useAppStore.getState().clients || [];
            if (!currentClients.some((c) => c.id === found.id)) {
              useAppStore.setState({ clients: [found, ...currentClients] });
            }
          }
          setIsLoadingClient(false);
        }
      } catch (err) {
        console.error("[ClientView] Direct SQLite client fetch failed:", err);
        if (isMounted) setIsLoadingClient(false);
      }
    };

    fetchDirect();

    return () => {
      isMounted = false;
    };
  }, [resolvedId, rawClient]);

  const client = useMemo(() => {
    if (!rawClient) return null;
    let extra = {};
    if (typeof rawClient.data === "string" && rawClient.data.trim()) {
      try {
        extra = JSON.parse(rawClient.data);
      } catch {}
    } else if (typeof rawClient.data === "object" && rawClient.data !== null) {
      extra = rawClient.data;
    }
    return {
      ...extra,
      ...rawClient,
      notes: rawClient.notes || rawClient.internalNotes || extra.notes || extra.internalNotes || "",
      internalNotes: rawClient.internalNotes || rawClient.notes || extra.internalNotes || extra.notes || "",
      idNumber: rawClient.idNumber || extra.idNumber || rawClient.panNumber || rawClient.aadharNumber || rawClient.sstRegNo || "",
      occupation: rawClient.occupation || extra.occupation || rawClient.designation || "",
      designation: rawClient.designation || extra.occupation || rawClient.occupation || "",
      taxId: rawClient.taxId || extra.taxId || rawClient.sstRegNo || "",
      customFields: extra.customFields || extra.extras || rawClient.customFields || {},
    };
  }, [rawClient]);

  const [dbActivity, setDbActivity] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [expandedActivityId, setExpandedActivityId] = useState(null);
  const [deleteGuardEntity, setDeleteGuardEntity] = useState(null);
  const [showArchivedQuotePrompt, setShowArchivedQuotePrompt] = useState(false);

  useEffect(() => {
    if (!resolvedId) return;
    let isMounted = true;
    const fetchTimeline = async () => {
      const fetchFn = useAppStore.getState().getClientActivity;
      if (typeof fetchFn === "function") {
        try {
          setLoadingActivity(true);
          const items = await fetchFn(resolvedId);
          if (isMounted) setDbActivity(items || []);
        } catch {
          if (isMounted) setDbActivity([]);
        } finally {
          if (isMounted) setLoadingActivity(false);
        }
      }
    };
    fetchTimeline();
    return () => { isMounted = false; };
  }, [resolvedId, client?.status, client?.updatedAt, client?.name, allTxnsRaw?.length, allPoliciesRaw?.length, allCommissionsRaw?.length, allClaimsRaw?.length]);

  const handleReactivateClient = async () => {
    if (!client?.id) return;
    try {
      if (typeof reactivateClient === "function") {
        await reactivateClient(client.id);
      } else if (typeof updateClient === "function") {
        await updateClient(client.id, { status: "Active" });
      }
      // Re-fetch timeline
      if (typeof getClientActivity === "function") {
        const items = await getClientActivity(client.id);
        setDbActivity(items || []);
      }
    } catch (err) {
      console.error("[ClientView] Failed to reactivate client", err);
      showToast("Failed to reactivate client: " + (err.message || "Unknown error"), "error");
    }
  };

useEffect(() => {
  if (typeof setSelectedClient !== "function" || !client?.id) return;
  const currentSelectedId = String(selectedClient?.id || "");
  const newClientId = String(client.id);
  if (currentSelectedId !== newClientId) {
    setSelectedClient(client);
  }
}, [client?.id, selectedClient?.id, setSelectedClient]);

  // Add this line:
  const hasActiveDraftOrEdit =
    !!policyDraft &&
    policyDraft.clientId === resolvedId &&
    (policyDraft.policyType || policyDraft.editingPolicy);

  // All activity rows for this client
  const clientActivity = useMemo(() => {
    return allTxns
      .filter((t) => t.clientId === resolvedId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [allTxns, resolvedId]);

  function formatActivityNote(note, event) {
    if (!note || typeof note !== "string") return note || "—";
    const trimmed = note.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.updatedKeys && Array.isArray(parsed.updatedKeys)) {
          const cleanKeys = parsed.updatedKeys
            .filter((k) => !["createdAt", "updatedAt", "id", "__numberingMeta", "agentId", "agencyId", "sourceSystem", "sourceRecordId", "data", "taxLabel", "taxRate", "phoneCode", "dateFormat"].includes(k))
            .map((k) => {
              if (k === "name" || k === "displayName" || k === "businessName" || k === "fullName") return "Name / Entity";
              if (k === "email" || k === "phone" || k === "address") return "Contact Info";
              if (k === "taxId" || k === "registrationNumber" || k === "idNumber" || k === "idType") return "KYC / Tax ID";
              if (k === "status") return "Status";
              return k.replace(/([A-Z])/g, " $1").toLowerCase();
            });
          const uniqueKeys = Array.from(new Set(cleanKeys));
          if (uniqueKeys.length > 0) {
            return `Profile updated (${uniqueKeys.slice(0, 3).join(", ")}${uniqueKeys.length > 3 ? ` +${uniqueKeys.length - 3} more` : ""})`;
          }
          return "Client profile & KYC details updated";
        }
        if (parsed.reason) return `Reason: ${parsed.reason}`;
        if (parsed.name && parsed.email) return `Account registered (${parsed.name} • ${parsed.email})`;
        if (parsed.name) return `Profile updated for ${parsed.name}`;
        return "Client profile details updated";
      } catch {
        return note;
      }
    }
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      return "Profile & account attributes updated";
    }
    return note;
  }

  const combinedActivity = useMemo(() => {
    const rawList = (dbActivity && dbActivity.length > 0) ? dbActivity : clientActivity.map((t) => ({
      id: t.id,
      type: "TRANSACTION",
      event: t.event || t.txType || "Transaction",
      title: `${t.event || t.txType || "Transaction"}: ${t.policyNumber || t.policyNo || "Policy"}`,
      policyNumber: t.policyNumber || t.policyNo,
      insurer: t.carrier || t.insurer,
      note: t.note || t.description || "",
      amount: t.amount ?? t.premium,
      timestamp: t.createdAt || t.date || new Date().toISOString(),
      details: t.details,
    }));

    return rawList.map((item) => ({
      ...item,
      note: formatActivityNote(item.note, item.event),
    }));
  }, [dbActivity, clientActivity]);

  const startTab =
    (policyDraft?.clientId === resolvedId && policyDraft?.openTab)
      ? policyDraft.openTab
      : (initialTab || "overview");

  const [activeTab,          setActiveTab]        = useState(startTab);
  
  const handleTabSwitch = (newTab) => {
    setActiveTab(newTab);
    // Immediate frame paint for tab UI, defer history sync to next frame
    requestAnimationFrame(() => {
      onTabChange?.(newTab);
    });
  };

  useEffect(() => {
    if (initialTab && initialTab !== activeTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    const handleTabNav = (e) => {
      const targetTab = e.detail?.tab || e.detail?.tabId;
      if (targetTab && TABS.some(t => t.key === targetTab)) {
        setActiveTab(targetTab);
        onTabChange?.(targetTab);
      }
    };
    const handleClientNav = (e) => {
      const targetTab = e.detail?.tab;
      if (targetTab && TABS.some(t => t.key === targetTab)) {
        setActiveTab(targetTab);
        onTabChange?.(targetTab);
      }
    };
    window.addEventListener("pelsure-navigate-tab", handleTabNav);
    window.addEventListener("pelsure-navigate-client", handleClientNav);
    return () => {
      window.removeEventListener("pelsure-navigate-tab", handleTabNav);
      window.removeEventListener("pelsure-navigate-client", handleClientNav);
    };
  }, [onTabChange]);

  const [sidebarCollapsed,   setSidebarCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth < 1280;
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      if (typeof window !== "undefined" && window.innerWidth < 1280) {
        setSidebarCollapsed(true);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  const [selectedPolicy,     setSelectedPolicy]   = useState(null);
  const [editingPolicyForInspector, setEditingPolicyForInspector] = useState(null);
  const [showAddPolicyModal, setShowAddPolicyModal] = useState(false);
  const [showQuoteTypeModal, setShowQuoteTypeModal] = useState(false);
  const [endorsingPolicy, setEndorsingPolicy] = useState(null);
  const [endorsementPreviewDoc, setEndorsementPreviewDoc] = useState(null);
  const commercialClient = isCommercialClientRecord(client);

  useEffect(() => {
    if (activityFocus) {
      if (activeTab !== "activity") {
        setActiveTab("activity");
      }
      clearActivityFocus();
      return;
    }

    if (!policyDraft?.openTab) return;
    if (policyDraft.clientId && String(policyDraft.clientId) !== String(resolvedId)) return;

    const targetTab = policyDraft.openTab;
    if (activeTab !== targetTab) {
      setActiveTab(targetTab);
    }

    // Consume openTab once so tab selection is not locked to it.
    if (policyDraft.openTab !== undefined) {
      setPolicyDraft?.({
        ...policyDraft,
        openTab: undefined,
      });
    }
  }, [activityFocus, policyDraft?.openTab, policyDraft?.clientId, resolvedId]);

  useEffect(() => {
    if (!policyDraft?.openPolicyActionModal) return;
    if (policyDraft?.clientId && policyDraft.clientId !== client?.id) return;
    if (!client) return;

    // Open the full Quote Type modal (larger selector) AND clear the flag
    setShowQuoteTypeModal(true);
    // Clear the flag immediately to prevent re-triggering
    setPolicyDraft?.({
      ...policyDraft,
      openPolicyActionModal: undefined,
    });
  }, [policyDraft?.openPolicyActionModal, client?.id]);

  useEffect(() => {
    if (!showAddPolicyModal && !showArchivedQuotePrompt) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (showAddPolicyModal) setShowAddPolicyModal(false);
        else if (showArchivedQuotePrompt) setShowArchivedQuotePrompt(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showAddPolicyModal, showArchivedQuotePrompt]);

  const handleStartQuote = () => {
    if (!client?.id) return;

    if (String(client.status).toLowerCase() === "archived") {
      setShowArchivedQuotePrompt(true);
      return;
    }

    useAppStore.getState().setActiveClientId(client.id);

    setShowQuoteTypeModal(true);
  };

  const handleSidebarPhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !client?.id || typeof updateClient !== "function") return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const photoData = String(ev.target?.result || "");
      try {
        await updateClient(client.id, { photo: photoData, profilePhoto: photoData });
      } catch (error) {
        console.error("[ClientView] Failed to persist sidebar photo", error);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSidebarPhotoRemove = async () => {
    if (!client?.id || typeof updateClient !== "function") return;
    try {
      await updateClient(client.id, { photo: "", profilePhoto: "" });
    } catch (error) {
      console.error("[ClientView] Failed to remove sidebar photo", error);
    }
  };

  const handleDocumentsUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !client?.id || typeof updateClient !== "function") return;

    Promise.all(
      files.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
              const res = String(ev.target?.result || "");
              resolve({
                name: file.name,
                type: file.type || "Document",
                size: `${(file.size / 1024).toFixed(1)} KB`,
                data: res,
                dataUrl: res,
                uploadedAt: new Date().toISOString(),
              });
            };
            reader.readAsDataURL(file);
          })
      )
    ).then(async (uploadedDocs) => {
      try {
        await updateClient(client.id, {
          documents: [...(Array.isArray(client.documents) ? client.documents : []), ...uploadedDocs],
        });
        useAppStore.getState().showNotification?.(
          `Uploaded ${uploadedDocs.length} document${uploadedDocs.length === 1 ? "" : "s"} successfully.`,
          "success"
        );
      } catch (error) {
        console.error("[ClientView] Failed to persist documents", error);
        useAppStore.getState().showNotification?.("Failed to persist uploaded documents.", "error");
      }
    });

    e.target.value = "";
  };

  const handlePrintClientPolicy = (pol) => {
    if (!pol || !client) return;
    const policyTxList = Array.isArray(allTxns)
      ? allTxns.filter((t) => String(t.policyId) === String(pol.id) || String(t.policyNo) === String(pol.policyNo || pol.policyNumber))
      : [];
    const mergedAgency = {
      ...(settings?.generalSettings || {}),
      ...(settings || {}),
      currencySymbol: symbol || "₹",
    };
    const html = generatePolicySummaryHtml(pol, client, mergedAgency, policyTxList);
    const policyNo = pol.policyNo || pol.policyNumber || pol.id || "Schedule";
    openPrintDocument(html, `Policy Schedule - ${policyNo}`);
  };

  const handleDocumentRemove = async (index) => {
    if (!client?.id || typeof updateClient !== "function") return;
    try {
      await updateClient(client.id, {
        documents: (Array.isArray(client.documents) ? client.documents : []).filter((_, i) => i !== index),
      });
    } catch (error) {
      console.error("[ClientView] Failed to remove document", error);
    }
  };

  if (isLoadingClient) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-muted-foreground">Loading client dossier...</p>
        </div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
            <User size={24} className="text-muted-foreground" />
          </div>
          <p className="text-sm font-semibold text-foreground">Client not found</p>
          <p className="text-xs text-muted-foreground">The client may have been deleted</p>
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg border border-border bg-background text-sm text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Back to Clients
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden bg-background">

            <ClientSidebar
        client={client}
          premiumBook={premiumBook}
        onBack={handleBack}
        settings={settings}
              symbol={symbol}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((p) => !p)}
        onUploadPhoto={handleSidebarPhotoUpload}
        onRemovePhoto={handleSidebarPhotoRemove}
        onReactivate={handleReactivateClient}
      />

      <div className="flex flex-1 flex-col min-h-0 min-w-0 overflow-hidden">

        {/* Tab bar */}
        <div className="shrink-0 border-b border-border bg-card">
          <div className="flex overflow-x-auto scrollbar-none">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    handleTabSwitch(tab.key);
                  }}
                  className="relative shrink-0 px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer border-none bg-transparent whitespace-nowrap"
                  style={{ color: isActive ? "hsl(var(--primary))" : "var(--muted-foreground)" }}
                >
                  {tab.label}
                  {isActive && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-full"
                      style={{ background: "hsl(var(--primary))" }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab content */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-background">
          {activeTab === "overview" ? (
            <ClientOverviewTab
              client={client}
              policies={allPolicies}
              claims={allClaims}
              transactions={allTxns}
              activity={combinedActivity}
              settings={settings}
              symbol={symbol}
              fmt={fmt}
              onStartQuote={handleStartQuote}
              onAddPolicy={() => setShowAddPolicyModal(true)}
              onSelectPolicy={(p) => setSelectedPolicy(p)}
              onSelectClient={(targetClient) => {
                if (targetClient?.id) {
                  const targetId = String(targetClient.id);
                  if (typeof setViewingClient === "function") setViewingClient(targetId);
                  if (typeof setActiveClientId === "function") setActiveClientId(targetId);
                  if (typeof setSelectedClient === "function") setSelectedClient(targetClient);
                  if (typeof setPolicyDraft === "function") {
                    setPolicyDraft({ ...(policyDraft || {}), clientId: targetId, editingPolicy: null });
                  }
                }
              }}
              onPrintPolicy={(p) => handlePrintClientPolicy(p)}
              onNavigateTab={(tabKey) => handleTabSwitch(tabKey)}
              onUpdateClient={updateClient}
              onReactivate={handleReactivateClient}
            />
          ) : activeTab === "policies" ? (
            <PoliciesTab
              client={client}
              policies={allPolicies}
              fmt={fmt}
              onPrintPolicy={(p) => handlePrintClientPolicy(p)}
              onSelectPolicy={(p) => setSelectedPolicy(p)}
              onUpdatePolicy={updatePolicy}
              onEndorsePolicy={(p) => setEndorsingPolicy(p)}
            />
          ) : activeTab === "installments" ? (
            <InstallmentsTab
              client={client}
              policies={allPolicies}
              settings={settings}
              fmt={fmt}
            />
          ) : activeTab === "quotes" ? (
            <ClientQuotesTab
              client={client}
              policies={allPolicies}
              settings={settings}
              fmt={fmt}
              onStartNewQuote={handleStartQuote}
              setActivePage={setActivePage}
              setActivePageProp={setActivePageProp}
              setPolicyDraft={setPolicyDraft}
              clientBreadcrumbSource={clientBreadcrumbSource}
              setClientBreadcrumbSource={setClientBreadcrumbSource}
              setSelectedClient={setSelectedClient}
              setViewingClient={setViewingClient}
              onSelectPolicy={(p) => setSelectedPolicy(p)}
            />
          ) : activeTab === "claims" ? (
  <ClaimsTab
    client={client}
    claims={allClaims}
    policies={allPolicies}
    settings={settings}
    fmt={fmt}
    onAddClaim={() => {
      setPolicyDraft({
        ...(policyDraft || {}),
        prefillClientId: client.id,
        returnPage: "ClientView",
        openTab: "claims",
        returnTab: "claims",
      });
      setActivePage("AddClaim");
    }}
    onUpdateClaim={updateClaim}
    onDeleteClaim={(claim) => setDeleteGuardEntity({ type: "claim", entity: claim })}
  />
) : activeTab === "activity" ? (
  <div className="min-h-full bg-background">
    
    <div className="px-5 py-4 border-b border-border flex items-center justify-between">
      <div>
        <p className="text-sm font-semibold text-foreground">Client Audit & Activity History</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Immutable chronological audit log of all account lifecycle events, bound policies, legal cancellations, and claims.
        </p>
      </div>
      {client?.status === "Archived" && (
        <button
          type="button"
          onClick={handleReactivateClient}
          className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white cursor-pointer shadow-sm hover:opacity-90 transition-opacity"
          style={{ background: "#2563eb" }}
        >
          <ArrowCounterClockwise size={14} weight="bold" />
          Reactivate Client Account
        </button>
      )}
    </div>

    <div className="px-5 py-3 overflow-x-auto">
      {loadingActivity ? (
        <div className="flex h-32 items-center justify-center text-xs text-muted-foreground">
          Loading audit trail & activity timeline...
        </div>
      ) : combinedActivity.length === 0 ? (
        <div className="flex h-32 items-center justify-center text-xs text-muted-foreground">
          No activity recorded yet for this client.
        </div>
      ) : (
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/20">
              <th className="px-3 py-2 text-left text-xs text-muted-foreground">When</th>
              <th className="px-3 py-2 text-left text-xs text-muted-foreground">Event / Category</th>
              <th className="px-3 py-2 text-left text-xs text-muted-foreground">Reference</th>
              <th className="px-3 py-2 text-left text-xs text-muted-foreground">Insurer / Scope</th>
              <th className="px-3 py-2 text-left text-xs text-muted-foreground">Notes & Audit Details</th>
              <th className="px-3 py-2 text-right text-xs text-muted-foreground">Financials</th>
            </tr>
          </thead>
          <tbody>
            {combinedActivity.map((t, idx) => {
              const rowKey = t.id || `act-${idx}`;
              const isExpanded = expandedActivityId === rowKey;
              const hasChanges = Array.isArray(t.changes) && t.changes.length > 0;
              const hasPolicyDetails = !!(t.details?.coverageChanges?.length || t.details?.driversAdded?.length || t.details?.addonsAdded?.length || t.details?.reason);

              const eventBadgeStyle =
                t.event?.includes("Archive") || t.type === "GOVERNANCE"
                  ? { background: "rgba(245,158,11,0.15)", color: "#f59e0b" }
                  : t.event?.includes("Cancel")
                  ? { background: "rgba(239,68,68,0.15)", color: "#ef4444" }
                  : t.event?.includes("Claim")
                  ? { background: "rgba(234,179,8,0.15)", color: "#eab308" }
                  : t.event?.includes("Commission") || t.type === "COMMISSION"
                  ? { background: "rgba(16,185,129,0.15)", color: "#10b981" }
                  : t.event?.includes("Task") || t.type === "TASK"
                  ? { background: "rgba(245,158,11,0.15)", color: "#f59e0b" }
                  : t.event?.includes("Reactivate") || t.event?.includes("Bound")
                  ? { background: "rgba(34,197,94,0.15)", color: "#22c55e" }
                  : { background: "rgba(59,130,246,0.15)", color: "#60a5fa" };

              const timestamp = t.timestamp || t.createdAt;

              return (
                <React.Fragment key={rowKey}>
                  <tr
                    onClick={() => setExpandedActivityId(isExpanded ? null : rowKey)}
                    className={`border-b border-border transition-colors cursor-pointer ${
                      isExpanded ? "bg-muted/30" : "hover:bg-muted/15"
                    }`}
                  >
                    <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap align-top">
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground hover:text-foreground transition-colors">
                          {isExpanded ? <CaretUp size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />}
                        </span>
                        <span>
                          {timestamp
                            ? `${formatDateHuman(timestamp)} ${new Date(timestamp).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`
                            : "—"}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap align-top">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={eventBadgeStyle}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {t.event || t.title || "Activity"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground font-mono whitespace-nowrap align-top">
                      {t.policyNumber || t.policyNo || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap align-top">
                      {t.insurer || t.carrier || "System Record"}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-foreground align-top">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{t.note || t.title || "—"}</span>
                        {hasChanges && (
                          <span className="rounded bg-blue-500/15 text-blue-400 px-1.5 py-0.2 text-[10px] font-semibold">
                            {t.changes.length} field{t.changes.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-right font-semibold text-foreground tabular-nums whitespace-nowrap align-top">
                      {t.amount !== undefined && t.amount !== null && !isNaN(Number(t.amount))
                        ? fmt(Number(t.amount))
                        : "—"}
                    </td>
                  </tr>

                  {/* EXPANDED INSPECTION PANEL */}
                  {isExpanded && (
                    <tr className="bg-muted/20 border-b border-border">
                      <td colSpan={6} className="px-6 py-3.5">
                        <div className="rounded-lg border border-border/80 bg-card p-4 shadow-sm space-y-3">
                          <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                                style={eventBadgeStyle}
                              >
                                {t.event || t.title || "Audit Log"}
                              </span>
                              <span className="text-xs font-semibold text-foreground">
                                {t.title || t.note || "Activity Particulars"}
                              </span>
                            </div>
                            <span className="text-[11px] text-muted-foreground font-mono">
                              Timestamp: {new Date(timestamp).toLocaleString()}
                            </span>
                          </div>

                          {/* 1. Field Changes Diff Table */}
                          {hasChanges ? (
                            <div>
                              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                                Field Modification Breakdown ({t.changes.length} Item{t.changes.length === 1 ? "" : "s"})
                              </p>
                              <div className="overflow-x-auto rounded border border-border/60">
                                <table className="w-full text-xs">
                                  <thead>
                                    <tr className="bg-muted/40 text-[10.5px] text-muted-foreground border-b border-border/60">
                                      <th className="px-3 py-1.5 text-left font-semibold">Attribute / Field</th>
                                      <th className="px-3 py-1.5 text-left font-semibold">Previous Recorded Value</th>
                                      <th className="px-2 py-1.5 text-center font-semibold w-8"></th>
                                      <th className="px-3 py-1.5 text-left font-semibold">Updated Value</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-border/40">
                                    {t.changes.map((ch, chIdx) => (
                                      <tr key={chIdx} className="hover:bg-muted/20">
                                        <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">
                                          {ch.label || ch.field}
                                        </td>
                                        <td className="px-3 py-2 text-muted-foreground font-mono text-[11px]">
                                          <span className="line-through opacity-75">{String(ch.from ?? "—")}</span>
                                        </td>
                                        <td className="px-2 py-2 text-center text-muted-foreground font-bold w-8">→</td>
                                        <td className="px-3 py-2 text-emerald-400 font-semibold font-mono text-[11px]">
                                          <span className="bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                                            {String(ch.to ?? "—")}
                                          </span>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ) : null}

                          {/* 2. Policy MTA & Coverage Details */}
                          {hasPolicyDetails && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                              {Array.isArray(t.details?.driversAdded) && t.details.driversAdded.length > 0 && (
                                <div className="p-2.5 rounded bg-muted/30 border border-border/60">
                                  <span className="font-semibold text-emerald-400 block mb-1">Drivers Added</span>
                                  <span className="text-foreground">{t.details.driversAdded.join(", ")}</span>
                                </div>
                              )}
                              {Array.isArray(t.details?.driversRemoved) && t.details.driversRemoved.length > 0 && (
                                <div className="p-2.5 rounded bg-muted/30 border border-border/60">
                                  <span className="font-semibold text-rose-400 block mb-1">Drivers Removed</span>
                                  <span className="text-foreground">{t.details.driversRemoved.join(", ")}</span>
                                </div>
                              )}
                              {Array.isArray(t.details?.addonsAdded) && t.details.addonsAdded.length > 0 && (
                                <div className="p-2.5 rounded bg-muted/30 border border-border/60">
                                  <span className="font-semibold text-emerald-400 block mb-1">Endorsements / Add-ons Added</span>
                                  <span className="text-foreground">{t.details.addonsAdded.join(", ")}</span>
                                </div>
                              )}
                              {Array.isArray(t.details?.coverageChanges) && t.details.coverageChanges.length > 0 && (
                                <div className="col-span-full p-2.5 rounded bg-muted/30 border border-border/60">
                                  <span className="font-semibold text-primary block mb-1">Coverage Limit Adjustments</span>
                                  <ul className="space-y-1 text-muted-foreground">
                                    {t.details.coverageChanges.map((c, cIdx) => (
                                      <li key={cIdx}>
                                        <span className="font-medium text-foreground">{c.field}:</span> {c.from} → <strong className="text-primary">{c.to}</strong>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          )}

                          {/* 3. Transaction / Cancellation Ledger Particulars */}
                          {(t.type === "TRANSACTION" || t.event?.toLowerCase().includes("cancel")) && (
                            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-1">
                              {t.policyNumber && (
                                <div>
                                  <span className="font-semibold text-foreground">Policy Reference:</span>{" "}
                                  <span className="font-mono text-primary">{t.policyNumber}</span>
                                </div>
                              )}
                              {t.insurer && (
                                <div>
                                  <span className="font-semibold text-foreground">Underwriter:</span> {t.insurer}
                                </div>
                              )}
                              {t.amount !== undefined && t.amount !== null && (
                                <div>
                                  <span className="font-semibold text-foreground">Transacted Amount:</span>{" "}
                                  <span className="font-semibold text-foreground">{fmt(Number(t.amount))}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  </div>
) : activeTab === "documents" ? (
  <DocumentsTab
    client={client}
    policies={allPolicies}
    claims={allClaims}
    onUploadDocuments={handleDocumentsUpload}
    onRemoveDocument={handleDocumentRemove}
  />
) : activeTab === "details" ? (
  <ClientDetailsTab
    client={client}
    policies={allPolicies}
    settings={settings}
    onUpdateClient={updateClient}
  />
) : activeTab === "leadinfo" ? (
  <LeadInfoTab
    client={client}
  />
) : activeTab === "certificates" ? (
  <CertificatesTab
    client={client}
    policies={allPolicies}
    settings={settings}
    onPrintPolicy={(p) => handlePrintClientPolicy(p)}
  />
) : activeTab === "invoices" ? (
  <InvoicesTab
    client={client}
    policies={allPolicies}
    settings={settings}
    fmt={fmt}
    onUpdatePolicy={updatePolicy}
    onUpdateClient={updateClient}
  />
) : (
  <PlaceholderTab label={TABS.find((t) => t.key === activeTab)?.label || ""} />
)}

          {selectedPolicy && (
            <PolicyInspectorModal
              policy={selectedPolicy}
              client={client}
              fmt={fmt}
              symbol={symbol}
              onPrint={() => handlePrintClientPolicy(selectedPolicy)}
              onEdit={() => {
                setEditingPolicyForInspector(selectedPolicy);
              }}
              onClose={() => setSelectedPolicy(null)}
            />
          )}

          {editingPolicyForInspector && (
            <CarrierInvoiceModal
              policy={editingPolicyForInspector}
              client={client}
              fmt={fmt}
              onClose={() => setEditingPolicyForInspector(null)}
              onSave={async (updatedData, attachedDoc) => {
                if (typeof updatePolicy === "function") {
                  await updatePolicy(editingPolicyForInspector.id, updatedData);
                  // Update selectedPolicy live in modal
                  setSelectedPolicy((prev) => (prev ? { ...prev, ...updatedData } : null));
                }
                setEditingPolicyForInspector(null);
              }}
            />
          )}
        </div>

      </div>

      {/* Add Policy Modal */}
      {showAddPolicyModal && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setShowAddPolicyModal(false)}>
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-foreground">Add New Policy</h2>
              <button
                type="button"
                onClick={() => setShowAddPolicyModal(false)}
                className="flex h-6 w-6 items-center justify-center rounded-sm border-none bg-transparent text-muted-foreground hover:bg-muted"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-sm text-muted-foreground mb-6">Select the type of policy to create for this client:</p>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  const idNum = client.idNumber || client.nric || client.regulatorId || client.panNumber || client.aadharNumber || "";
                  const idTyp = client.idType || "";
                  const clientFullName = getDisplayName(client);
                  const nameParts = clientFullName.trim().split(/\s+/);
                  const resolvedFirst = nameParts[0] || client.firstName || "";
                  const resolvedLast = nameParts.length > 1 ? nameParts.slice(1).join(" ") : (client.lastName || "");
                  useAppStore.getState().setActiveClientId(client.id);
                  if (typeof setViewingClient === "function") setViewingClient(client.id);
                  if (typeof setSelectedClient === "function") setSelectedClient(client);
                  if (typeof setClientBreadcrumbSource === "function") setClientBreadcrumbSource("ClientView");
                  setPolicyDraft({
                    clientId: client.id,
                    clientName: clientFullName,
                    clientIdNo: idNum,
                    clientIdType: idTyp,
                    clientPhone: client.phone || "",
                    clientEmail: client.email || "",
                    clientUpdatedAt: client.updatedAt || "",
                    policyType: "auto",
                    targetPage: "AutoQuote",
                    sourcePage: "ClientView",
                    origin: "ClientView",
                    returnPage: "ClientView",
                    returnTab: "policies",
                    returnClientId: client.id,
                    returnBreadcrumbSource: clientBreadcrumbSource || "Clients",
                    editingPolicy: null,
                    needsTxTypePrompt: false,
                    forceNewDraftId: true,
                    quoteData: {
                      setup: {},
                      policy: {
                        insured_name: clientFullName,
                        insured_ic: idNum,
                        insured_phone: client.phone || "",
                        insured_email: client.email || "",
                      },
                      drivers: {
                        drivers: [{
                          id: Math.random().toString(36).slice(2, 9),
                          firstName: resolvedFirst,
                          lastName: resolvedLast,
                          dob: client.dob || client.dateOfBirth || "",
                          gender: client.gender || "Male",
                          icNumber: idNum,
                          driverIcNo: idNum,
                          relationship: "Named Insured",
                        }],
                        vehicles: [],
                      },
                      incidents: {},
                      coverage: {},
                    },
                  });
                  setShowAddPolicyModal(false);
                  if (typeof setActivePageProp === "function") setActivePageProp("AutoQuote");
                  else setActivePage("AutoQuote");
                }}
                className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
              >
                <p className="font-medium flex items-center gap-2">
                  <Car size={16} />
                  Auto / Motor Quote
                </p>
                <p className="text-xs text-muted-foreground mt-1">Personal or commercial auto insurance</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  useAppStore.getState().setActiveClientId(client.id);
                  if (typeof setViewingClient === "function") setViewingClient(client.id);
                  if (typeof setSelectedClient === "function") setSelectedClient(client);
                  if (typeof setClientBreadcrumbSource === "function") setClientBreadcrumbSource("ClientView");
                  setPolicyDraft({
                    clientId: client.id,
                    clientName: getDisplayName(client),
                    clientPhone: client.phone || "",
                    clientEmail: client.email || "",
                    clientIdNo: client.idNumber || client.nric || "",
                    clientIdType: client.idType || "",
                    clientUpdatedAt: client.updatedAt || "",
                    policyType: "dwelling",
                    targetPage: "AutoQuote",
                    sourcePage: "ClientView",
                    origin: "ClientView",
                    returnPage: "ClientView",
                    returnTab: "policies",
                    returnClientId: client.id,
                    returnBreadcrumbSource: clientBreadcrumbSource || "Clients",
                    editingPolicy: null,
                    needsTxTypePrompt: false,
                    forceNewDraftId: true,
                    quoteData: { setup: {}, policy: {}, drivers: {}, incidents: {}, coverage: {} },
                  });
                  setShowAddPolicyModal(false);
                  if (typeof setActivePageProp === "function") setActivePageProp("AutoQuote");
                  else setActivePage("AutoQuote");
                }}
                className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
              >
                <p className="font-medium flex items-center gap-2">
                  <House size={16} />
                  Dwelling Quote
                </p>
                <p className="text-xs text-muted-foreground mt-1">Property or dwelling insurance</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  useAppStore.getState().setActiveClientId(client.id);
                  if (typeof setViewingClient === "function") setViewingClient(client.id);
                  if (typeof setSelectedClient === "function") setSelectedClient(client);
                  if (typeof setClientBreadcrumbSource === "function") setClientBreadcrumbSource("ClientView");
                  setPolicyDraft({
                    clientId: client.id,
                    clientName: getDisplayName(client),
                    clientPhone: client.phone || "",
                    clientEmail: client.email || "",
                    clientIdNo: client.registrationNumber || client.idNumber || "",
                    clientIdType: client.idType || "",
                    clientUpdatedAt: client.updatedAt || "",
                    policyType: "Commercial Combined Package",
                    targetPage: "CommercialLines",
                    sourcePage: "ClientView",
                    origin: "ClientView",
                    returnPage: "ClientView",
                    returnTab: "policies",
                    returnClientId: client.id,
                    returnBreadcrumbSource: clientBreadcrumbSource || "Clients",
                    editingPolicy: null,
                    needsTxTypePrompt: false,
                    forceNewDraftId: true,
                    quoteData: normalizeQuoteSeed({
                      setup: { policyType: "Commercial Combined Package" },
                      policy: { policyType: "Commercial Combined Package" },
                      business: {},
                      assets: {},
                      liability: {},
                      coverage: {},
                    }),
                  });
                  setShowAddPolicyModal(false);
                  if (typeof setActivePageProp === "function") setActivePageProp("CommercialLines");
                  else setActivePage("CommercialLines");
                }}
                className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
              >
                <p className="font-medium flex items-center gap-2">
                  <Buildings size={16} />
                  Commercial Lines Quote
                </p>
                <p className="text-xs text-muted-foreground mt-1">Business, Liability, Fleet & Property insurance</p>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <QuoteTypeModal
        isOpen={showQuoteTypeModal}
        clientName={getDisplayName(client)}
        onClose={() => setShowQuoteTypeModal(false)}
        onSelect={({ policyType, targetPage }) => {
          setShowQuoteTypeModal(false);
          useAppStore.getState().setActiveClientId(client.id);
          if (typeof setViewingClient === "function") setViewingClient(client.id);
          if (typeof setSelectedClient === "function") setSelectedClient(client);
          if (typeof setClientBreadcrumbSource === "function") setClientBreadcrumbSource("ClientView");
          setPolicyDraft({
            clientId: client.id,
            clientName: getDisplayName(client),
            clientPhone: client.phone || "",
            clientEmail: client.email || "",
            clientIdNo: client.idNumber || client.registrationNumber || client.nric || "",
            clientIdType: client.idType || "",
            clientUpdatedAt: client.updatedAt || "",
            policyType,
            targetPage,
            sourcePage: "ClientView",
            origin: "ClientView",
            returnPage: "ClientView",
            returnTab: "quotes",
            returnClientId: client.id,
            returnBreadcrumbSource: clientBreadcrumbSource || "Clients",
            editingPolicy: null,
            needsTxTypePrompt: false,
            forceNewDraftId: true,
            quoteData: normalizeQuoteSeed({
              setup: {},
              policy: { policyType },
              drivers: {},
              incidents: {},
              coverage: {},
              business: {},
              assets: {},
              liability: {},
            }),
            currentStep: 0,
          });
          if (typeof setActivePageProp === "function") setActivePageProp(targetPage);
          else setActivePage(targetPage);
        }}
      />

      <DeleteGuardModal
        isOpen={Boolean(deleteGuardEntity)}
        onClose={() => setDeleteGuardEntity(null)}
        entityType={deleteGuardEntity?.type || "claim"}
        entity={deleteGuardEntity?.entity}
        onSuccess={async () => {
          setDeleteGuardEntity(null);
          await Promise.allSettled([
            useAppStore.getState().refreshAllKPIs?.(),
            useAppStore.getState().loadClients?.(true),
            useAppStore.getState().loadPolicies?.(true),
            useAppStore.getState().loadClaims?.(true),
          ]);
        }}
      />

      {/* ── Archived Client Lockout & Reactivation Modal ── */}
      {showArchivedQuotePrompt && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowArchivedQuotePrompt(false)}
        >
          <div className="relative w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/40">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <WarningOctagon size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Archived Client Account</h3>
                  <p className="text-xs text-muted-foreground">{getDisplayName(client)}</p>
                </div>
              </div>
              <button
                onClick={() => setShowArchivedQuotePrompt(false)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors bg-transparent border-none cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 text-xs text-muted-foreground space-y-3">
              <p className="leading-relaxed">
                This client is currently marked as <strong className="text-amber-500">Archived</strong>. Under enterprise compliance rules, new policies or quotes cannot be issued to inactive corporate or personal files without reactivation.
              </p>
              <div className="p-3 rounded-lg border border-border bg-muted/20 text-foreground font-medium flex items-center gap-2">
                <Lightning size={16} className="text-primary shrink-0" />
                <span>Clicking Reactivate will restore this client to your active book of business.</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-border bg-muted/20">
              <button
                type="button"
                onClick={() => setShowArchivedQuotePrompt(false)}
                className="h-8 px-4 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowArchivedQuotePrompt(false);
                  await handleReactivateClient();
                  handleStartQuote();
                }}
                className="h-8 px-4 rounded-md text-xs font-medium text-white cursor-pointer transition-colors bg-primary hover:bg-primary/90 border-none inline-flex items-center gap-1.5"
              >
                <Lightning size={14} /> Reactivate & Start Quote
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Mid-Term Policy Endorsement Modal (Pure SQL) ── */}
      <EndorsementModal
        isOpen={Boolean(endorsingPolicy)}
        onClose={() => setEndorsingPolicy(null)}
        policy={endorsingPolicy}
        client={client}
        onSuccess={(savedEndorsement) => {
          const currentPol = endorsingPolicy;
          setEndorsingPolicy(null);
          setEndorsementPreviewDoc({
            isOpen: true,
            title: `Endorsement Schedule — ${savedEndorsement.endorsementNo}`,
            policy: currentPol,
            client,
            agency: settings,
            endorsementTx: savedEndorsement,
            defaultDoc: "endorsement",
          });
        }}
      />

      {/* ── Endorsement Schedule Certificate Preview Modal ── */}
      {endorsementPreviewDoc && (
        <DocumentPreviewModal
          isOpen={endorsementPreviewDoc.isOpen}
          onClose={() => setEndorsementPreviewDoc(null)}
          mode="policy"
          title={endorsementPreviewDoc.title}
          policy={endorsementPreviewDoc.policy}
          client={endorsementPreviewDoc.client}
          agency={endorsementPreviewDoc.agency}
          endorsementTx={endorsementPreviewDoc.endorsementTx}
          defaultDoc="endorsement"
        />
      )}
    </div>
  );
}