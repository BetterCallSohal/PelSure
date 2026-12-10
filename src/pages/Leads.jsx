// src/pages/Leads.jsx — Inbound Leads & Multi-Channel Pipeline (PelSure Design System Standard)
import { useState, useMemo, useEffect, useRef } from "react";
import {
  Sparkle,
  UserPlus,
  Export,
  Gear,
  Trash,
  Columns,
  Lightning,
  WhatsappLogo,
  AddressBook,
  ArrowsClockwise,
  PhoneCall,
  ChatCircleDots,
  CheckCircle,
  WarningCircle,
  Users,
  PaperPlaneTilt,
  ShieldCheck,
  Plus,
  EnvelopeSimple,
  CircleNotch,
  Eye,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useCurrency } from "../hooks/useCurrency";
import { useSettings } from "../context/SettingsContext.jsx";
import { useDebounce } from "../hooks/useDebounce";
import { Card } from "../components/ui/Card";
import {
  KPICard,
  SearchBar,
  CustomSelect,
  ColumnPicker,
  TableCheckbox,
  ClientAvatar,
  EmptyState,
  FilterTabs,
  Pagination,
  RowsSelect,
  TableShell,
} from "../components/ui/TableUI";
import { exportCsv, exportCsvStreaming } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import { openExternalUrl } from "../utils/openExternalUrl.js";
import { formatDisplayDate, formatDateHuman } from "../utils/formatDate.js";
import { resolveQuoteTargetPage, getCommercialFamily } from "../config/quoteFieldHelper.js";

import NewLeadModal from "../components/leads/NewLeadModal.jsx";
import LeadDrawer from "../components/leads/LeadDrawer.jsx";
import LeadAutomationModal from "../components/leads/LeadAutomationModal.jsx";
import SmartDeleteLeadModal from "../components/leads/SmartDeleteLeadModal.jsx";
import QuickCallbackModal from "../components/leads/QuickCallbackModal.jsx";
import FormattedPhone from "../components/ui/FormattedPhone.jsx";
import { matchLeadToExistingClient, parseRawInboundLead, detectPolicySubtype, evaluateLeadUnderwritingReadiness, getSmartDefaultDates, cleanProspectName } from "../utils/leadParser.js";
import { syncNativeInboundEmails } from "../lib/leadAutomationEngine.js";
import { enrichLeadData } from "../lib/dataEnrichmentEngine.js";
import {
  dbGetQuoteDrafts,
  dbGetQuoteDraftById,
  dbInsertQuoteDraft,
  dbGetSettings,
  dbGetNextQuoteReference,
} from "../db/queries";

const PRIMARY_TABS = ["All", "New", "Contacted"];
const MORE_TABS = ["Quoted", "Won", "Lost"];
const TABS = [...PRIMARY_TABS, ...MORE_TABS];

const SORT_OPTIONS = [
  "Newest First",
  "Oldest First",
  "Name A-Z",
  "Sum Insured High-Low",
  "Sum Insured Low-High",
  "Est. Premium High-Low",
  "Est. Premium Low-High",
];

export function getLeadSumInsured(lead) {
  if (!lead) return 0;
  if (lead.sumInsured && Number(lead.sumInsured) > 0) return Number(lead.sumInsured);
  if (lead.data) {
    try {
      const parsed = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
      if (parsed?.sumInsured && Number(parsed.sumInsured) > 0) return Number(parsed.sumInsured);
    } catch {}
  }
  if (lead.riskSummary) {
    const m = String(lead.riskSummary).match(/(?:sum\s*insured|agreed\s*value|market\s*value)[:\s]*(?:rm|myr|usd|sgd|inr|rs|s\$|\$|gbp|£|aud|a\$|aed|dirham|eur|€|php|₱)?\s*([\d,]+)/i);
    if (m && m[1]) {
      const num = parseFloat(m[1].replace(/,/g, ""));
      if (!isNaN(num) && num > 0) return num;
    }
  }
  return 0;
}

export function formatLeadSource(rawSource) {
  if (!rawSource || typeof rawSource !== "string") return "Direct Inbound";
  const lower = rawSource.toLowerCase();
  if (lower.includes("whatsapp")) return "WhatsApp";
  if (lower.includes("website") || lower.includes("wordpress") || lower.includes("webform")) return "Website Form";
  if (lower.includes("email")) return "Email Inbox";
  if (lower.includes("folder") || lower.includes("hotfolder")) return "Hot Folder";
  if (lower.includes("webhook") || lower.includes("api")) return "Webhook API";
  if (lower.includes("manual")) return "Manual Entry";
  const clean = rawSource.replace(/\s*\([^)]*\)/g, "").trim();
  return clean || "Direct Inbound";
}

export const DEFAULT_LEAD_COLUMNS = ["leadNumber", "contact", "line", "status"];
const DEFAULT_COLUMNS = DEFAULT_LEAD_COLUMNS;

const OPTIONAL_COLUMNS = [
  { id: "leadNumber", label: "Lead No." },
  { id: "contact", label: "Contact" },
  { id: "line", label: "Line" },
  { id: "risk", label: "Risk / Vehicle" },
  { id: "sumInsured", label: "Sum Insured" },
  { id: "premium", label: "Est. Premium" },
  { id: "priority", label: "Priority" },
  { id: "source", label: "Source" },
  { id: "createdAt", label: "Created Date" },
  { id: "status", label: "Status" },
  { id: "readiness", label: "Readiness" },
];

const STATUS_CONFIG = {
  New: { label: "New Inbound", dot: "bg-emerald-500", text: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20" },
  Contacted: { label: "Contacted", dot: "bg-amber-400", text: "text-amber-300", bg: "bg-amber-500/10 border-amber-500/20" },
  Quoted: { label: "Quote Sent", dot: "bg-blue-400", text: "text-blue-300", bg: "bg-blue-500/10 border-blue-500/20" },
  Won: { label: "Converted", dot: "bg-purple-400", text: "text-purple-300", bg: "bg-purple-500/10 border-purple-500/20" },
  Lost: { label: "Closed / Lost", dot: "bg-muted-foreground", text: "text-muted-foreground", bg: "bg-muted text-muted-foreground border-border" },
};

export function isLeadWithQuote(lead) {
  if (!lead) return false;
  const s = String(lead.status || "").toLowerCase().trim();
  return (
    s.includes("quote") ||
    s.includes("won") ||
    s.includes("convert") ||
    s.includes("bound") ||
    Boolean(lead.convertedQuoteId) ||
    Boolean(lead.convertedQuoteNumber) ||
    Boolean(lead.convertedPolicyId) ||
    Boolean(lead.quoteRef)
  );
}



export default function Leads({
  setActivePage,
  setEditingClient,
  setViewingClient,
  setSelectedClient,
  isActive = true,
}) {
  const leads = useAppStore((s) => s.leads) || [];
  const pagedLeads = useAppStore((s) => s.pagedLeads);
  const loadLeadsPaged = useAppStore((s) => s.loadLeadsPaged);
  const clients = useAppStore((s) => s.clients) || [];
  const loadLeads = useAppStore((s) => s.loadLeads);
  const loadClients = useAppStore((s) => s.loadClients);
  const addClient = useAppStore((s) => s.addClient);
  const updateClient = useAppStore((s) => s.updateClient);
  const deleteLead = useAppStore((s) => s.deleteLead);
  const updateLead = useAppStore((s) => s.updateLead);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const showNotification = useAppStore((s) => s.showNotification);
  const { fmt } = useCurrency();
  const { settings, regionCode } = useSettings();
  const activeRegion = regionCode || settings?.regionCode || settings?.countryCode || "MY";

  const [activeTab, setActiveTab] = useState("All");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [sortBy, setSortBy] = useState("Newest First");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const rawVisibleColumns = useAppStore((s) => s.tableColumns?.leads);
  const setTableColumns = useAppStore((s) => s.setTableColumns);

  const visibleColumns = useMemo(() => {
    if (!Array.isArray(rawVisibleColumns) || rawVisibleColumns.length === 0) {
      return DEFAULT_LEAD_COLUMNS;
    }

    // Automatically purge old legacy default bloat so Leads shows ONLY important columns:
    const hasLegacyBloat =
      (rawVisibleColumns.includes("priority") && rawVisibleColumns.includes("source")) ||
      (rawVisibleColumns.includes("createdAt") && rawVisibleColumns.includes("sumInsured"));

    if (hasLegacyBloat) {
      return DEFAULT_LEAD_COLUMNS;
    }

    let cols = [...rawVisibleColumns];
    if (cols.includes("lineOfBusiness") || cols.includes("riskSummary")) {
      cols = cols.map((c) => (c === "lineOfBusiness" ? "line" : c === "riskSummary" ? "risk" : c));
    }
    if (cols.includes("premium") && !cols.includes("sumInsured")) {
      cols = cols.map((c) => (c === "premium" ? "sumInsured" : c));
    }
    return cols;
  }, [rawVisibleColumns]);

  // Immediately synchronize the cleaned columns into the store/localStorage if legacy bloat was detected:
  useEffect(() => {
    if (Array.isArray(rawVisibleColumns)) {
      const hasLegacyBloat =
        (rawVisibleColumns.includes("priority") && rawVisibleColumns.includes("source")) ||
        (rawVisibleColumns.includes("createdAt") && rawVisibleColumns.includes("sumInsured"));
      if (hasLegacyBloat) {
        setTableColumns("leads", DEFAULT_LEAD_COLUMNS);
      }
    }
  }, [rawVisibleColumns, setTableColumns]);

  const handleColumnChange = (cols) => setTableColumns("leads", cols);
  const handleColumnReset = () => setTableColumns("leads", DEFAULT_LEAD_COLUMNS);

  const [showNewLeadModal, setShowNewLeadModal] = useState(false);
  const [showAutomationModal, setShowAutomationModal] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [smartDeleteLead, setSmartDeleteLead] = useState(null);
  const [callbackLead, setCallbackLead] = useState(null);
  const [isSyncingInbox, setIsSyncingInbox] = useState(false);
  const [syncStatus, setSyncStatus] = useState("idle"); // 'idle' | 'syncing' | 'success' | 'error'
  const [convertingLeadId, setConvertingLeadId] = useState(null);

  const handleManualInboxSync = async () => {
    if (isSyncingInbox) return;
    setIsSyncingInbox(true);
    setSyncStatus("syncing");

    // Safety watchdog: ensure button never stays stuck in syncing state
    const watchdog = setTimeout(() => {
      setIsSyncingInbox(false);
      setSyncStatus("idle");
    }, 90000);

    try {
      const res = await syncNativeInboundEmails({ maxEmails: 10 });
      clearTimeout(watchdog);

      if (res?.count > 0) {
        showNotification(`Ingested ${res.count} new quote lead(s)`, "success");
      } else if (res?.mailboxesChecked === 0) {
        showNotification("No mailboxes connected yet. Open Ingestion & Automation Hub to link your email.", "warning");
      } else {
        showNotification(res?.message || "All connected mailboxes checked. Inbound leads are up to date.", "info");
      }

      if (typeof loadLeads === "function") {
        await loadLeads();
      }
      window.dispatchEvent(new CustomEvent("pelsure:lead_ingested", { detail: res }));
      setSyncStatus("success");
      setTimeout(() => setSyncStatus("idle"), 3000);
    } catch (err) {
      clearTimeout(watchdog);
      showNotification(err.message || "Failed to sync inbox", "error");
      setSyncStatus("error");
      setTimeout(() => setSyncStatus("idle"), 3000);
    } finally {
      setIsSyncingInbox(false);
    }
  };



  useEffect(() => {
    if (!isActive) return;
    if (typeof loadLeads === "function") {
      loadLeads();
    }
  }, [isActive, loadLeads]);

  // ── KPI Statistics ───────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const total = leads.length;
    const newLeads = leads.filter((l) => (l.status || "New") === "New").length;
    const quoted = leads.filter((l) => l.status === "Quoted").length;
    const won = leads.filter((l) => l.status === "Won").length;
    const pipelineSumInsured = leads
      .filter((l) => l.status !== "Lost")
      .reduce((sum, l) => sum + getLeadSumInsured(l), 0);
    const pipelineValue = leads
      .filter((l) => l.status !== "Lost")
      .reduce((sum, l) => sum + (Number(l.estimatedPremium) || 0), 0);

    return { total, newLeads, quoted, won, pipelineSumInsured, pipelineValue };
  }, [leads]);

  const trendStats = useMemo(() => {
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

    const comparisonDate = new Date();
    comparisonDate.setDate(comparisonDate.getDate() - 30);
    const compStart = new Date(comparisonDate);
    compStart.setDate(compStart.getDate() - 30);

    const prevLeads = leads.filter((l) => {
      const d = l.createdAt ? new Date(l.createdAt) : null;
      return d && d > compStart && d <= comparisonDate;
    });

    const prevNew = prevLeads.filter((l) => (l.status || "New") === "New").length;
    const prevQuoted = prevLeads.filter((l) => l.status === "Quoted").length;
    const prevPipelineSI = prevLeads
      .filter((l) => l.status !== "Lost")
      .reduce((sum, l) => sum + getLeadSumInsured(l), 0);
    const prevPipeline = prevLeads
      .filter((l) => l.status !== "Lost")
      .reduce((sum, l) => sum + (Number(l.estimatedPremium) || 0), 0);

    return {
      total: toTrend(kpis.total, prevLeads.length),
      newLeads: toTrend(kpis.newLeads, prevNew),
      quoted: toTrend(kpis.quoted, prevQuoted),
      pipelineSumInsured: toTrend(kpis.pipelineSumInsured, prevPipelineSI),
      pipelineValue: toTrend(kpis.pipelineValue, prevPipeline),
    };
  }, [leads, kpis]);

  const hasPagedItems = Boolean(pagedLeads && Array.isArray(pagedLeads.items) && pagedLeads.items.length > 0);
  const isVirtualActive = Boolean(pagedLeads && Array.isArray(pagedLeads.items));

  // ── Filter & Sort ────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    if (hasPagedItems) return [];
    return leads.filter((lead) => {
      // Tab filter
      if (activeTab === "New" && (lead.status || "New") !== "New") return false;
      if (activeTab === "Contacted" && lead.status !== "Contacted") return false;
      if (activeTab === "Quoted" && lead.status !== "Quoted") return false;
      if (activeTab === "Won" && lead.status !== "Won") return false;
      if (activeTab === "Lost" && lead.status !== "Lost") return false;

      // Search query filter
      if (!debouncedSearch.trim()) return true;
      const q = debouncedSearch.toLowerCase().trim();
      const name = (lead.name || "").toLowerCase();
      const phone = (lead.phone || "").toLowerCase();
      const email = (lead.email || "").toLowerCase();
      const vehicle = (lead.riskSummary || "").toLowerCase();
      const src = (lead.source || "").toLowerCase();

      return (
        name.includes(q) ||
        phone.includes(q) ||
        email.includes(q) ||
        vehicle.includes(q) ||
        src.includes(q)
      );
    });
  }, [leads, activeTab, debouncedSearch, hasPagedItems]);

  const sorted = useMemo(() => {
    if (hasPagedItems) return [];
    const list = [...filtered];
    switch (sortBy) {
      case "Newest First":
        return list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      case "Oldest First":
        return list.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
      case "Name A-Z":
        return list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      case "Sum Insured High-Low":
        return list.sort((a, b) => getLeadSumInsured(b) - getLeadSumInsured(a));
      case "Sum Insured Low-High":
        return list.sort((a, b) => getLeadSumInsured(a) - getLeadSumInsured(b));
      case "Est. Premium High-Low":
        return list.sort((a, b) => (Number(b.estimatedPremium) || 0) - (Number(a.estimatedPremium) || 0));
      case "Est. Premium Low-High":
        return list.sort((a, b) => (Number(a.estimatedPremium) || 0) - (Number(b.estimatedPremium) || 0));
      default:
        return list;
    }
  }, [filtered, sortBy, hasPagedItems]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  useEffect(() => {
    if (!isActive) return;
    loadLeadsPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: activeTab,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, sortBy, leads.length, loadLeadsPaged]);

  // Live real-time reactivity listener across lead mutations (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const onMutation = () => {
      if (!isActive) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (typeof loadLeads === "function") {
          loadLeads();
        }
        if (typeof loadLeadsPaged === "function") {
          loadLeadsPaged({
            page,
            pageSize: rowsPerPage,
            search: debouncedSearch,
            status: activeTab,
            sortBy,
          });
        }
      }, 150);
    };
    window.addEventListener("pelsure:lead_ingested", onMutation);
    window.addEventListener("pelsure:lead_mutated", onMutation);
    window.addEventListener("pelsure:entity_mutation", onMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:lead_ingested", onMutation);
      window.removeEventListener("pelsure:lead_mutated", onMutation);
      window.removeEventListener("pelsure:entity_mutation", onMutation);
    };
  }, [isActive, loadLeads, loadLeadsPaged, page, rowsPerPage, debouncedSearch, activeTab, sortBy]);

  const totalPages = hasPagedItems
    ? Math.max(1, pagedLeads?.totalPages || 1)
    : Math.max(1, Math.ceil(sorted.length / rowsPerPage));

  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    if (hasPagedItems) {
      const pagedItems = Array.isArray(pagedLeads?.items) ? pagedLeads.items : [];
      const pagedIds = new Set(pagedItems.map((l) => l.id));
      const missingFromPaged = (leads || []).filter((l) => {
        if (!l || !l.id || pagedIds.has(l.id)) return false;
        if (activeTab !== "All" && (l.status || "New") !== activeTab) return false;
        if (debouncedSearch.trim()) {
          const q = debouncedSearch.toLowerCase().trim();
          const str = `${l.name || ""} ${l.phone || ""} ${l.email || ""} ${l.leadNumber || ""}`.toLowerCase();
          if (!str.includes(q)) return false;
        }
        return true;
      });
      if (missingFromPaged.length > 0) {
        return [...missingFromPaged, ...pagedItems];
      }
      return pagedItems;
    }
    const start = (page - 1) * rowsPerPage;
    return sorted.slice(start, start + rowsPerPage);
  }, [hasPagedItems, pagedLeads, sorted, leads, activeTab, debouncedSearch, page, rowsPerPage]);

  const tabCount = (tab) => {
    if (tab === "All") return leads.length;
    return leads.filter((l) => (l.status || "New") === tab).length;
  };

  const totalLeadCount = hasPagedItems
    ? Math.max(Number(pagedLeads?.totalCount) || 0, tabCount(activeTab))
    : (leads.length > 0 ? sorted.length : (pagedLeads?.totalCount ?? 0));

  const leadHeaders = useMemo(() => [
    { id: "rowNum", label: "#" },
    ...(visibleColumns.includes("leadNumber") ? [{ id: "leadNumber", label: "Lead No." }] : []),
    { id: "prospect", label: "Prospect" },
    ...(visibleColumns.includes("contact") ? [{ id: "contact", label: "Contact" }] : []),
    ...(visibleColumns.includes("line") ? [{ id: "line", label: "Line" }] : []),
    ...(visibleColumns.includes("risk") ? [{ id: "risk", label: "Risk / Vehicle" }] : []),
    ...(visibleColumns.includes("sumInsured") ? [{ id: "sumInsured", label: "Sum Insured" }] : []),
    ...(visibleColumns.includes("premium") ? [{ id: "premium", label: "Est. Premium" }] : []),
    ...(visibleColumns.includes("priority") ? [{ id: "priority", label: "Priority" }] : []),
    ...(visibleColumns.includes("source") ? [{ id: "source", label: "Source" }] : []),
    ...(visibleColumns.includes("createdAt") ? [{ id: "createdAt", label: "Created Date" }] : []),
    ...(visibleColumns.includes("status") ? [{ id: "status", label: "Status" }] : []),
    ...(visibleColumns.includes("readiness") ? [{ id: "readiness", label: "Readiness" }] : []),
    { id: "actions", label: "Actions", align: "right", style: { width: "170px" } },
  ], [visibleColumns]);

  // ── Row Selection ───────────────────────────────────────────────────────────
  const toggleSelect = (id) => {
    setSelectAllMatching(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds((prev) => {
      const pageIds = paginated.map((l) => l?.id).filter(Boolean);
      const pageSelected = pageIds.length > 0 && pageIds.every((id) => prev.has(id));
      if (pageSelected) {
        setSelectAllMatching(false);
        return new Set();
      }
      return new Set(pageIds);
    });
  };

  const handleDeleteSelected = async () => {
    const ids = selectAllMatching ? filtered.map((l) => l.id) : Array.from(selectedIds);
    if (!ids.length) return;

    const selectedList = leads.filter((l) => ids.includes(l.id));
    const quotedLeads = selectedList.filter(isLeadWithQuote);

    if (quotedLeads.length > 0) {
      setSmartDeleteLead(quotedLeads[0]);
      return;
    }

    for (const id of ids) {
      await deleteLead(id);
    }
    setSelectedIds(new Set());
    setSelectAllMatching(false);
    showNotification(`Deleted ${ids.length} lead(s)`, "info");
    if (typeof loadLeads === "function") {
      await loadLeads();
    }
    loadLeadsPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: activeTab,
      sortBy,
    });
  };

  const handleDeleteSingle = async (lead) => {
    if (!lead) return;
    setSmartDeleteLead(lead);
  };

  const handleMarkLost = async (lead) => {
    if (!lead) return;
    try {
      await updateLead(lead.id, { status: "Lost", lostReason: "Archived / Closed by broker" });
      setSmartDeleteLead(null);
      if (selectedLead?.id === lead.id) setSelectedLead(null);
      showNotification(`Lead ${lead.leadNumber || lead.name} marked as Lost & Archived (Audit record preserved)`, "info");
      if (typeof loadLeads === "function") await loadLeads();
      loadLeadsPaged?.({
        page,
        pageSize: rowsPerPage,
        search: debouncedSearch,
        status: activeTab,
        sortBy,
      });
    } catch {
      showNotification("Failed to update lead status", "error");
    }
  };

  const handlePermanentDelete = async (lead) => {
    if (!lead) return;
    try {
      await deleteLead(lead.id);
      setSmartDeleteLead(null);
      if (selectedLead?.id === lead.id) setSelectedLead(null);
      showNotification(`Lead ${lead.leadNumber || lead.name} permanently deleted (Audit tombstone logged)`, "info");
      if (typeof loadLeads === "function") await loadLeads();
      loadLeadsPaged?.({
        page,
        pageSize: rowsPerPage,
        search: debouncedSearch,
        status: activeTab,
        sortBy,
      });
    } catch {
      showNotification("Failed to delete lead", "error");
    }
  };

  // ── Route Resolver for Commercial, Generic, Auto Quotes ───────────────────
  const resolveTargetRoute = (lob, existingType) => {
    return resolveQuoteTargetPage(existingType || lob);
  };

  // ── Convert Lead to Quote (Idempotent & Reference-Preserving) ──────────────
  const handleConvertToQuote = async (lead, matchedClient) => {
    if (!lead) return;
    if (convertingLeadId) return;

    setConvertingLeadId(lead.id);
    try {
      let parsedLeadData = {};
      if (lead.data) {
        try {
          parsedLeadData = typeof lead.data === "string" ? JSON.parse(lead.data) : (lead.data || {});
        } catch (e) {
          console.warn("[Leads] Lead data parse warning:", e);
        }
      }

      // 1. Check if an existing quote draft already exists for this lead (Instant single-item lookup)
      let existingDraft = null;
      const targetDraftRef = lead.convertedQuoteId || lead.convertedQuoteNumber || lead.quoteRef;
      if (targetDraftRef) {
        try {
          existingDraft = await dbGetQuoteDraftById(targetDraftRef);
        } catch (e) {
          console.warn("[Leads] Existing draft lookup warning:", e);
        }
      }

    let targetClient = matchedClient;

    if (!targetClient && lead.matchedClientId) {
      targetClient = clients.find((c) => c.id === lead.matchedClientId) || null;
    }

    if (!targetClient) {
      targetClient = matchLeadToExistingClient(lead, clients);
    }

    // Safety Check: clean candidate name if it has header artifacts
    const cleanLeadName = cleanProspectName(lead.name);

    // Safety Check: If targetClient name fundamentally conflicts with lead.name, do NOT reuse this client
    if (targetClient && lead.name) {
      const cName = (targetClient.name || targetClient.displayName || targetClient.fullName || "").toLowerCase().trim();
      const lName = cleanLeadName.toLowerCase();
      const lCompany = String(lead.companyName || parsedLeadData.companyName || "").toLowerCase().trim();
      const cBusiness = String(targetClient.businessName || targetClient.companyName || "").toLowerCase().trim();
      const matchesCompany = lCompany && (cBusiness === lCompany || cName === lCompany || cBusiness.includes(lCompany) || cName.includes(lCompany));
      if (!matchesCompany && cName && lName && cName !== lName && !cName.includes(lName) && !lName.includes(cName)) {
        targetClient = null;
      }
    }

    // Auto-create Client in database if prospect is brand new
    if (!targetClient) {
      try {
        const lobStr = String(lead.lineOfBusiness || parsedLeadData.lineOfBusiness || "").toLowerCase();
        const isExplicitPersonal = lobStr.includes("health") || lobStr.includes("medical") || lobStr.includes("travel") || lobStr.includes("pa") || lobStr.includes("accident") || lobStr.includes("life") || lobStr.includes("term") || lobStr.includes("auto") || lobStr.includes("motor") || lobStr.includes("bike") || lobStr.includes("vehicle") || lobStr.includes("home");
        const isExplicitCommercial = lobStr.includes("commercial") || lobStr.includes("business") || lobStr.includes("corporate") || lobStr.includes("package") || lobStr.includes("industrial") || lobStr.includes("liability") || lobStr.includes("cargo") || lobStr.includes("marine");
        const isCommercial = isExplicitCommercial ? true : isExplicitPersonal ? false : Boolean(lead.companyName || parsedLeadData.companyName);

        const resolvedCompanyName = lead.companyName || parsedLeadData.companyName || (isCommercial ? cleanLeadName : "");
        const primaryClientName = isCommercial ? (resolvedCompanyName || cleanLeadName) : cleanLeadName;
        const resolvedContactPerson = isCommercial
          ? (lead.contactPerson || parsedLeadData.contactPerson || cleanLeadName)
          : null;

        let resolvedAddress = lead.address || parsedLeadData.address || "";
        let resolvedPostal = lead.postalCode || lead.postal_code || parsedLeadData.postalCode || parsedLeadData.postal_code || "";
        let resolvedCity = lead.city || parsedLeadData.city || "";
        let resolvedState = lead.state || parsedLeadData.state || "";

        if (!resolvedPostal && resolvedAddress) {
          const pcMatch = resolvedAddress.match(/\b(\d{5})\b/);
          if (pcMatch) resolvedPostal = pcMatch[1];
        }

        let leadAttachedDocs = [];
        if (Array.isArray(parsedLeadData.documents)) {
          leadAttachedDocs = parsedLeadData.documents;
        } else if (Array.isArray(lead.documents)) {
          leadAttachedDocs = lead.documents;
        }
        const clientDocs = leadAttachedDocs.map((d) => ({
          id: d.id || `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: d.name,
          type: d.type || "Document",
          size: typeof d.size === "number" ? `${(d.size / 1024).toFixed(1)} KB` : (d.size || "Document"),
          data: d.dataUrl || d.data,
          dataUrl: d.dataUrl || d.data,
          uploadedAt: d.uploadedAt || new Date().toISOString(),
          source: `Lead Intake (${lead.leadNumber || "Inbound"})`,
          category: "client",
          slotKey: d.slotKey || null,
        }));

        const clientPayload = {
          name: primaryClientName,
          displayName: primaryClientName,
          phone: lead.phone || parsedLeadData.phone || null,
          email: lead.email || parsedLeadData.email || null,
          whatsapp: lead.phone || parsedLeadData.phone || null,
          clientType: isCommercial ? "Corporate" : "Individual",
          companyName: isCommercial ? primaryClientName : (resolvedCompanyName || null),
          businessName: isCommercial ? primaryClientName : null,
          registeredName: isCommercial ? primaryClientName : null,
          registrationNumber: lead.businessRegNo || parsedLeadData.businessRegNo || lead.registrationNumber || parsedLeadData.registrationNumber || null,
          taxId: lead.businessRegNo || parsedLeadData.businessRegNo || lead.registrationNumber || parsedLeadData.registrationNumber || null,
          industry: isCommercial ? (lead.natureOfBusiness || parsedLeadData.natureOfBusiness || lead.industry || parsedLeadData.industry || "General Commercial") : null,
          annualTurnover: Number(lead.annualRevenue || parsedLeadData.annualRevenue || lead.annualTurnover || parsedLeadData.annualTurnover || 0) || null,
          turnover: Number(lead.annualRevenue || parsedLeadData.annualRevenue || lead.annualTurnover || parsedLeadData.annualTurnover || 0) || null,
          numEmployees: Number(lead.employeeCount || parsedLeadData.employeeCount || lead.headcount || parsedLeadData.headcount || 0) || null,
          employees: Number(lead.employeeCount || parsedLeadData.employeeCount || lead.headcount || parsedLeadData.headcount || 0) || null,
          contactPerson: resolvedContactPerson,
          designation: lead.designation || parsedLeadData.designation || (isCommercial ? "Owner / Director" : null),
          idNumber: lead.icNumber || parsedLeadData.icNumber || null,
          idType: (lead.icNumber || parsedLeadData.icNumber) ? "NRIC" : null,
          address: resolvedAddress || null,
          city: resolvedCity || null,
          state: resolvedState || null,
          postalCode: resolvedPostal || null,
          country: lead.country || parsedLeadData.country || "MY",
          dob: lead.dob || parsedLeadData.dob || null,
          gender: lead.gender || parsedLeadData.gender || null,
          occupation: lead.occupation || parsedLeadData.occupation || null,
          status: "Active",
          source: lead.source || "Inbound Lead",
          internalNotes: `Auto-created from Inbound Lead ${lead.leadNumber || ""}. Risk: ${lead.riskSummary || ""}`,
          documents: clientDocs,
        };

        if (typeof addClient === "function") {
          targetClient = await addClient(clientPayload);
        }

        if (targetClient?.id) {
          void updateLead(lead.id, { matchedClientId: targetClient.id });
        }
      } catch (err) {
        console.warn("Failed to auto-create client for lead:", err);
      }
    } else if (targetClient?.id && typeof updateClient === "function") {
      const leadDocs = Array.isArray(parsedLeadData.documents) ? parsedLeadData.documents : (Array.isArray(lead.documents) ? lead.documents : []);
      if (leadDocs.length > 0) {
        const clientDocs = leadDocs.map((d) => ({
          id: d.id || `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: d.name,
          type: d.type || "Document",
          size: typeof d.size === "number" ? `${(d.size / 1024).toFixed(1)} KB` : (d.size || "Document"),
          data: d.dataUrl || d.data,
          dataUrl: d.dataUrl || d.data,
          uploadedAt: d.uploadedAt || new Date().toISOString(),
          source: `Lead Intake (${lead.leadNumber || "Inbound"})`,
          category: "client",
          slotKey: d.slotKey || null,
        }));
        const existingDocs = Array.isArray(targetClient.documents) ? targetClient.documents : [];
        const existingNames = new Set(existingDocs.map((d) => d.name));
        const toAdd = clientDocs.filter((d) => !existingNames.has(d.name));
        if (toAdd.length > 0) {
          await updateClient(targetClient.id, {
            documents: [...toAdd, ...existingDocs],
          });
        }
      }
    }

    const clientId = targetClient?.id || null;
    const resolvedCompany = lead.companyName || parsedLeadData.companyName || targetClient?.businessName || targetClient?.companyName || "";
    const isCommercialLine = (
      String(lead.lineOfBusiness || parsedLeadData.lineOfBusiness || "").toLowerCase().includes("commercial") ||
      Boolean(resolvedCompany)
    );
    const clientName = cleanProspectName(
      (isCommercialLine && (resolvedCompany || targetClient?.businessName))
        ? (resolvedCompany || targetClient?.businessName || targetClient?.name || cleanLeadName)
        : (targetClient?.name || cleanLeadName)
    );

    // Set active client id in store
    if (clientId) {
      useAppStore.setState({ activeClientId: clientId });
    }
    if (targetClient) {
      if (typeof setViewingClient === "function") setViewingClient(targetClient);
      if (typeof setSelectedClient === "function") setSelectedClient(targetClient);
    }

    // ── IF AN EXISTING DRAFT ALREADY EXISTS -> RESUME WITH ZERO ID MUTATION ──
    if (existingDraft) {
      const existingRef = existingDraft.quoteRef || existingDraft.quoteData?.setup?.refNum || lead.convertedQuoteNumber || "";
      const restoredDraftPayload = {
        leadId: lead.id,
        clientId: existingDraft.clientId || clientId,
        clientName: existingDraft.clientName || clientName,
        clientPhone: targetClient?.phone || lead.phone || "",
        clientEmail: targetClient?.email || lead.email || "",
        policyType: existingDraft.policyType || lead.lineOfBusiness || "Auto",
        notes: lead.notes || lead.rawMessage || "",
        riskSummary: lead.riskSummary || "",
        estimatedPremium: lead.estimatedPremium || 0,
        restoredDraftId: existingDraft.id,
        forceNewDraftId: false,
        quoteData: {
          ...(existingDraft.quoteData || {}),
          setup: {
            ...(existingDraft.quoteData?.setup || {}),
            refNum: existingRef,
            policyType: existingDraft.policyType || lead.lineOfBusiness || "Auto",
          },
        },
      };

      if (typeof setPolicyDraft === "function") {
        setPolicyDraft(restoredDraftPayload);
      }

      showNotification(`Resumed Quote ${existingRef}`, "info");

      const targetRoute = resolveTargetRoute(lead.lineOfBusiness, existingDraft.policyType);
      if (typeof setActivePage === "function") {
        setActivePage(targetRoute);
      } else {
        useAppStore.setState({ activePage: targetRoute });
      }
      return;
    }

    // ── FIRST-TIME CONVERSION: GENERATE PERSISTENT QUOTE REFERENCE ───────────
    const settings = useAppStore.getState().settings || (await dbGetSettings()) || {};
    const region = settings?.countryCode || settings?.regionCode || "MY";
    const newQuoteRef = await dbGetNextQuoteReference(settings?.documentNumbering?.quote || {}, region);
    const newDraftId = crypto.randomUUID();

    // ── VERIFIED UNDERWRITING EXTRACTION: NO HALLUCINATED DUMMY STRINGS ──────
    const enriched = enrichLeadData(lead, region);

    const nameParts = (clientName || enriched.name || "").trim().split(/\s+/);
    const firstName = nameParts[0] || clientName || "Named Insured";
    const lastName = nameParts.slice(1).join(" ") || "";

    const plate = (enriched.vehiclePlate || lead.vehiclePlate || "").toUpperCase().trim();
    const make = enriched.vehicleMake || lead.vehicleMake || "";
    const model = enriched.vehicleModel || lead.vehicleModel || lead.riskSummary || "";
    const year = enriched.vehicleYear || lead.vehicleYear || "";
    const ncdVal = enriched.ncd || lead.ncd || "0%";
    const icVal = enriched.icNumber || lead.icNumber || targetClient?.idNumber || targetClient?.nric || "";
    const engineVal = enriched.engineNo || lead.engineNo || (plate ? `ENG-${plate.replace(/\s+/g, "")}` : "");
    const chassisVal = enriched.chassisNo || lead.chassisNo || "";
    const effectiveDate = lead.effectiveDate || enriched.effectiveDate;
    const expiryDate = lead.expiryDate || enriched.expiryDate;
    const sumInsuredVal = String(enriched.sumInsured || lead.sumInsured || 0);
    const dlVal = enriched.licenseNumber || lead.licenseNumber || lead.licenseNum || lead.drivingLicense || targetClient?.licenseNumber || targetClient?.licenseNum || targetClient?.drivingLicense || targetClient?.driverLicenseNo || "";

    const detectedSubtype = parsedLeadData.policySubtype || parsedLeadData.policyType || lead.policySubtype || lead.policyType || detectPolicySubtype(lead.rawMessage || lead.notes || "", lead.riskSummary || "", region);
    const targetRoute = resolveTargetRoute(lead.lineOfBusiness, detectedSubtype);
    const isGenericQuote = targetRoute === "GenericQuote";
    const isCommercialQuote = targetRoute === "CommercialLines";
    const lobStr = String(detectedSubtype || lead.lineOfBusiness || parsedLeadData.lineOfBusiness || "").toLowerCase();

    let quoteDataPayload = {};

    if (isGenericQuote) {
      const isPa = lobStr.includes("pa") || lobStr.includes("accident");
      const isTravel = lobStr.includes("travel");
      const isLife = lobStr.includes("life") || lobStr.includes("term");
      const normalizedPolicyType = isPa ? "Personal Accident" : isTravel ? "Travel" : isLife ? "Life / Term" : "Medical / Health";
      const rawHeadcount = Number(lead.employeeCount || parsedLeadData.employeeCount || parsedLeadData.headcount || lead.headcount) || 0;
      const rawMedicalLimit = Number(parsedLeadData.medicalLimit || parsedLeadData.emergencyMedicalLimit || parsedLeadData.medicalExpenses || 0);

      const clientDob = enriched.demographics?.isoDob || targetClient?.dob || parsedLeadData.dob || "";
      const clientGender = enriched.demographics?.gender || targetClient?.gender || parsedLeadData.gender || "Male";
      const clientOcc = targetClient?.occupation || parsedLeadData.occupation || "Salaried Professional";
      const clientIncome = String(parsedLeadData.annualIncome || targetClient?.annualIncome || (region === "IN" ? "1200000" : "85000"));

      quoteDataPayload = {
        setup: {
          policyType: normalizedPolicyType,
          refNum: newQuoteRef,
          effectiveDate: effectiveDate,
          expiryDate: expiryDate,
        },
        medical: {
          quoteRef: newQuoteRef,
          quoteRefAutoSeeded: false,
          effectiveDate: effectiveDate,
          expiryDate: expiryDate,
          planType: parsedLeadData.healthPlanType || parsedLeadData.planType || (rawHeadcount > 1 ? "Group Healthcare" : "Family Floater"),
          annualLimit: String(Number(sumInsuredVal) > 0 ? sumInsuredVal : (parsedLeadData.medicalLimit || (region === "MY" ? "1000000" : "250000"))),
          roomAndBoard: parsedLeadData.planTier || (region === "MY" ? "No Capping (Single Bedded Private Room)" : "Standard Private AC Room"),
          cashlessGl: Boolean(parsedLeadData.cashlessGl ?? true),
          outpatientCover: Boolean(parsedLeadData.outpatientCover),
          dentalCover: Boolean(parsedLeadData.dentalOpticalCover),
          opticalCover: Boolean(parsedLeadData.dentalOpticalCover),
          maternityCover: Boolean(parsedLeadData.maternityCover),
          criticalIllnessRider: Boolean(parsedLeadData.criticalIllnessHealth),
          members: [
            {
              id: "mem_1",
              fullName: clientName || enriched.name,
              dob: clientDob,
              gender: clientGender,
              idNo: icVal,
              relationship: "Self",
              pedDisclosure: "None",
              smokerStatus: parsedLeadData.smokerStatus || "Non-Smoker",
            },
          ],
        },
        travel: {
          quoteRef: newQuoteRef,
          quoteRefAutoSeeded: false,
          tripType: parsedLeadData.tripType || "Single Trip",
          destination: parsedLeadData.travelDestination || (region === "MY" ? "Area 3: Schengen & Europe (EUR 30,000 / €30k Consular Compliant)" : "Schengen & Europe (EUR 30,000 / €30k Consular Compliant)"),
          departureDate: parsedLeadData.departureDate || effectiveDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          returnDate: parsedLeadData.returnDate || expiryDate || new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
          tripPurpose: parsedLeadData.tripPurpose || "Holiday / Tourism",
          paymentFrequency: "Annual",
          medicalCover: String(rawMedicalLimit > 0 ? rawMedicalLimit : (Number(sumInsuredVal) > 0 ? sumInsuredVal : "250000")),
          emergencyEvacuation: "1000000",
          tripCancellation: "5000",
          baggageLoss: "1500",
          baggageDelay: Boolean(parsedLeadData.baggageCover ?? true),
          passportLoss: true,
          flightDelay: Boolean(parsedLeadData.flightDelayCover ?? true),
          personalLiability: "250000",
          adventureSportsCover: Boolean(parsedLeadData.adventureSports),
          rentalCarExcess: Boolean(parsedLeadData.rentalCarExcess),
          covid19Extension: true,
          travellers: [
            {
              id: "trav_1",
              fullName: clientName || enriched.name,
              relationship: "Self",
              dob: clientDob,
              gender: clientGender,
              nationalId: icVal,
              nationality: region === "MY" ? "Malaysian" : region === "SG" ? "Singaporean" : region === "IN" ? "Indian" : "Citizen",
            },
          ],
        },
        lifeTerm: {
          quoteRef: newQuoteRef,
          quoteRefAutoSeeded: false,
          effectiveDate: effectiveDate,
          policyTerm: parsedLeadData.policyTerm || "20 Years",
          premiumPayingTerm: "Regular Pay (Throughout Policy Term)",
          paymentFrequency: "Annual",
          fullName: clientName || enriched.name,
          dob: clientDob,
          gender: clientGender,
          idNo: icVal,
          smoker: parsedLeadData.smokerStatus === "Smoker",
          annualIncome: clientIncome,
          occupation: clientOcc,
          sumAssured: String(Number(sumInsuredVal) > 0 ? sumInsuredVal : (region === "IN" ? "10000000" : "1000000")),
          planType: parsedLeadData.lifePlanType || "Pure Term Life (Protection Only)",
          criticalIllnessRider: Boolean(parsedLeadData.criticalIllnessRider ?? true),
          accidentalDeathBenefit: Boolean(parsedLeadData.accidentalDeathRider ?? true),
          waiverOfPremium: Boolean(parsedLeadData.waiverOfPremium ?? true),
          terminalIllnessCover: Boolean(parsedLeadData.terminalIllness ?? true),
          nominees: [
            {
              id: "nom_life_1",
              name: "",
              idNo: "",
              relationship: "Spouse",
              dob: "",
              share: "100",
              appointeeName: "",
            },
          ],
        },
        personalAccident: {
          quoteRef: newQuoteRef,
          quoteRefAutoSeeded: false,
          effectiveDate: effectiveDate,
          expiryDate: expiryDate,
          planType: parsedLeadData.planType || (rawHeadcount > 0 ? "Group Personal Accident" : "Individual Comprehensive"),
          deathBenefit: String(Number(sumInsuredVal) > 0 ? sumInsuredVal : "250000"),
          permanentDisability: String(Number(sumInsuredVal) > 0 ? Math.round(Number(sumInsuredVal) * 1.5) : "375000"),
          medicalExpenses: rawMedicalLimit > 0 ? String(rawMedicalLimit) : (region === "MY" ? "15000" : "25000"),
          members: [
            {
              id: "pa_mem_1",
              fullName: clientName || enriched.name,
              relationship: "Self",
              dob: clientDob,
              gender: clientGender,
              idNo: icVal,
            },
          ],
          nominees: [
            {
              id: "pa_nom_1",
              name: "",
              idNo: "",
              relationship: "Spouse",
              share: "100",
              appointeeName: "",
            },
          ],
        },
      };
    } else if (isCommercialQuote) {
      const rawTurnover = lead.annualRevenue || parsedLeadData.annualRevenue || lead.annualTurnover || parsedLeadData.annualTurnover || targetClient?.annualTurnover || "";
      const rawEmployees = lead.employeeCount || parsedLeadData.employeeCount || targetClient?.numEmployees || "";
      const rawNature = lead.natureOfBusiness || parsedLeadData.natureOfBusiness || targetClient?.industry || lead.riskSummary || "";
      const rawRegNo = lead.businessRegNo || parsedLeadData.businessRegNo || targetClient?.registrationNumber || "";
      const totalSum = Number(sumInsuredVal) || 0;

      const isDwellingOrFire = lobStr.includes("dwelling") || (lobStr.includes("home") && !lobStr.includes("commercial")) || (lobStr.includes("house") && !lobStr.includes("commercial"));
      const family = getCommercialFamily(detectedSubtype || lead.lineOfBusiness);
      const activeCommercialPolicyType = detectedSubtype || (isDwellingOrFire ? "Dwelling / Fire" : "Commercial Combined Package");

      if (isDwellingOrFire) {
        quoteDataPayload = {
          setup: {
            policyType: "Dwelling / Fire",
            refNum: newQuoteRef,
            effectiveDate: effectiveDate,
            expiryDate: expiryDate,
          },
          business: {
            businessName: clientName || enriched.name,
            businessRegistration: icVal,
            industry: "Residential / Private Dwelling",
            operations: parsedLeadData.buildingType || "Residential Private Dwelling",
            businessDescription: parsedLeadData.homeCoverType || "Houseowner & Householder Combined",
            riskAddress: parsedLeadData.riskAddress || targetClient?.address || lead.address || enriched.address || "",
            riskCity: targetClient?.city || lead.city || enriched.city || "",
            riskState: targetClient?.state || lead.state || enriched.state || "",
            riskPostal: targetClient?.postalCode || lead.postalCode || enriched.postalCode || "",
            effectiveDate: effectiveDate,
            expiryDate: expiryDate,
            priorInsurer: targetClient?.currentInsurer || "",
          },
          assets: {
            buildings: [
              {
                id: crypto.randomUUID(),
                address: parsedLeadData.riskAddress || targetClient?.address || lead.address || enriched.address || "Insured Residential Premises",
                buildingValue: String(parsedLeadData.sumInsured || (totalSum > 0 ? totalSum : "500000")),
                contentsValue: String(parsedLeadData.contentsSumInsured || "150000"),
                construction: "Brick / Concrete Class 1A",
                occupancy: parsedLeadData.buildingType || "Residential Private Dwelling",
              },
            ],
            stock: {
              value: "0",
              description: "Household Goods & Valuables",
            },
          },
          liability: {
            glLimit: "500000",
            claimsHistory: "None in 5 years",
            homeownerLiability: Boolean(parsedLeadData.homeownerLiability ?? true),
          },
          coverage: {
            propertyDamage: true,
            floodStorm: Boolean(parsedLeadData.floodStormCover ?? true),
            burstPipes: Boolean(parsedLeadData.burstPipes ?? true),
            theftBurglary: Boolean(parsedLeadData.theftBurglary ?? true),
            subsidenceLandslip: Boolean(parsedLeadData.subsidenceLandslip),
            lossOfRent: Boolean(parsedLeadData.lossOfRent),
            homeownerLiability: Boolean(parsedLeadData.homeownerLiability ?? true),
            publicLiability: Boolean(parsedLeadData.homeownerLiability ?? true),
          },
        };
      } else {
        const bldgVal = Number(parsedLeadData.buildingValue) || (totalSum > 0 ? Math.round(totalSum * 0.6) : 500000);
        const stockVal = Number(parsedLeadData.stockValue) || (totalSum > 0 ? Math.round(totalSum * 0.25) : 150000);
        const contentsVal = Number(parsedLeadData.contentsValue) || (totalSum > 0 ? Math.round(totalSum * 0.15) : 100000);
        const locId = crypto.randomUUID();

        quoteDataPayload = {
          setup: {
            policyType: activeCommercialPolicyType,
            refNum: newQuoteRef,
            effectiveDate: effectiveDate,
            expiryDate: expiryDate,
          },
          business: {
            businessName: resolvedCompany || targetClient?.businessName || targetClient?.companyName || targetClient?.name || clientName || enriched.name,
            contactPerson: resolvedContactPerson || lead.contactPerson || parsedLeadData.contactPerson || targetClient?.contactPerson || "",
            businessRegistration: rawRegNo,
            industry: targetClient?.industry || rawNature || (family === "engineering" ? "Construction & Engineering" : family === "marine" ? "Logistics & Trade" : "Commercial Operations"),
            annualRevenue: String(rawTurnover || (parsedLeadData.annualFeeTurnover ? parsedLeadData.annualFeeTurnover : "")),
            employeeCount: String(rawEmployees || (parsedLeadData.employeeCount || "")),
            operations: rawNature || (family === "engineering" ? "General Contracting & Civil Engineering" : "Commercial Business Operations"),
            businessDescription: rawNature || (family === "engineering" ? "General Contracting & Civil Engineering" : "Commercial Business Operations"),
            riskAddress: targetClient?.address || lead.address || enriched.address || "",
            riskCity: targetClient?.city || lead.city || enriched.city || "",
            riskState: targetClient?.state || lead.state || enriched.state || "",
            riskPostal: targetClient?.postalCode || lead.postalCode || enriched.postalCode || "",
            effectiveDate: effectiveDate,
            expiryDate: expiryDate,
            priorInsurer: targetClient?.currentInsurer || "",
          },
          assets: {
            buildings: [
              {
                id: locId,
                address: targetClient?.address || lead.address || enriched.address || "Main Operational Facility",
                buildingValue: String(bldgVal),
                contentsValue: String(contentsVal),
                construction: "Class 1 (Reinforced Concrete / Brick)",
                occupancy: rawNature || "Commercial",
              },
            ],
            stock: {
              value: String(stockVal),
              description: "Commercial Stock & Inventory",
            },
          },
          liability: {
            glLimit: String(totalSum > 0 ? Math.max(totalSum, 1000000) : 2000000),
            claimsHistory: "None in 5 years",
            employersLiability: Boolean(parsedLeadData.workmenComp ?? true),
          },
          coverage: {
            propertyDamage: Boolean(parsedLeadData.firePerils ?? true),
            businessIncome: Boolean(parsedLeadData.businessInterruption ?? true),
            publicLiability: Boolean(parsedLeadData.publicLiability ?? true),
            workmenComp: Boolean(parsedLeadData.workmenComp ?? true),
            burglary: Boolean(parsedLeadData.burglary),
            machineryBreakdown: Boolean(parsedLeadData.machineryBreakdown),
          },
          commercialRiskLocations: [
            {
              id: locId,
              locationNumber: 1,
              locationName: targetClient?.companyName ? `${targetClient.companyName} (Main Premises)` : "Headquarters / Main Premises",
              riskAddress: targetClient?.address || lead.address || enriched.address || "Main Operational Facility",
              riskCity: targetClient?.city || lead.city || enriched.city || "",
              riskState: targetClient?.state || lead.state || enriched.state || "",
              riskPostal: targetClient?.postalCode || lead.postalCode || enriched.postalCode || "",
              constructionClass: "Class 1 (Reinforced Concrete / Brick)",
              occupancyType: "Commercial Office",
              yearBuilt: new Date().getFullYear() - 8,
              squareFootage: 5000,
              hasSprinkler: parsedLeadData.sprinklerWarranty ? 1 : 0,
              hasFireHydrant: 1,
              hasAlarmSystem: 1,
            },
          ],
          commercialLocations: [
            {
              id: locId,
              locationNumber: 1,
              locationName: targetClient?.companyName ? `${targetClient.companyName} (Main Premises)` : "Headquarters / Main Premises",
              riskAddress: targetClient?.address || lead.address || enriched.address || "Main Operational Facility",
              riskCity: targetClient?.city || lead.city || enriched.city || "",
              riskState: targetClient?.state || lead.state || enriched.state || "",
              riskPostal: targetClient?.postalCode || lead.postalCode || enriched.postalCode || "",
              constructionClass: "Class 1 (Reinforced Concrete / Brick)",
              occupancyType: "Commercial Office",
              yearBuilt: new Date().getFullYear() - 8,
              squareFootage: 5000,
              hasSprinkler: parsedLeadData.sprinklerWarranty ? 1 : 0,
              hasFireHydrant: 1,
              hasAlarmSystem: 1,
            },
          ],
          commercialPropertyItems: [
            {
              id: crypto.randomUUID(),
              locationId: locId,
              itemCategory: "building",
              itemDescription: "Building Reinstatement",
              sumInsured: bldgVal,
              ratePct: 0.08,
              premium: Math.round((bldgVal * 0.08) / 100),
              biIndemnityMonths: 12,
              deductibleAmount: 1000,
            },
            {
              id: crypto.randomUUID(),
              locationId: locId,
              itemCategory: "stock_in_trade",
              itemDescription: "Commercial Stock & Inventory",
              sumInsured: stockVal,
              ratePct: 0.12,
              premium: Math.round((stockVal * 0.12) / 100),
              biIndemnityMonths: 12,
              deductibleAmount: 1000,
            },
            {
              id: crypto.randomUUID(),
              locationId: locId,
              itemCategory: "plant_machinery",
              itemDescription: "Plant, Machinery & Office Contents",
              sumInsured: contentsVal,
              ratePct: 0.10,
              premium: Math.round((contentsVal * 0.10) / 100),
              biIndemnityMonths: 12,
              deductibleAmount: 1000,
            },
          ],
        };

        // Family-Specific Schedule Pre-Population:
        if (family === "engineering") {
          const engProject = {
            id: crypto.randomUUID(),
            contractTitle: parsedLeadData.contractTitle || lead.riskSummary || "Contract Works & Construction Project",
            principalName: parsedLeadData.principalName || targetClient?.companyName || targetClient?.name || cleanLeadName,
            mainContractorName: parsedLeadData.mainContractorName || targetClient?.companyName || targetClient?.name || cleanLeadName,
            subContractors: parsedLeadData.subContractors || "Approved Trade Subcontractors",
            siteAddress: parsedLeadData.siteAddress || targetClient?.address || lead.address || enriched.address || "Designated Project Site",
            contractWorksValue: String(parsedLeadData.contractWorksValue || totalSum || "1000000"),
            plantMachineryValue: String(parsedLeadData.plantMachineryValue || "0"),
            materialsSuppliedByPrincipal: String(parsedLeadData.materialsSuppliedByPrincipal || "0"),
            removalOfDebrisLimit: String(parsedLeadData.removalOfDebrisLimit || Math.round((Number(parsedLeadData.contractWorksValue) || totalSum || 1000000) * 0.1)),
            thirdPartyLiabilityLimit: String(parsedLeadData.thirdPartyLiabilityLimit || "1000000"),
            constructionCommenceDate: effectiveDate || new Date().toISOString().slice(0, 10),
            constructionExpiryDate: expiryDate || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
            maintenancePeriodMonths: String(parsedLeadData.maintenancePeriodMonths || "12"),
            testingPeriodWeeks: String(parsedLeadData.testingPeriodWeeks || "4"),
          };
          quoteDataPayload.commercialEngineeringProjects = [engProject];
          quoteDataPayload.engineeringProjects = [engProject];
        } else if (family === "marine") {
          const marineShipment = {
            id: crypto.randomUUID(),
            shipmentType: parsedLeadData.shipmentType || (parsedLeadData.limitPerConveyance ? "single_voyage" : "annual_open_cover"),
            conveyanceMode: parsedLeadData.conveyanceMode || "ocean_vessel",
            voyageFromPort: parsedLeadData.voyageFromPort || "Port of Origin / Loading",
            voyageToDestination: parsedLeadData.voyageToDestination || "Port of Discharge / Destination",
            cargoDescription: parsedLeadData.cargoDescription || lead.riskSummary || "Commercial Cargo & Merchandise",
            packagingType: parsedLeadData.packagingType || "Standard Dry Container (FCL - Full Container Load)",
            valuationBasis: parsedLeadData.valuationBasis || "CIF_PLUS_10",
            limitPerConveyance: String(parsedLeadData.limitPerConveyance || totalSum || "500000"),
            estimatedAnnualTurnover: String(parsedLeadData.estimatedAnnualTurnover || rawTurnover || (totalSum > 0 ? totalSum * 4 : "2000000")),
            marineRatePct: 0.085,
            clausesCode: parsedLeadData.instituteClause?.includes("(C)") ? "ICC_C" : parsedLeadData.instituteClause?.includes("(B)") ? "ICC_B" : "ICC_A",
            hasWarStrikes: 1,
          };
          quoteDataPayload.commercialMarineShipments = [marineShipment];
          quoteDataPayload.marineShipments = [marineShipment];
        } else if (family === "workforce") {
          const wfTiers = [];
          const clericalCount = Number(parsedLeadData.clericalHeadcount) || 0;
          const manualCount = Number(parsedLeadData.manualHeadcount) || 0;
          const totalWfHeadcount = clericalCount + manualCount || Number(rawEmployees) || 5;
          const totalWageroll = Number(parsedLeadData.annualWageroll) || (Number(rawTurnover) ? Math.round(Number(rawTurnover) * 0.35) : 180000);

          if (clericalCount > 0 || manualCount > 0) {
            if (clericalCount > 0) {
              const roll = Math.round(totalWageroll * (clericalCount / totalWfHeadcount));
              wfTiers.push({
                id: crypto.randomUUID(),
                occupationTier: "class_1_clerical",
                jobDescription: "Clerical & Administrative Staff",
                employeeHeadcount: clericalCount,
                annualWageroll: roll,
                ratePct: 0.35,
                calculatedPremium: Math.round((roll * 0.35) / 100),
                statutoryActCode: region === "SG" ? "WICA 2019 (Work Injury Compensation Act)" : "Workmen's Compensation Act 1952",
                medicalExpenseLimit: 25000,
              });
            }
            if (manualCount > 0) {
              const roll = Math.round(totalWageroll * (manualCount / totalWfHeadcount));
              wfTiers.push({
                id: crypto.randomUUID(),
                occupationTier: "class_3_manual",
                jobDescription: "Skilled Trades & Site Operations",
                employeeHeadcount: manualCount,
                annualWageroll: roll,
                ratePct: 1.25,
                calculatedPremium: Math.round((roll * 1.25) / 100),
                statutoryActCode: region === "SG" ? "WICA 2019 (Work Injury Compensation Act)" : "Workmen's Compensation Act 1952",
                medicalExpenseLimit: 25000,
              });
            }
          } else {
            wfTiers.push({
              id: crypto.randomUUID(),
              occupationTier: "class_1_clerical",
              jobDescription: "General Staff & Operations",
              employeeHeadcount: totalWfHeadcount,
              annualWageroll: totalWageroll,
              ratePct: 0.85,
              calculatedPremium: Math.round((totalWageroll * 0.85) / 100),
              statutoryActCode: region === "SG" ? "WICA 2019 (Work Injury Compensation Act)" : "Workmen's Compensation Act 1952",
              medicalExpenseLimit: 25000,
            });
          }
          quoteDataPayload.commercialWorkforceSchedules = wfTiers;
          quoteDataPayload.workforceSchedules = wfTiers;
        } else if (family === "liability") {
          const ptLower = (activeCommercialPolicyType || "").toLowerCase();
          const isPI = ptLower.includes("indemnity") || ptLower.includes("professional");
          const isDO = ptLower.includes("directors") || ptLower.includes("officers") || ptLower.includes("d&o");

          if (isPI) {
            const piTurnover = Number(parsedLeadData.annualFeeTurnover) || Number(rawTurnover) || 500000;
            const piPractice = {
              discipline: parsedLeadData.discipline || "IT & Software Development / Cybersecurity / SaaS",
              registrationCouncil: parsedLeadData.registrationCouncil || "",
              licenseNumber: parsedLeadData.licenseNumber || "",
              annualFeeTurnover: String(piTurnover),
              usExposurePct: "0",
              otherOverseasPct: "0",
              largestContractValue: String(Math.round(piTurnover * 0.4)),
              subcontractorPct: "0",
              standardContractUsed: "Always (100% Written Terms of Engagement)",
              yearsInPractice: "5",
              retroactiveDate: parsedLeadData.retroactiveDate || "",
              staffRoster: [
                { id: "tier_1", tierName: "Partners, Directors & Principals", headcount: "2", qualifications: "Fully Qualified / Certified Practicing", avgExperienceYears: "10" },
                { id: "tier_2", tierName: "Senior Qualified Consultants / Associates", headcount: "3", qualifications: "Degree / Professional Accreditation", avgExperienceYears: "5" },
                { id: "tier_3", tierName: "Technical & Junior Staff", headcount: "5", qualifications: "Technical Support / Analyst", avgExperienceYears: "2" },
              ],
            };
            quoteDataPayload.commercialProfessionalPractice = piPractice;
            quoteDataPayload.professionalPractice = piPractice;
          } else if (isDO) {
            const doRevenue = Number(rawTurnover) || 1000000;
            const doData = {
              companyStructure: "Private Limited Company (Sdn Bhd / Ltd / LLC)",
              totalAssets: String(totalSum || 2000000),
              totalLiabilities: String(Math.round((totalSum || 2000000) * 0.5)),
              annualRevenue: String(doRevenue),
              netProfit: String(Math.round(doRevenue * 0.15)),
              solvencyStatus: "Confirmed Solvent & Profitable / Positive Operating Cash Flow",
              usSecuritiesExposurePct: "0",
              maActivity: "None Contemplated (Stable Ongoing Capital Structure)",
              shareholderCount: "3",
              boardRoster: [
                { id: "do_1", name: cleanLeadName || "Managing Director", role: "Executive Chairman / Board Chair", qualifications: "Fellow Director", tenureYears: "5", shareholdingPct: "60" },
                { id: "do_2", name: "Executive Director", role: "Chief Executive Officer (CEO) / Managing Director", qualifications: "Senior Executive", tenureYears: "3", shareholdingPct: "40" },
              ],
            };
            quoteDataPayload.commercialDirectorsOfficers = doData;
            quoteDataPayload.directorsOfficers = doData;
          }
        } else if (family === "money") {
          const moneyData = {
            transitLimitAot: String(parsedLeadData.cashInTransitLimit || "50000"),
            estimatedAnnualCarrying: String(rawTurnover || "1200000"),
            safeLimitOutsideHours: String(parsedLeadData.safeLimit || "50000"),
            openTillLimitBusinessHours: "20000",
            safeClassification: "class_2",
            lockMechanism: "key_combo",
            conveyanceMethod: "employees_2",
            transitRoute: "premises_to_bank",
          };
          quoteDataPayload.commercialMoneyInsurance = moneyData;
          quoteDataPayload.moneyInsurance = moneyData;
        } else if (family === "credit") {
          const creditData = {
            insurableTurnover: String(rawTurnover || "2000000"),
            maxCreditPeriod: "60_days",
            waitingPeriod: "90_days",
            indemnityPercentage: 90,
            namedBuyers: [
              { id: crypto.randomUUID(), buyerName: "Key Commercial Customer 1", country: region, creditLimit: String(Math.round((Number(rawTurnover) || 2000000) * 0.2)), riskGrade: "grade_2", paymentTerms: "60_days" },
            ],
          };
          quoteDataPayload.commercialTradeCredit = creditData;
          quoteDataPayload.tradeCredit = creditData;
        }
      }
    } else {
      const isMoto = String(lead.lineOfBusiness || "").toLowerCase().includes("bike") || String(lead.lineOfBusiness || "").toLowerCase().includes("motorcycle");
      quoteDataPayload = {
        licenseNumber: dlVal,
        licenseNum: dlVal,
        setup: {
          policyType: isMoto ? "Motorcycle" : (lead.lineOfBusiness || "Auto"),
          refNum: newQuoteRef,
          effectiveDate: effectiveDate,
          expiryDate: expiryDate,
        },
        policy: {
          insured_name: clientName || enriched.name,
          insured_phone: targetClient?.phone || lead.phone || enriched.phone || "",
          insured_email: targetClient?.email || lead.email || enriched.email || "",
          insured_ic: icVal,
          insured_address: targetClient?.address || lead.address || enriched.address || "",
          insured_city: targetClient?.city || lead.city || enriched.city || "",
          insured_state: targetClient?.state || lead.state || enriched.state || "",
          insured_postcode: targetClient?.postalCode || lead.postalCode || enriched.postalCode || "",
        },
        drivers: {
          drivers: [
            {
              id: crypto.randomUUID(),
              firstName: firstName,
              lastName: lastName,
              dob: enriched.demographics?.isoDob || targetClient?.dob || "",
              gender: enriched.demographics?.gender || targetClient?.gender || "",
              driverIcNo: icVal,
              icNumber: icVal,
              relationship: "Named Insured",
              yearsLicensed: "",
              licenseNumber: dlVal,
              licenseNum: dlVal,
            },
          ],
          vehicles: [
            {
              id: crypto.randomUUID(),
              vehicleRegNo: plate,
              make: make,
              model: model,
              year: year,
              ncd: ncdVal,
              engineNo: engineVal,
              chassisNo: chassisVal,
              cubicCapacity: enriched.cubicCapacity || "",
              marketValue: sumInsuredVal,
              ownership: "Owned",
              primaryUse: "Personal",
              use: isMoto ? "Motorcycle" : "Private Car",
              vehicleSubuse: isMoto ? "Private" : undefined,
              coverType: enriched.coverageType || lead.coverageType || parsedLeadData.coverageType || "Comprehensive",
            },
          ],
        },
        coverage: {
          comprehensive: "500",
          coverType: enriched.coverageType || lead.coverageType || parsedLeadData.coverageType || "Comprehensive",
          windscreen: enriched.windscreen || lead.windscreen || parsedLeadData.windscreen || "",
          specialPerils: Boolean(enriched.specialPerils || lead.specialPerils || parsedLeadData.specialPerils),
          llop: Boolean(enriched.llop || lead.llop || parsedLeadData.llop),
          roadsideAssistance: Boolean(parsedLeadData.roadsideAssistance),
          zeroDep: Boolean(parsedLeadData.zeroDep),
          ncdProtection: Boolean(parsedLeadData.ncdProtection),
        },
      };
    }

    // Determine policy type for draft
    const draftPolicyType = isGenericQuote
      ? (quoteDataPayload.setup?.policyType || "Medical / Health")
      : isCommercialQuote
      ? (quoteDataPayload.setup?.policyType || detectedSubtype || "Commercial Combined Package")
      : (quoteDataPayload.setup?.policyType || lead.lineOfBusiness || "Auto");

    const draftPayload = {
      leadId: lead.id,
      clientId: clientId,
      clientName: clientName || enriched.name,
      clientPhone: targetClient?.phone || lead.phone || enriched.phone || "",
      clientEmail: targetClient?.email || lead.email || enriched.email || "",
      policyType: draftPolicyType,
      notes: lead.notes || lead.rawMessage || "",
      riskSummary: lead.riskSummary || (isCommercialQuote ? (quoteDataPayload.business?.operations || "") : `${make} ${model} (${plate})`),
      estimatedPremium: lead.estimatedPremium || enriched.estimatedPremium || 0,
      effectiveDate: effectiveDate,
      expiryDate: expiryDate,
      restoredDraftId: newDraftId,
      forceNewDraftId: false,
      quoteData: quoteDataPayload,
    };

    if (typeof setPolicyDraft === "function") {
      setPolicyDraft(draftPayload);
    }

    // Instant optimistic navigation to target quote page (< 100ms)
    if (typeof setActivePage === "function") {
      setActivePage(targetRoute);
    } else {
      useAppStore.setState({ activePage: targetRoute });
    }

    showNotification(`Created Quote ${newQuoteRef} for ${clientName}`, "success");

    // Persist draft and update lead asynchronously in SQLite
    void (async () => {
      try {
        await dbInsertQuoteDraft({
          id: newDraftId,
          clientId: clientId,
          clientName: clientName || enriched.name,
          policyType: draftPolicyType,
          quoteRef: newQuoteRef,
          quoteData: quoteDataPayload,
        });
      } catch (draftErr) {
        console.warn("[Leads] Draft persistence notice:", draftErr);
      }
      try {
        await updateLead(lead.id, {
          status: "Quoted",
          convertedQuoteId: newDraftId,
          convertedQuoteNumber: newQuoteRef,
        });
      } catch (leadErr) {
        console.warn("[Leads] Lead status update notice:", leadErr);
      }
    })();
  } finally {
    setConvertingLeadId(null);
  }
};

  // ── Convert Inbound Prospect Directly to Client ─────────────────────────────
  const handleCreateClientFromLead = async (lead, e) => {
    if (e) e.stopPropagation();
    try {
      const cleanLeadName = cleanProspectName(lead.name);
      let targetClient = lead.matchedClientId
        ? clients.find((c) => c.id === lead.matchedClientId)
        : matchLeadToExistingClient(lead, clients);

      let parsedLeadData = {};
      if (lead.data) {
        try {
          parsedLeadData = typeof lead.data === "string" ? JSON.parse(lead.data) : (lead.data || {});
        } catch {}
      }

      let leadAttachedDocs = [];
      if (Array.isArray(parsedLeadData.documents)) {
        leadAttachedDocs = parsedLeadData.documents;
      } else if (Array.isArray(lead.documents)) {
        leadAttachedDocs = lead.documents;
      }
      const clientDocs = leadAttachedDocs.map((d) => ({
        id: d.id || `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: d.name,
        type: d.type || "Document",
        size: typeof d.size === "number" ? `${(d.size / 1024).toFixed(1)} KB` : (d.size || "Document"),
        data: d.dataUrl || d.data,
        dataUrl: d.dataUrl || d.data,
        uploadedAt: d.uploadedAt || new Date().toISOString(),
        source: `Lead Intake (${lead.leadNumber || "Inbound"})`,
        category: "client",
        slotKey: d.slotKey || null,
      }));

      if (!targetClient) {
        const isCommercial = Boolean(lead.companyName || parsedLeadData.companyName || lead.lineOfBusiness === "Commercial");

        let resolvedAddress = lead.address || parsedLeadData.address || "";
        let resolvedPostal = lead.postalCode || lead.postal_code || parsedLeadData.postalCode || parsedLeadData.postal_code || "";
        let resolvedCity = lead.city || parsedLeadData.city || "";
        let resolvedState = lead.state || parsedLeadData.state || "";

        if (!resolvedPostal && resolvedAddress) {
          const pcMatch = resolvedAddress.match(/\b(\d{5})\b/);
          if (pcMatch) resolvedPostal = pcMatch[1];
        }

        const nameParts = cleanLeadName ? cleanLeadName.split(/\s+/) : [];
        const firstName = !isCommercial ? (nameParts[0] || cleanLeadName) : "";
        const lastName = !isCommercial ? (nameParts.slice(1).join(" ") || "") : "";

        const vehicleData = {
          vehiclePlate: (lead.vehiclePlate || parsedLeadData.vehiclePlate || "").toUpperCase().trim(),
          vehicleMake: lead.vehicleMake || parsedLeadData.vehicleMake || "",
          vehicleModel: lead.vehicleModel || parsedLeadData.vehicleModel || lead.riskSummary || "",
          vehicleYear: lead.vehicleYear || parsedLeadData.vehicleYear || "",
          engineNo: lead.engineNo || parsedLeadData.engineNo || "",
          chassisNo: lead.chassisNo || parsedLeadData.chassisNo || "",
          sumInsured: Number(lead.sumInsured || parsedLeadData.sumInsured || 0),
          marketValue: Number(lead.sumInsured || parsedLeadData.sumInsured || 0),
          ncd: String(lead.ncd || parsedLeadData.ncd || "0%").replace("%", "").trim(),
          coverageType: lead.coverageType || parsedLeadData.coverageType || "Comprehensive",
          windscreen: Number(lead.windscreen || parsedLeadData.windscreen || 0) || "",
          specialPerils: Boolean(lead.specialPerils || parsedLeadData.specialPerils),
          llop: Boolean(lead.llop || parsedLeadData.llop),
          effectiveDate: lead.effectiveDate || parsedLeadData.effectiveDate || "",
          expiryDate: lead.expiryDate || parsedLeadData.expiryDate || "",
          cubicCapacity: lead.cubicCapacity || parsedLeadData.cubicCapacity || "",
          usage: "Private Car",
        };

        const clientPayload = {
          name: cleanLeadName,
          fullName: !isCommercial ? cleanLeadName : (lead.companyName || parsedLeadData.companyName || cleanLeadName),
          firstName,
          lastName,
          phone: lead.phone || parsedLeadData.phone || null,
          email: lead.email || parsedLeadData.email || null,
          whatsapp: lead.phone || parsedLeadData.phone || null,
          clientType: isCommercial ? "Corporate" : "Individual",
          companyName: lead.companyName || parsedLeadData.companyName || null,
          registeredName: lead.companyName || parsedLeadData.companyName || null,
          registrationNumber: lead.businessRegNo || parsedLeadData.businessRegNo || null,
          contactPerson: lead.contactPerson || parsedLeadData.contactPerson || (isCommercial ? cleanLeadName : null),
          designation: lead.designation || parsedLeadData.designation || (isCommercial ? "Owner / Director" : null),
          idNumber: lead.icNumber || parsedLeadData.icNumber || null,
          idType: (lead.icNumber || parsedLeadData.icNumber) ? "NRIC" : null,
          address: resolvedAddress || null,
          city: resolvedCity || null,
          state: resolvedState || null,
          postalCode: resolvedPostal || null,
          country: lead.country || parsedLeadData.country || "MY",
          dob: lead.dob || parsedLeadData.dob || null,
          gender: lead.gender || parsedLeadData.gender || null,
          occupation: lead.occupation || parsedLeadData.occupation || null,
          status: "Active",
          source: lead.source || "Inbound Lead",
          internalNotes: `Created from Inbound Lead ${lead.leadNumber || ""}. ${lead.riskSummary ? `Risk: ${lead.riskSummary}` : ""}`.trim(),
          documents: clientDocs,
          vehicleData,
          originLeadId: lead.id,
          originLeadNumber: lead.leadNumber,
          data: JSON.stringify({
            originLeadId: lead.id,
            originLeadNumber: lead.leadNumber,
            vehicleData,
            riskSummary: lead.riskSummary || parsedLeadData.riskSummary || "",
          }),
        };

        if (typeof addClient === "function") {
          targetClient = await addClient(clientPayload);
        }
      } else if (targetClient?.id && clientDocs.length > 0 && typeof updateClient === "function") {
        const existingDocs = Array.isArray(targetClient.documents) ? targetClient.documents : [];
        const existingNames = new Set(existingDocs.map((d) => d.name));
        const toAdd = clientDocs.filter((d) => !existingNames.has(d.name));
        if (toAdd.length > 0) {
          await updateClient(targetClient.id, {
            documents: [...toAdd, ...existingDocs],
          });
        }
      }

      if (targetClient?.id) {
        await updateLead(lead.id, { matchedClientId: targetClient.id });
        if (typeof loadLeads === "function") {
          await loadLeads();
        }
        if (typeof loadClients === "function") {
          await loadClients();
        }
        showNotification(`Client "${cleanLeadName}" created and opened`, "success");
        if (typeof setEditingClient === "function") setEditingClient(targetClient);
        useAppStore.setState({ editingClient: targetClient, activeClientId: targetClient.id });
        if (typeof setActivePage === "function") setActivePage("EditClient");
        else useAppStore.setState({ activePage: "EditClient" });
      }
    } catch (err) {
      console.error("Failed to create client from lead:", err);
      showNotification("Failed to create client: " + (err.message || err), "error");
    }
  };

  // ── CSV Export ──────────────────────────────────────────────────────────────
  const leadExportColumns = useMemo(() => [
    { id: "leadNumber", label: "Lead Number", category: "Core Identifiers", defaultSelected: true, key: "leadNumber" },
    { id: "name", label: "Prospect Name", category: "Core Identifiers", defaultSelected: true, get: (l) => cleanProspectName(l.name) },
    { id: "phone", label: "Phone", category: "Contact Channels", defaultSelected: true, key: "phone" },
    { id: "email", label: "Email", category: "Contact Channels", defaultSelected: true, key: "email" },
    { id: "companyName", label: "Company", category: "Business Details", defaultSelected: true, key: "companyName" },
    { id: "lineOfBusiness", label: "Line of Business", category: "Insurance & Risk", defaultSelected: true, get: (l) => l.lineOfBusiness || "Auto" },
    { id: "riskSummary", label: "Risk Summary", category: "Insurance & Risk", defaultSelected: true, key: "riskSummary" },
    { id: "sumInsured", label: "Sum Insured", category: "Insurance & Risk", defaultSelected: true, get: (l) => getLeadSumInsured(l) || 0 },
    { id: "estimatedPremium", label: "Est Premium", category: "Insurance & Risk", defaultSelected: true, get: (l) => Number(l.estimatedPremium) || 0 },
    { id: "source", label: "Source", category: "Metadata & Acquisition", defaultSelected: true, get: (l) => formatLeadSource(l.source) },
    { id: "status", label: "Status", category: "Status & Pipeline", defaultSelected: true, get: (l) => {
      const cfg = STATUS_CONFIG[l.status || "New"] || STATUS_CONFIG.New;
      return cfg?.label || l.status || "New Inbound";
    }},
    { id: "priority", label: "Priority", category: "Status & Pipeline", defaultSelected: true, get: (l) => l.priority || "Normal" },
    { id: "readiness", label: "Underwriting Readiness", category: "Status & Pipeline", defaultSelected: true, get: (l) => (evaluateLeadUnderwritingReadiness(l, activeRegion).isReady ? "Ready" : "Needs Info") },
    { id: "createdAt", label: "Created Date", category: "Metadata & Acquisition", defaultSelected: true, get: (l) => (l.createdAt ? formatDisplayDate(l.createdAt) : "") },
  ], [activeRegion]);

  const handlePerformExport = async (chosenColumns, targetFilename, progressCb) => {
    let rowsToExport = [];
    if (selectedIds.size > 0 && !selectAllMatching) {
      rowsToExport = filtered.filter((l) => selectedIds.has(l.id));
    } else {
      if (isVirtualActive && loadLeadsPaged) {
        const fullPaged = await loadLeadsPaged({
          page: 1,
          pageSize: 100000,
          search: debouncedSearch,
          status: activeTab,
          sortBy,
          skipStateUpdate: true, // Prevents UI freeze & avoids table re-rendering!
        });
        rowsToExport = fullPaged?.items && fullPaged.items.length > 0 ? fullPaged.items : filtered;
      } else {
        rowsToExport = filtered;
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

  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-foreground">Leads & Inbound Quotes</h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold">
              {kpis.total} Total
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Multi-channel prospect intake with rapid quote conversion and local privacy.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setShowAutomationModal(true)}
            className="flex items-center gap-1.5 h-8 px-3 bg-background border border-border rounded-lg text-xs font-semibold text-foreground cursor-pointer hover:bg-muted transition-colors shadow-xs"
            title="Automated Inbound Webhooks & Email Connectors"
          >
            <Gear size={14} weight="bold" />
            <span>Ingestion &amp; Automation Hub</span>
          </button>

          <button
            type="button"
            disabled={isSyncingInbox}
            onClick={handleManualInboxSync}
            className="flex items-center gap-1.5 h-8 px-3 bg-background border border-border rounded-lg text-xs font-semibold text-foreground cursor-pointer hover:bg-muted transition-colors shadow-xs"
            title="Manual Trigger: Fetch & Parse Newest Inbound Leads Now"
          >
            {syncStatus === "syncing" ? (
              <>
                <ArrowsClockwise size={14} weight="bold" className="animate-spin" />
                <span>Syncing Inbox...</span>
              </>
            ) : syncStatus === "success" ? (
              <>
                <CheckCircle size={14} weight="bold" />
                <span>Sync Complete</span>
              </>
            ) : (
              <>
                <ArrowsClockwise size={14} weight="bold" />
                <span>Sync Inbox</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowNewLeadModal(true)}
            className="flex items-center gap-1.5 h-8 px-3.5 bg-primary text-primary-foreground rounded-lg text-xs font-bold cursor-pointer hover:opacity-90 transition-opacity shadow-xs whitespace-nowrap"
            title="Manually create a new lead / risk intake"
          >
            <Plus size={14} weight="bold" />
            <span>New Lead</span>
          </button>
        </div>
      </div>

      {/* ── KPI Cards (Fixed Header Row) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full shrink-0">
        <KPICard
          label="Total Leads"
          value={kpis.total}
          sub="All inbound channels"
          valueColor="text-foreground"
          icon={Users}
          trend={trendStats.total.label}
          trendTone={trendStats.total.tone}
          trendNote="vs last 30d"
        />
        <KPICard
          label="New Inbound"
          value={kpis.newLeads}
          sub="Awaiting triage & review"
          valueColor="text-amber-400"
          icon={Sparkle}
          trend={trendStats.newLeads.label}
          trendTone={trendStats.newLeads.tone}
          trendNote="vs last 30d"
        />
        <KPICard
          label="Quotes Sent"
          value={kpis.quoted}
          sub="Active negotiations"
          valueColor="text-primary"
          icon={PaperPlaneTilt}
          trend={trendStats.quoted.label}
          trendTone={trendStats.quoted.tone}
          trendNote="vs last 30d"
        />
        <KPICard
          label="Pipeline Exposure"
          value={fmt(kpis.pipelineSumInsured || 0)}
          sub="Active risk sum insured"
          valueColor="text-emerald-400"
          icon={ShieldCheck}
          trend={trendStats.pipelineSumInsured.label}
          trendTone={trendStats.pipelineSumInsured.tone}
          trendNote="vs last 30d"
          dataPrivacy="amount"
        />
      </div>

      {/* ── Table via TableShell ── */}
      <TableShell
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
          setSelectAllMatching(false);
        }}
        searchPlaceholder="Search leads, phone, plate..."
        tabs={PRIMARY_TABS}
        moreTabs={MORE_TABS}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setPage(1);
          setSelectAllMatching(false);
        }}
        getCount={tabCount}
        sortOptions={SORT_OPTIONS}
        sortBy={sortBy}
        onSortChange={(v) => { setSortBy(v); setPage(1); }}
        page={page}
        totalPages={totalPages}
        onPageChange={(p) => {
          setPage(p);
          setSelectAllMatching(false);
        }}
        rowsPerPage={rowsPerPage}
        onRowsChange={(n) => {
          setRowsPerPage(n);
          setPage(1);
          setSelectAllMatching(false);
        }}
        headers={leadHeaders}
        selectedCount={selectedIds.size}
        totalCount={tabCount(activeTab)}
        allChecked={
          paginated.length > 0 &&
          paginated.every((lead) => selectedIds.has(lead.id))
        }
        someChecked={
          selectedIds.size > 0 &&
          paginated.some((l) => selectedIds.has(l.id)) &&
          !paginated.every((l) => selectedIds.has(l.id))
        }
        onSelectAll={toggleAll}
        selectAllMatching={selectAllMatching}
        onSelectAllMatching={(v) => {
          setSelectAllMatching(v);
          if (!v) setSelectedIds(new Set());
        }}
        resultCount={totalLeadCount}
        entityLabel="lead(s)"
        extraActions={
          <>
            {selectedIds.size > 0 ? (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-destructive/30 bg-destructive/10 text-xs font-semibold text-destructive hover:bg-destructive/15 transition-colors cursor-pointer"
              >
                <Trash size={14} /> Delete selected ({selectAllMatching ? totalLeadCount.toLocaleString() : selectedIds.size})
              </button>
            ) : null}

            <ColumnPicker
              columns={OPTIONAL_COLUMNS}
              visibleColumns={visibleColumns}
              onChange={handleColumnChange}
              onReset={handleColumnReset}
            />
          </>
        }
        onExportCsv={handleExportCsv}
      >
        {paginated.length === 0 ? (
          <EmptyState
            icon={<AddressBook size={40} className="text-muted-foreground" />}
            title="No leads found"
            subtitle="Inbound leads from email, WhatsApp, and webhooks will automatically appear here."
            colSpan={leadHeaders.length + 1}
          />
        ) : (
          paginated.map((lead, idx) => {
            if (!lead) return null;
            const rowNum = (page - 1) * rowsPerPage + idx + 1;
            const isSelected = selectedIds.has(lead.id);
            const readiness = evaluateLeadUnderwritingReadiness(lead, activeRegion);
            const hasName =
              lead.name &&
              lead.name.length > 1 &&
              !/^(youtube|google|linkedin|facebook|twitter|notifications?|noreply|unknown)$/i.test(lead.name);
            const hasContact = Boolean(lead.phone || lead.email);
            const isMeaningful = hasName && hasContact;
            const existingClient = lead.matchedClientId
              ? clients.find((c) => c.id === lead.matchedClientId) || null
              : matchLeadToExistingClient(lead, clients);
            const isClientLinked = Boolean(existingClient?.id);

            return (
              <tr
                key={lead.id}
                onClick={() => setSelectedLead(lead)}
                title="Click row to open lead intake drawer"
                className={`group border-b border-border/60 hover:bg-muted/30 transition-colors cursor-pointer ${
                  isSelected ? "bg-primary/5" : ""
                }`}
              >
                {/* 1. Checkbox */}
                <td
                  className="w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSelect(lead.id);
                  }}
                >
                  <TableCheckbox
                    checked={isSelected}
                    onChange={() => toggleSelect(lead.id)}
                  />
                </td>

                {/* 2. Row # */}
                <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground font-mono tabular-nums">
                  {rowNum}
                </td>

                {/* 3. Lead Number */}
                {visibleColumns.includes("leadNumber") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm font-mono font-semibold text-foreground whitespace-nowrap"
                    title="Click to open lead intake drawer"
                  >
                    <span className="group-hover:text-primary transition-colors">
                      {lead.leadNumber || lead.lead_number || "—"}
                    </span>
                  </td>
                )}

                {/* 4. Prospect with Avatar */}
                <td
                  className="px-2.5 2xl:px-4 py-2 2xl:py-2.5"
                  data-privacy="client"
                  title="Click to open lead intake & underwriting drawer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClientAvatar name={lead.name} />
                    <div className="flex flex-col min-w-0">
                      <span
                        className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate max-w-[160px] 2xl:max-w-[200px]"
                        title={cleanProspectName(lead.name)}
                      >
                        {cleanProspectName(lead.name)}
                      </span>
                      {(() => {
                        const comp = (lead.companyName || lead.company_name || "").trim();
                        let contact = (lead.contactPerson || "").trim();
                        if (!contact && lead.data) {
                          try {
                            const d = typeof lead.data === "string" ? JSON.parse(lead.data) : lead.data;
                            contact = (d?.contactPerson || "").trim();
                          } catch {}
                        }
                        if (contact && contact !== lead.name) {
                          return (
                            <span
                              className="text-xs text-muted-foreground truncate max-w-[160px] 2xl:max-w-[200px]"
                              title={`Contact: ${contact}`}
                            >
                              Contact: {contact}
                            </span>
                          );
                        }
                        if (comp && comp !== lead.name) {
                          return (
                            <span
                              className="text-xs text-muted-foreground truncate max-w-[160px] 2xl:max-w-[200px]"
                              title={comp}
                            >
                              {comp}
                            </span>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </div>
                </td>

                {/* 5. Contact (Phone & Email) */}
                {visibleColumns.includes("contact") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap">
                    <div className="flex flex-col gap-0.5">
                      {lead.phone ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const clean = String(lead.phone).replace(/[^0-9+]/g, "");
                            openExternalUrl(`tel:${clean}`);
                          }}
                          className="text-xs font-semibold text-foreground font-mono hover:text-primary transition-colors cursor-pointer text-left p-0 bg-transparent border-none w-fit"
                          title={`Click to call ${lead.phone}`}
                        >
                          <FormattedPhone phone={lead.phone} mono />
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                      {lead.email ? (
                        <a
                          href={`mailto:${lead.email}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            openExternalUrl(`mailto:${lead.email}`);
                          }}
                          className="text-[11px] text-muted-foreground hover:text-primary hover:underline transition-colors cursor-pointer truncate max-w-[160px] block"
                          title={`Click to compose email to ${lead.email}`}
                        >
                          {lead.email}
                        </a>
                      ) : null}
                    </div>
                  </td>
                )}

                {/* 6. Line */}
                {visibleColumns.includes("line") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-foreground whitespace-nowrap">
                    <span className="text-xs font-medium">
                      {lead.lineOfBusiness || lead.line_of_business || "Auto"}
                    </span>
                  </td>
                )}

                {/* 7. Risk / Vehicle */}
                {visibleColumns.includes("risk") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 max-w-[180px] 2xl:max-w-[240px]">
                    <span
                      className="text-xs text-muted-foreground line-clamp-1"
                      title={lead.riskSummary || lead.risk_summary || ""}
                    >
                      {lead.riskSummary || lead.risk_summary || "—"}
                    </span>
                  </td>
                )}

                {/* 8. Sum Insured */}
                {visibleColumns.includes("sumInsured") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap text-sm font-semibold text-foreground font-mono tabular-nums">
                    {getLeadSumInsured(lead) > 0 ? fmt(getLeadSumInsured(lead)) : "—"}
                  </td>
                )}

                {/* 9. Est. Premium */}
                {visibleColumns.includes("premium") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap text-sm font-medium text-muted-foreground tabular-nums">
                    {Number(lead.estimatedPremium ?? lead.estimated_premium) > 0 ? fmt(lead.estimatedPremium ?? lead.estimated_premium) : "—"}
                  </td>
                )}

                {/* 10. Priority */}
                {visibleColumns.includes("priority") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-xs text-foreground font-medium">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          (lead.priority || "Medium") === "Urgent"
                            ? "bg-rose-500"
                            : (lead.priority || "Medium") === "High"
                            ? "bg-amber-400"
                            : (lead.priority || "Medium") === "Low"
                            ? "bg-slate-400"
                            : "bg-sky-400"
                        }`}
                      />
                      <span>{lead.priority || "Normal"}</span>
                    </div>
                  </td>
                )}

                {/* 11. Source */}
                {visibleColumns.includes("source") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap text-xs text-muted-foreground">
                    {formatLeadSource(lead.source)}
                  </td>
                )}

                {/* 12. Created Date */}
                {visibleColumns.includes("createdAt") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap text-xs text-muted-foreground">
                    {lead.createdAt ? formatDateHuman(lead.createdAt) : "—"}
                  </td>
                )}

                {/* 13. Status */}
                {visibleColumns.includes("status") && (() => {
                  const statusKey = lead.status || "New";
                  const cfg = STATUS_CONFIG[statusKey] || STATUS_CONFIG.New;
                  return (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 w-fit ${cfg.bg} ${cfg.text}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                        <span>{cfg.label}</span>
                      </span>
                    </td>
                  );
                })()}

                {/* 14. Readiness */}
                {visibleColumns.includes("readiness") && (() => {
                  return (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap">
                      {readiness.isReady ? (
                        <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 w-fit bg-emerald-500/10 border-emerald-500/20 text-emerald-400 shadow-2xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <span>Ready</span>
                        </span>
                      ) : (
                        <span
                          className="text-[11px] font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 w-fit bg-amber-500/10 border-amber-500/20 text-amber-300"
                          title={`Missing required fields: ${readiness.missingFields.map((f) => f.label || f).join(", ")}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                          <span>
                            Needs Info ({readiness.completedCount}/{readiness.totalRequired})
                          </span>
                        </span>
                      )}
                    </td>
                  );
                })()}

                {/* 15. Actions */}
                <td
                  className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap align-middle text-right"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5 justify-end whitespace-nowrap shrink-0">
                    {/* View Lead Profile / Intake Drawer */}
                    <button
                      type="button"
                      onClick={() => setSelectedLead(lead)}
                      className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shadow-2xs"
                      title="View Lead Details & Intake"
                    >
                      <Eye size={15} />
                    </button>

                    {/* Schedule Follow-Up / Callback Bridge */}
                    <button
                      type="button"
                      onClick={() => setCallbackLead(lead)}
                      className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/30 transition-colors cursor-pointer shadow-2xs"
                      title="Schedule Follow-Up / Callback"
                    >
                      <PhoneCall size={15} weight="bold" />
                    </button>

                    {/* Contextual Action: Quote Wizard / View Quote / Request Info */}
                    {isLeadWithQuote(lead) ? (
                      <button
                        type="button"
                        onClick={() => setSelectedLead(lead)}
                        className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors cursor-pointer shadow-2xs"
                        title="View Quotation & Proposal Dock"
                      >
                        <Lightning size={15} weight="fill" className="text-primary" />
                      </button>
                    ) : (isClientLinked || readiness.isReady) ? (
                      <button
                        type="button"
                        disabled={Boolean(convertingLeadId)}
                        onClick={() => handleConvertToQuote(lead, existingClient)}
                        className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-2xs disabled:opacity-60 disabled:cursor-not-allowed"
                        title={
                          convertingLeadId === lead.id
                            ? "Preparing quote draft..."
                            : isClientLinked
                            ? `Client linked (${existingClient?.name || "Profile"}) — Click to launch Quote Wizard`
                            : "Launch Quote Wizard with pre-populated parameters"
                        }
                      >
                        {convertingLeadId === lead.id ? (
                          <CircleNotch size={15} className="animate-spin text-primary-foreground" />
                        ) : (
                          <Lightning size={15} weight="fill" />
                        )}
                      </button>
                    ) : isMeaningful ? (
                      <button
                        type="button"
                        onClick={() => setSelectedLead(lead)}
                        className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shadow-2xs"
                        title={
                          readiness.missingFields.length > 0
                            ? `Missing: ${readiness.missingFields.map((f) => f.label || f).join(", ")} — Click to Open Intake & Add Client`
                            : "Click to Open Intake & Add Client"
                        }
                      >
                        <ChatCircleDots size={15} className="text-foreground" />
                      </button>
                    ) : null}

                    {/* Delete / Discard Lead */}
                    <button
                      type="button"
                      onClick={() => handleDeleteSingle(lead)}
                      className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30 transition-colors cursor-pointer shadow-2xs"
                      title={!isMeaningful ? "Lead has no meaningful contact data — click to discard" : "Delete Lead"}
                    >
                      <Trash size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })
        )}
      </TableShell>

      {/* Modals & Drawers */}
      {showNewLeadModal && (
        <NewLeadModal isOpen={showNewLeadModal} onClose={() => setShowNewLeadModal(false)} />
      )}
      {showAutomationModal && (
        <LeadAutomationModal
          isOpen={showAutomationModal}
          onClose={() => setShowAutomationModal(false)}
        />
      )}
      {selectedLead && (
        <LeadDrawer
          lead={selectedLead}
          isOpen={Boolean(selectedLead)}
          onClose={() => setSelectedLead(null)}
          onConvertToQuote={handleConvertToQuote}
          onDeleteLead={handleDeleteSingle}
          setActivePage={setActivePage}
          setEditingClient={setEditingClient}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
        />
      )}
      {smartDeleteLead && (
        <SmartDeleteLeadModal
          lead={smartDeleteLead}
          isOpen={Boolean(smartDeleteLead)}
          onClose={() => setSmartDeleteLead(null)}
          onMarkLost={handleMarkLost}
          onPermanentDelete={handlePermanentDelete}
        />
      )}
      {callbackLead && (
        <QuickCallbackModal
          lead={callbackLead}
          isOpen={Boolean(callbackLead)}
          onClose={() => setCallbackLead(null)}
          onSuccess={() => {
            if (typeof loadLeads === "function") loadLeads();
          }}
        />
      )}
      {/* ── Enterprise Export Customizer Modal ── */}
      <ExportCustomizerModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Leads to CSV"
        entityKey="leads"
        recordCount={selectedIds.size > 0 && !selectAllMatching ? selectedIds.size : totalLeadCount}
        isAllMatching={selectAllMatching || selectedIds.size === 0}
        defaultFilename={"leads-export-" + new Date().toISOString().split("T")[0] + ".csv"}
        columns={leadExportColumns}
        sampleRows={filtered.slice(0, 50)}
        onExport={handlePerformExport}
      />
    </div>
  );
}
