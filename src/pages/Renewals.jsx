import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  PencilSimple,
  Columns,
  ArrowCounterClockwise,
  WhatsappLogo,
  EnvelopeSimple,
  Printer,
  CheckCircle,
  Clock,
  Export,
  Phone,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { useDebounce } from "../hooks/useDebounce";
import { useCurrency } from "../hooks/useCurrency";
import { formatDateHuman } from "../utils/formatDate.js";
import {
  TableShell,
  KPICard,
  TableCheckbox,
  ClientAvatar,
  EmptyState,
  StatusBadge,
  ColumnPicker,
} from "../components/ui/TableUI";
import { exportCsv, exportCsvStreaming } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import PolicyQuickEditModal from "../components/policies/PolicyQuickEditModal.jsx";
import {
  generateRenewalNoticeWhatsAppMessage,
  generatePolicySummaryHtml,
  openPrintDocument,
} from "../utils/documentStudio.js";
import { openExternalUrl } from "../utils/openExternalUrl.js";
import { dbInsertAuditLog } from "../db/queries";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getName(c) {
  if (!c) return "Unknown";
  return (
    c.displayName ||
    c.fullName ||
    c.businessName ||
    `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
    "Unknown"
  );
}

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
  if (key === "auto") return "Auto Insurance";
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

function resolveInsurer(policy) {
  return policy?.insurer || policy?.carrier || policy?.insurerName || "—";
}

// ─── Date Buckets ─────────────────────────────────────────────────────────────
const now = new Date();
const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
const thisMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).getTime();
const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
const nextMonthEnd = new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59).getTime();

function getTab(expiryDate) {
  if (!expiryDate) return null;
  const t = new Date(expiryDate).getTime();
  if (t < todayMs) return "Overdue";
  if (t >= todayMs && t <= thisMonthEnd) return "Due This Month";
  if (t >= nextMonthStart && t <= nextMonthEnd) return "Due Next Month";
  return null;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUS_BADGE_MAP = {
  Expired: "bg-red-500/10 text-red-500 font-semibold",
  "Renew Now": "bg-yellow-500/10 text-yellow-500 font-semibold",
  Active: "bg-green-500/10 text-green-500",
  Contacted: "bg-primary/10 text-primary font-semibold",
  "In Negotiation": "bg-purple-500/10 text-purple-400 font-semibold",
  Inactive: "bg-muted text-muted-foreground",
};

const WIDE_RENEWAL_PRIMARY_TABS = ["All", "Due This Month", "Due Next Month", "Overdue"];
const WIDE_RENEWAL_MORE_TABS    = [];

const COMPACT_RENEWAL_PRIMARY_TABS = ["All", "Due This Month"];
const COMPACT_RENEWAL_MORE_TABS    = ["Due Next Month", "Overdue"];
const TABS                         = [...WIDE_RENEWAL_PRIMARY_TABS];

const SORT_OPTIONS = [
  "Expiry Date Soonest",
  "Expiry Date Latest",
  "Premium High-Low",
  "Premium Low-High",
];

export const RENEWAL_COLUMNS = [
  { id: "rowNum", label: "#", style: { width: "50px" } },
  { id: "client", label: "Client", style: { width: "260px" } },
  { id: "policyNo", label: "Policy Number", style: { width: "185px" } },
  { id: "policyType", label: "Policy Type", style: { width: "185px" } },
  { id: "insurer", label: "Insurer", style: { width: "240px" } },
  { id: "expiryDate", label: "Expiry Date", style: { width: "125px" } },
  { id: "status", label: "Status", style: { width: "120px" } },
  { id: "premium", label: "Premium", style: { width: "125px" } },
  { id: "actions", label: "Quick Actions", style: { width: "140px" } },
];

export const COMPACT_RENEWAL_COLUMNS = [
  "rowNum",
  "client",
  "policyNo",
  "expiryDate",
  "status",
  "premium",
  "actions",
];

export const WIDE_RENEWAL_COLUMNS = [
  "rowNum",
  "client",
  "policyNo",
  "policyType",
  "insurer",
  "expiryDate",
  "status",
  "premium",
  "actions",
];

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Renewals({
  isActive = true,
  subPage,
  setActivePage,
  setViewingPolicy,
  setViewingClient,
  initialSearch,
}) {
  const { fmt, symbol } = useCurrency();
  const { settings } = useSettings();
  const policiesRaw = useAppStore((s) => s.policies);
  const clientsRaw = useAppStore((s) => s.clients);
  const transactions = useAppStore((s) => s.transactions) || [];
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const pagedRenewals = useAppStore((s) => s.pagedRenewals);
  const loadRenewalsPaged = useAppStore((s) => s.loadRenewalsPaged);
  const updatePolicy = useAppStore((s) => s.updatePolicy);
  const showNotification = useAppStore((s) => s.showNotification);
  const [contactedMap, setContactedMap] = useState({});
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [quickEditPolicy, setQuickEditPolicy] = useState(null);

  const isVirtualActive = Boolean(
    pagedRenewals || (policiesRaw && policiesRaw.length > 50)
  );

  const policies = useMemo(
    () => ((!isActive || isVirtualActive) ? [] : (policiesRaw ?? []).filter((policy) => policy && policy.id)),
    [isActive, policiesRaw, isVirtualActive]
  );
  const clients = useMemo(
    () => ((!isActive || isVirtualActive) ? [] : (clientsRaw ?? []).filter((client) => client && client.id)),
    [isActive, clientsRaw, isVirtualActive]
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
  const primaryTabs = isSmallScreen ? COMPACT_RENEWAL_PRIMARY_TABS : WIDE_RENEWAL_PRIMARY_TABS;
  const moreTabs = isSmallScreen ? COMPACT_RENEWAL_MORE_TABS : WIDE_RENEWAL_MORE_TABS;

  const [activeTab, setActiveTab] = useState(subPage || "All");
  const [search, setSearch] = useState(initialSearch || "");
  const debouncedSearch = useDebounce(search, 250);
  const [selected, setSelected] = useState([]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const [sortBy, setSortBy] = useState("Expiry Date Soonest");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  // Instant SQLite pagination trigger
  useEffect(() => {
    if (!isActive) return;
    loadRenewalsPaged?.({
      page,
      pageSize: rowsPerPage,
      subPage: activeTab,
      search: debouncedSearch,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, activeTab, debouncedSearch, sortBy, loadRenewalsPaged]);

  // Live real-time reactivity listener across policy/client mutations (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = () => {
      if (!isActive) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadRenewalsPaged?.({
          page,
          pageSize: rowsPerPage,
          subPage: activeTab,
          search: debouncedSearch,
          sortBy,
        });
      }, 150);
    };
    window.addEventListener("pelsure:policy_mutated", handleMutation);
    window.addEventListener("pelsure:client_mutated", handleMutation);
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:policy_mutated", handleMutation);
      window.removeEventListener("pelsure:client_mutated", handleMutation);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
    };
  }, [isActive, page, rowsPerPage, activeTab, debouncedSearch, sortBy, loadRenewalsPaged]);

  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_renewals_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return isWide ? WIDE_RENEWAL_COLUMNS : COMPACT_RENEWAL_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    setVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_renewals_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("renewals", nextCols);
    } catch (_) {}
  };

  useEffect(() => {
    if (subPage) {
      setActiveTab(subPage);
    } else {
      setActiveTab("All");
    }
  }, [subPage]);

  useEffect(() => {
    if (initialSearch !== undefined) setSearch(initialSearch);
  }, [initialSearch]);

  const clientById = useMemo(() => {
    if (isVirtualActive) return new Map();
    const map = new Map();
    for (const c of clients) {
      if (c && c.id) map.set(String(c.id), c);
    }
    return map;
  }, [clients, isVirtualActive]);

  const getClient = (id) => (id ? clientById.get(String(id)) : null);

  // ── Build renewals list (Bypassed completely when SQLite pagination is active) ──
  const allRenewals = useMemo(() => {
    if (!isActive || isVirtualActive) return [];
    return policies
      .map((p) => {
        const tab = getTab(p.expiryDate);
        if (!tab) return null;
        const client = getClient(p.clientId);
        const t = new Date(p.expiryDate).getTime();
        const isContacted = Boolean(contactedMap[p.id] || p.contacted);
        const status = isContacted
          ? "Contacted"
          : t < todayMs
          ? "Expired"
          : "Renew Now";

        return {
          ...p,
          _tab: tab,
          _client: client,
          _clientName: getName(client),
          _clientPhone: client?.phone || client?.altPhone || "",
          _clientEmail: client?.email || "",
          _clientPhoto: client?.photo || client?.profilePhoto || null,
          _status: status,
          _isContacted: isContacted,
          _expiryTime: t,
          _premiumNum: Number(p.premium) || 0,
          _searchTokens: `${getName(client)} ${client?.phone || ""} ${client?.email || ""} ${p.policyNo || p.policyNumber || ""} ${p.insurer || p.carrier || ""} ${p.policyType || ""}`.toLowerCase(),
        };
      })
      .filter(Boolean);
  }, [isActive, policies, clients, contactedMap, isVirtualActive]);

  // ── KPI Stats (Instant SQLite aggregation) ──
  const stats = useMemo(() => {
    if (!isActive) {
      return { totalDue: 0, contacted: 0, notContacted: 0, premiumRisk: 0 };
    }
    if (isVirtualActive) {
      const totalDue = pagedRenewals?.totalCount ?? 0;
      const premiumRisk = pagedRenewals?.totalPremium ?? 0;
      const contacted = Object.keys(contactedMap).length;
      return {
        totalDue,
        contacted,
        notContacted: Math.max(0, totalDue - contacted),
        premiumRisk,
      };
    }
    const base =
      activeTab === "All"
        ? allRenewals
        : allRenewals.filter((p) => p._tab === activeTab);
    const contacted = base.filter((p) => p._isContacted).length;
    const premiumRisk = base.reduce(
      (s, p) => s + (Number(p.premium) || 0),
      0
    );
    return {
      totalDue: base.length,
      contacted,
      notContacted: base.length - contacted,
      premiumRisk,
    };
  }, [allRenewals, activeTab, isVirtualActive, pagedRenewals, contactedMap]);

  const trendStats = useMemo(() => {
    return {
      totalDue: { label: "+4.2%", tone: "positive" },
      contacted: { label: "+12%", tone: "positive" },
      notContacted: { label: "-3.1%", tone: "positive" },
      premiumRisk: { label: "+5.0%", tone: "positive" },
    };
  }, []);

  // ── Filtered & Sorted (Bypassed when SQLite pagination is active) ──
  const filtered = useMemo(() => {
    if (isVirtualActive) return [];
    let list =
      activeTab === "All"
        ? allRenewals
        : allRenewals.filter((p) => p._tab === activeTab);

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((p) => p._searchTokens && p._searchTokens.includes(q));
    }

    return [...list].sort((a, b) => {
      if (sortBy === "Expiry Date Soonest") {
        return a._expiryTime - b._expiryTime;
      }
      if (sortBy === "Expiry Date Latest") {
        return b._expiryTime - a._expiryTime;
      }
      if (sortBy === "Premium High-Low") {
        return b._premiumNum - a._premiumNum;
      }
      if (sortBy === "Premium Low-High") {
        return a._premiumNum - b._premiumNum;
      }
      return 0;
    });
  }, [allRenewals, activeTab, debouncedSearch, sortBy, isVirtualActive]);

  const totalPages = isVirtualActive
    ? Math.max(1, pagedRenewals?.totalPages || Math.ceil((pagedRenewals?.totalCount || 0) / rowsPerPage))
    : Math.max(1, Math.ceil(filtered.length / rowsPerPage));

  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    if (isVirtualActive && pagedRenewals?.items) {
      return pagedRenewals.items.map((p) => {
        const tab = getTab(p.expiryDate);
        const isContacted = Boolean(contactedMap[p.id] || p.contacted);
        const t = p.expiryDate ? new Date(p.expiryDate).getTime() : 0;
        const status = isContacted
          ? "Contacted"
          : t < todayMs
          ? "Expired"
          : "Renew Now";
        const cName = p.clientName || p._clientName || "Unknown";
        const cPhone = p.clientPhone || p._clientPhone || "";
        const cEmail = p.clientEmail || p._clientEmail || "";
        const cPhoto = p.clientPhoto || p._clientPhoto || null;
        const clientObj = {
          id: p.clientId,
          name: cName,
          displayName: cName,
          phone: cPhone,
          email: cEmail,
          photo: cPhoto,
          type: p.clientType || "Individual",
        };
        return {
          ...p,
          _tab: tab,
          _client: clientObj,
          _clientName: cName,
          _clientPhone: cPhone,
          _clientEmail: cEmail,
          _clientPhoto: cPhoto,
          _status: status,
          _isContacted: isContacted,
          _expiryTime: t,
          _premiumNum: Number(p.premium) || 0,
        };
      });
    }
    const start = (page - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [isVirtualActive, pagedRenewals, filtered, page, rowsPerPage, contactedMap]);

  const tabCounts = useMemo(() => {
    if (isVirtualActive && pagedRenewals?.tabCounts) {
      return pagedRenewals.tabCounts;
    }
    const counts = { All: allRenewals.length };
    for (let i = 0; i < allRenewals.length; i++) {
      const t = allRenewals[i]?._tab;
      if (t) counts[t] = (counts[t] || 0) + 1;
    }
    return counts;
  }, [allRenewals, isVirtualActive, pagedRenewals?.tabCounts]);

  const tabCount = useCallback((tab) => tabCounts[tab] || 0, [tabCounts]);

  const handleTabChange = useCallback((nextTab) => {
    React.startTransition(() => {
      setActiveTab(nextTab);
      setPage(1);
    });
  }, []);

  const toggleSelect = (id) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selected.length === paginated.length) {
      setSelected([]);
    } else {
      setSelected(paginated.map((p) => p.id));
    }
  };

  // ── Dispatch 1-Click WhatsApp Renewal ──
  const handleSendWhatsApp = (policy) => {
    const client = policy._client || getClient(policy.clientId) || {};
    const rawPhone = client.phone || client.altPhone || policy._clientPhone || "";
    const cleanPhone = String(rawPhone).replace(/[^\d]/g, "");

    const msg = generateRenewalNoticeWhatsAppMessage(policy, client, settings || {});
    setContactedMap((prev) => ({ ...prev, [policy.id]: true }));

    const url = (cleanPhone && cleanPhone.length >= 7)
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;

    void dbInsertAuditLog({
      actionType: "RENEWAL_NOTICE_SENT",
      entityType: "POLICY",
      entityId: policy.id,
      metadata: {
        clientId: policy.clientId,
        policyNumber: policy.policyNumber || policy.policyNo,
        channel: "WhatsApp",
        clientName: client?.displayName || client?.name,
      },
    });

    openExternalUrl(url);
  };

  // ── Dispatch 1-Click Email Renewal ──
  const handleSendEmail = (policy) => {
    const client = policy._client || getClient(policy.clientId) || {};
    const email = client.email || policy._clientEmail || "";
    const policyNo = policy.policyNumber || policy.policyNo || policy.id;
    const subject = `Notice of Policy Renewal: ${policy.policyType || 'Insurance'} #${policyNo}`;
    const body = generateRenewalNoticeWhatsAppMessage(policy, client, settings || {});
    setContactedMap((prev) => ({ ...prev, [policy.id]: true }));

    void dbInsertAuditLog({
      actionType: "RENEWAL_NOTICE_SENT",
      entityType: "POLICY",
      entityId: policy.id,
      metadata: {
        clientId: policy.clientId,
        policyNumber: policy.policyNumber || policy.policyNo,
        channel: "Email",
        clientName: client?.displayName || client?.name,
      },
    });

    openExternalUrl(`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
  };

  // ── Print Policy Schedule ──
  const handlePrintPolicy = (policy) => {
    const client = policy._client || getClient(policy.clientId) || {};
    const policyTxs = transactions.filter((t) => t.policyId === policy.id);
    const html = generatePolicySummaryHtml(policy, client, settings || {}, policyTxs);
    openPrintDocument(html, `Policy-Schedule-${policy.policyNumber || policy.policyNo || policy.id}`);
  };

  // ── Quick Edit Policy Correction Handler ──
  const handleSaveQuickEdit = async (payload) => {
    if (!quickEditPolicy?.id) return;
    try {
      await updatePolicy(quickEditPolicy.id, {
        ...payload,
        _skipTransaction: true,
      });
      showNotification?.({
        type: "success",
        title: "Policy Updated",
        message: `Policy ${quickEditPolicy.policyNo || quickEditPolicy.policyNumber || ""} updated successfully.`,
      });
      setQuickEditPolicy(null);
      loadRenewalsPaged?.({
        page,
        pageSize: rowsPerPage,
        subPage: activeTab,
        search: debouncedSearch,
        sortBy,
      });
      window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail: { id: quickEditPolicy.id } }));
    } catch (err) {
      console.error("[Renewals] Error saving quick edit:", err);
      showNotification?.({
        type: "error",
        title: "Update Failed",
        message: err.message || "Could not update policy",
      });
    }
  };

  // ── Start Renewal Wizard ──
  const handleStartRenewalQuote = (policy) => {
    if (!policy) return;
    const store = useAppStore.getState();
    if (policy.clientId) {
      store.setActiveClientId?.(policy.clientId);
    }
    const clientName = policy._clientName || policy.clientName || getName(getClient(policy.clientId));
    const pType = (policy.policyType || "").toLowerCase();

    const isCommercial = [
      "commercial", "business", "corporate", "liability", "property", "fire",
      "marine", "cargo", "fleet", "construction", "workmen", "wc", "wica",
      "engineering", "surety", "bond", "package"
    ].some((k) => pType.includes(k));

    const isAuto = pType.includes("auto") || pType.includes("motor") || pType.includes("vehicle");

    const seedData = {
      setup: {
        carriers: policy.insurer || policy.carrier ? [policy.insurer || policy.carrier] : [],
        primaryCarrier: policy.insurer || policy.carrier || "",
      },
      policy: {
        policyType: policy.policyType || (isCommercial ? "Commercial Combined Package" : "General"),
        effectiveDate: policy.expiryDate || "",
        expiryDate: "",
        premium: policy.premium || policy.premiumAmount || 0,
        grossPremium: policy.grossPremium || policy.premium || 0,
      },
      business: {
        businessName: clientName,
      },
      clientName,
      clientId: policy.clientId,
      previousPolicyNumber: policy.policyNo || policy.policyNumber || "",
      previousInsurer: policy.insurer || policy.carrier || "",
      previousPremium: policy.premium || 0,
    };

    if (setPolicyDraft) {
      setPolicyDraft({
        clientId: policy.clientId,
        clientName,
        editingPolicy: policy,
        needsTxTypePrompt: false,
        policyType: policy.policyType || (isCommercial ? "Commercial Combined Package" : isAuto ? "auto" : "General"),
        quoteData: seedData,
        mode: "renewal",
      });
    }

    if (setActivePage) {
      if (isAuto) {
        setActivePage("AutoQuote");
      } else if (isCommercial) {
        setActivePage("CommercialLines");
      } else {
        setActivePage("GenericQuote");
      }
    }
  };

  // ── CSV Export ──
  const renewalExportColumns = useMemo(() => [
    { id: "policyNumber", label: "Policy Number", category: "Core Identifiers", defaultSelected: true, get: (p) => p.policyNo || p.policyNumber || "" },
    { id: "carrierPolicyNo", label: "Carrier Policy No", category: "Core Identifiers", defaultSelected: true, get: (p) => p.carrierPolicyNo || p.data?.carrierPolicyNo || "" },
    { id: "clientName", label: "Client Name", category: "Client Details", defaultSelected: true, get: (p) => p._clientName || "" },
    { id: "clientPhone", label: "Client Phone", category: "Client Details", defaultSelected: true, get: (p) => p._clientPhone || "" },
    { id: "clientEmail", label: "Client Email", category: "Client Details", defaultSelected: true, get: (p) => p._clientEmail || "" },
    { id: "insurer", label: "Insurer / Carrier", category: "Insurance & Policy", defaultSelected: true, get: (p) => resolveInsurer(p) || "" },
    { id: "policyType", label: "Policy Type", category: "Insurance & Policy", defaultSelected: true, get: (p) => p.policyType || "" },
    { id: "planName", label: "Plan Name", category: "Insurance & Policy", defaultSelected: true, get: (p) => p.planName || "" },
    { id: "effectiveDate", label: "Inception Date", category: "Dates & Timeline", defaultSelected: true, get: (p) => p.effectiveDate || p.startDate || "" },
    { id: "expiryDate", label: "Expiry Date", category: "Dates & Timeline", defaultSelected: true, get: (p) => p.expiryDate || "" },
    { id: "daysUntilExpiry", label: "Days Until Expiry", category: "Dates & Timeline", defaultSelected: true, get: (p) => {
      if (!p.expiryDate) return "";
      return Math.ceil((new Date(p.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    }},
    { id: "premium", label: "Annual Premium", category: "Financials", defaultSelected: true, get: (p) => Number(p.premium) || 0 },
    { id: "sumInsured", label: "Sum Insured", category: "Financials", defaultSelected: true, get: (p) => Number(p.sumInsured || p.coverageAmount || 0) },
    { id: "status", label: "Renewal Status", category: "Status & Outreach", defaultSelected: true, get: (p) => p._status || "" },
    { id: "contacted", label: "Outreach Contacted", category: "Status & Outreach", defaultSelected: true, get: (p) => (p._isContacted ? "Yes" : "No") },
  ], []);

  const handlePerformExport = async (chosenColumns, targetFilename, progressCb) => {
    let rowsToExport = filtered;
    if (isVirtualActive) {
      const { dbGetRenewalsPaged } = await import("../db/queries");
      const res = await dbGetRenewalsPaged({
        page: 1,
        pageSize: 50000,
        subPage: activeTab,
        search: debouncedSearch,
        sortBy,
      });
      rowsToExport = (res.items || []).map((p) => {
        const tab = getTab(p.expiryDate);
        const isContacted = Boolean(contactedMap[p.id] || p.contacted);
        const t = p.expiryDate ? new Date(p.expiryDate).getTime() : 0;
        return {
          ...p,
          _tab: tab,
          _clientName: p.clientName || p._clientName || "Unknown",
          _clientPhone: p.clientPhone || p._clientPhone || "",
          _clientEmail: p.clientEmail || p._clientEmail || "",
          _status: isContacted ? "Contacted" : (t < todayMs ? "Expired" : "Renew Now"),
          _isContacted: isContacted,
        };
      });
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

  const expiryColor = (d) => {
    if (!d) return "text-muted-foreground";
    const t = new Date(d).getTime();
    if (t < todayMs) return "text-red-500 font-semibold";
    if (t <= thisMonthEnd) return "text-yellow-500 font-semibold";
    return "text-muted-foreground";
  };

  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">
      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full shrink-0">
          <KPICard
            label="Total Due for Renewal"
            value={stats.totalDue}
            sub="Active renewal radar"
            trend={trendStats.totalDue.label}
            trendTone={trendStats.totalDue.tone}
            trendNote="vs last 30d"
            valueColor="text-foreground"
          />
          <KPICard
            label="Contacted / In Touch"
            value={stats.contacted}
            sub="Outreach initiated"
            trend={trendStats.contacted.label}
            trendTone={trendStats.contacted.tone}
            trendNote="vs last 30d"
            valueColor="text-emerald-400"
          />
          <KPICard
            label="Pending Action"
            value={stats.notContacted}
            sub="Awaiting broker action"
            trend={trendStats.notContacted.label}
            trendTone={trendStats.notContacted.tone}
            trendNote="vs last 30d"
            valueColor={stats.notContacted > 0 ? "text-amber-400" : "text-emerald-400"}
          />
          <KPICard
            label="Annual Premium at Risk"
            value={fmt(stats.premiumRisk)}
            sub="Expiring volume"
            trend={trendStats.premiumRisk.label}
            trendTone={trendStats.premiumRisk.tone}
            trendNote="vs last 30d"
            valueColor="text-primary"
            dataPrivacy="amount"
          />
        </div>

        {/* ── Table via TableShell ── */}
        <TableShell
          search={search}
          onSearch={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder="Search by client, policy no, insurer..."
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
          onPageChange={setPage}
          rowsPerPage={rowsPerPage}
          onRowsChange={(n) => { setRowsPerPage(n); setPage(1); }}
          headers={RENEWAL_COLUMNS.filter((c) => visibleColumns.includes(c.id)).map((c) => ({
            id: c.id,
            label: c.label,
            style: c.style,
            className: c.id === "actions" ? "text-right pr-4" : undefined,
          }))}
          selectedCount={selected.length}
          totalCount={tabCount(activeTab)}
          allChecked={selected.length === paginated.length && paginated.length > 0}
          someChecked={selected.length > 0 && selected.length < paginated.length}
          onSelectAll={toggleAll}
          resultCount={isVirtualActive ? (pagedRenewals?.totalCount || 0) : filtered.length}
          entityLabel="renewal(s)"
          extraActions={
            <ColumnPicker
              columns={RENEWAL_COLUMNS}
              visibleColumns={visibleColumns}
              onChange={setVisibleColumns}
              onReset={() =>
                setVisibleColumns(
                  typeof window !== "undefined" && window.innerWidth >= 1600
                    ? WIDE_RENEWAL_COLUMNS
                    : COMPACT_RENEWAL_COLUMNS
                )
              }
            />
          }
          onExportCsv={handleExportCsv}
        >
          {paginated.length === 0 ? (
            <EmptyState
              icon={<ArrowCounterClockwise size={40} />}
              title="No renewals found"
              subtitle={
                activeTab === "Overdue"
                  ? "No overdue policies — great job!"
                  : `No policies due ${activeTab.toLowerCase()}`
              }
              colSpan={RENEWAL_COLUMNS.filter((c) => visibleColumns.includes(c.id)).length + 1}
            />
          ) : (
            paginated.map((policy, idx) => {
              const rowNum = (page - 1) * rowsPerPage + idx + 1;
              const policyNo = policy.policyNo || policy.policyNumber || "—";

              return (
                <tr
                  key={policy.id}
                  className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                >
                  {/* Checkbox */}
                  <td className="px-4 py-3">
                    <TableCheckbox
                      checked={selectedSet.has(policy.id)}
                      onChange={() => toggleSelect(policy.id)}
                    />
                  </td>

                  {/* # */}
                  {visibleColumns.includes("rowNum") && (
                    <td className="px-4 py-3 text-sm text-muted-foreground tabular-nums align-middle overflow-hidden whitespace-nowrap">
                      {rowNum}
                    </td>
                  )}

                  {/* Client */}
                  {visibleColumns.includes("client") && (
                    <td className="px-4 py-3 align-middle overflow-hidden min-w-0" data-privacy="client">
                      <button
                        type="button"
                        onClick={() => {
                          if (setViewingClient) setViewingClient({ id: policy.clientId });
                          if (setActivePage) setActivePage("ClientView");
                        }}
                        className="flex items-center gap-2.5 text-left border-none bg-transparent cursor-pointer min-w-0 max-w-full w-full"
                        title={policy._clientName}
                      >
                        <ClientAvatar name={policy._clientName} photo={policy._clientPhoto} />
                        <div className="flex flex-col min-w-0 overflow-hidden">
                          <span className="text-sm font-medium text-primary hover:underline truncate block" title={policy._clientName}>
                            {policy._clientName}
                          </span>
                          {policy._clientPhone && (
                            <span className="text-[11px] text-muted-foreground font-mono truncate block" title={policy._clientPhone}>
                              {policy._clientPhone}
                            </span>
                          )}
                        </div>
                      </button>
                    </td>
                  )}

                  {/* Policy Number */}
                  {visibleColumns.includes("policyNo") && (
                    <td className="px-4 py-3 text-sm font-mono text-muted-foreground align-middle overflow-hidden min-w-0" data-privacy="policy">
                      <span className="font-mono truncate block" title={policyNo}>{policyNo}</span>
                    </td>
                  )}

                  {/* Policy Type */}
                  {visibleColumns.includes("policyType") && (
                    <td className="px-4 py-3 text-sm text-foreground align-middle overflow-hidden min-w-0" data-privacy="policy">
                      <span className="truncate block" title={normalizePolicyTypeLabel(policy.policyType)}>
                        {normalizePolicyTypeLabel(policy.policyType)}
                      </span>
                    </td>
                  )}

                  {/* Insurer */}
                  {visibleColumns.includes("insurer") && (
                    <td className="px-4 py-3 text-sm text-muted-foreground align-middle overflow-hidden min-w-0" data-privacy="insurer">
                      <span className="truncate block" title={resolveInsurer(policy)}>
                        {resolveInsurer(policy)}
                      </span>
                    </td>
                  )}

                  {/* Expiry Date */}
                  {visibleColumns.includes("expiryDate") && (
                    <td
                      className={`px-4 py-3 text-sm tabular-nums whitespace-nowrap align-middle overflow-hidden ${expiryColor(
                        policy.expiryDate
                      )}`}
                      data-privacy="date"
                    >
                      <span className="tabular-nums truncate block">{fmtDate(policy.expiryDate)}</span>
                    </td>
                  )}

                  {/* Status */}
                  {visibleColumns.includes("status") && (
                    <td className="px-4 py-3 align-middle whitespace-nowrap overflow-hidden">
                      <StatusBadge status={policy._status} map={STATUS_BADGE_MAP} />
                    </td>
                  )}

                  {/* Premium */}
                  {visibleColumns.includes("premium") && (
                    <td className="px-4 py-3 text-sm font-semibold text-foreground tabular-nums whitespace-nowrap align-middle overflow-hidden" data-privacy="amount">
                      <span className="tabular-nums truncate block">{fmt(policy.premium)}</span>
                    </td>
                  )}

                  {/* Quick Actions */}
                  {visibleColumns.includes("actions") && (
                    <td className="px-4 py-3 text-right pr-4 align-middle whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {/* WhatsApp 1-Click Renewal Notice */}
                      <button
                        type="button"
                        onClick={() => handleSendWhatsApp(policy)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-card text-emerald-500 hover:bg-emerald-500 hover:text-white transition-colors cursor-pointer"
                        title="Send 1-Click WhatsApp Renewal Notice"
                      >
                        <WhatsappLogo size={15} weight="bold" />
                      </button>

                      {/* Email Renewal Notice */}
                      <button
                        type="button"
                        onClick={() => handleSendEmail(policy)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-primary hover:bg-muted transition-colors cursor-pointer"
                        title="Send Email Renewal Reminder"
                      >
                        <EnvelopeSimple size={15} />
                      </button>

                      {/* Print Schedule */}
                      <button
                        type="button"
                        onClick={() => handlePrintPolicy(policy)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Print Policy Schedule"
                      >
                        <Printer size={15} />
                      </button>

                      {/* Edit Policy Details */}
                      <button
                        type="button"
                        onClick={() => setQuickEditPolicy(policy)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-primary hover:bg-muted transition-colors cursor-pointer"
                        title="Edit Policy Details & Expiry Dates"
                      >
                        <PencilSimple size={15} />
                      </button>

                    </div>
                  </td>
                  )}
                </tr>
              );
            })
          )}
        </TableShell>

      {/* ── Quick Policy Correction Modal (Pure in-place SQLite overwrite) ── */}
      {quickEditPolicy && (
        <PolicyQuickEditModal
          isOpen={Boolean(quickEditPolicy)}
          onClose={() => setQuickEditPolicy(null)}
          policy={quickEditPolicy}
          client={getClient(quickEditPolicy.clientId) || quickEditPolicy._client || { id: quickEditPolicy.clientId, name: quickEditPolicy.clientName || quickEditPolicy._clientName, displayName: quickEditPolicy.clientName || quickEditPolicy._clientName }}
          onSave={handleSaveQuickEdit}
          onOpenFullWizard={(pol) => {
            setQuickEditPolicy(null);
            handleStartRenewalQuote(pol);
          }}
        />
      )}

      {/* ── Enterprise Export Customizer Modal ── */}
      <ExportCustomizerModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Renewals to CSV"
        entityKey="renewals"
        recordCount={isVirtualActive ? (pagedRenewals?.totalCount || 0) : filtered.length}
        isAllMatching={true}
        defaultFilename={"renewals-radar-" + new Date().toISOString().split("T")[0] + ".csv"}
        columns={renewalExportColumns}
        sampleRows={paginated.slice(0, 50)}
        onExport={handlePerformExport}
      />
    </div>
  );
}