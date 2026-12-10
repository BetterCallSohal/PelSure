import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { Columns, Eye, PencilSimple, Trash, Users, Export, Star, CaretUp, CaretDown, CaretUpDown, EnvelopeSimple } from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useDebounce } from "../hooks/useDebounce";
import { useCurrency } from "../hooks/useCurrency";
import { Card } from "../components/ui/Card";
import {
  TableShell, KPICard, SearchBar, CustomSelect, StatusBadge,
  TableCheckbox, ClientAvatar, EmptyState, FilterTabs, ColumnPicker, Pagination, RowsSelect,
} from "../components/ui/TableUI";
import { exportCsv, exportCsvStreaming, getActiveExportRegionMeta } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import DeleteGuardModal from "../components/ui/DeleteGuardModal.jsx";
import FormattedPhone from "../components/ui/FormattedPhone.jsx";
import { formatPhoneNumber } from "../utils/phoneFormatter";
import { useSettings } from "../context/SettingsContext.jsx";
import { formatDisplayDate, formatDateHuman } from "../utils/formatDate.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getDisplayName(client) {
  if (!client || typeof client !== "object") return "Unknown";
  return (
    client.displayName ||
    client.name ||
    client.fullName ||
    client.firstName ||
    (typeof client.lastName === "string" ? client.lastName.trim() : "") ||
    client.businessName ||
    "Unknown"
  );
}

function normalizeLookupValue(value) {
  return String(value || "").trim().toLowerCase();
}

function inflateClient(client) {
  if (!client || typeof client !== "object") return client;

  let extra = {};
  if (typeof client.data === "string" && client.data.trim()) {
    try {
      extra = JSON.parse(client.data);
    } catch {
      extra = {};
    }
  }

  const merged = { ...extra, ...client };
  const displayName = getDisplayName(merged);
  const isComm = Boolean(
    merged.businessName ||
    merged.companyName ||
    merged.registrationNumber ||
    merged.ssmNumber ||
    merged.taxId ||
    String(merged.type || "").toLowerCase().includes("corp") ||
    String(merged.clientType || "").toLowerCase().includes("corp") ||
    String(merged.clientType || "").toLowerCase().includes("commercial")
  );

  return {
    ...merged,
    id:
      merged.id ||
      merged.clientId ||
      null,
    displayName,
    fullName: merged.fullName || displayName,
    name: merged.name || displayName,
    isVip: Boolean(merged.isVip ?? merged.vip ?? false),
    vip: Boolean(merged.isVip ?? merged.vip ?? false),
    phone: merged.phone || merged.mobile || merged.altPhone || "",
    email: merged.email || "",
    city: merged.city || "",
    state: merged.state || merged.stateProvince || "",
    preferredInsurer: merged.preferredInsurer || merged.preferredCarrier || extra.preferredInsurer || extra.preferredCarrier || "",
    currentInsurer: merged.currentInsurer || extra.currentInsurer || "",
    latestInsurer: merged.latestInsurer || "",
    insurer: merged.latestInsurer || merged.preferredInsurer || merged.preferredCarrier || extra.preferredInsurer || extra.preferredCarrier || "",
    clientType: merged.clientType || merged.type || merged.lineOfBusiness || (isComm ? "Commercial" : "Personal"),
    policyType:
      merged.policyType ||
      merged.clientType ||
      merged.type ||
      merged.lineOfBusiness ||
      (isComm ? "Commercial" : "Personal"),
    status: merged.status || "Active",
    notes: merged.notes || merged.internalNotes || merged.underwritingNotes || "",
    internalNotes: merged.internalNotes || merged.notes || "",
    premium:
      merged.premium ??
      merged.premiumAmount ??
      0,
    createdAt: merged.createdAt || null,
    _createdTime: merged.createdAt ? new Date(merged.createdAt).getTime() || 0 : 0,
    _sortName: (displayName || "").toLowerCase(),
    _clientNo: String(merged.clientNumber || merged.clientNo || merged.client_number || ""),
  };
}

function getName(c) {
  return getDisplayName(c);
}

function getClientTypeLabel(clientType) {
  const value = String(clientType || "").trim().toLowerCase();
  if (!value) return "Personal Lines";

  if (
    value.includes("commercial") ||
    value.includes("business") ||
    value.includes("corporate") ||
    value.includes("company") ||
    value.includes("enterprise") ||
    value.includes("workers") ||
    value.includes("wc") ||
    value.includes("wica") ||
    value.includes("marine") ||
    value.includes("cargo") ||
    value.includes("freight") ||
    value.includes("transit") ||
    value.includes("trade") ||
    value.includes("surety") ||
    value.includes("bond") ||
    value.includes("group") ||
    value.includes("fleet") ||
    value.includes("lorry") ||
    value.includes("truck") ||
    value.includes("haulage") ||
    value.includes("contractor") ||
    value.includes("engineering") ||
    value.includes("machinery") ||
    value.includes("industrial") ||
    value.includes("burglary") ||
    value.includes("dwelling") ||
    value.includes("fire") ||
    value.includes("cyber") ||
    value.includes("keyman")
  ) {
    return "Commercial Lines";
  }

  if (
    value.includes("personal") ||
    value.includes("individual") ||
    value.includes("motor") ||
    value.includes("vehicle") ||
    value.includes("car") ||
    value.includes("motorcycle") ||
    value.includes("bike") ||
    value.includes("scooter") ||
    value.includes("auto") ||
    value.includes("personal accident") ||
    value === "pa" ||
    value.includes("medical") ||
    value.includes("mediclaim") ||
    value.includes("health") ||
    value.includes("hospitalization") ||
    value.includes("travel") ||
    value.includes("life") ||
    value.includes("term") ||
    value.includes("endowment") ||
    value.includes("home") ||
    value.includes("houseowner") ||
    value.includes("householder") ||
    value.includes("renter") ||
    value.includes("tenant") ||
    value.includes("pet") ||
    value.includes("gadget") ||
    value.includes("retail") ||
    value.includes("consumer")
  ) {
    return "Personal Lines";
  }

  return "Personal Lines";
}

function resolveClientClassification(client, latestPolicy) {
  if (!client) return "Personal Lines";

  // 1. Explicit Client Type
  const explicitType = String(client.clientType || client.type || "").trim().toLowerCase();
  if (explicitType) {
    if (explicitType.includes("personal") || explicitType.includes("individual") || explicitType.includes("retail")) {
      return "Personal Lines";
    }
    if (explicitType.includes("commercial") || explicitType.includes("corporate") || explicitType.includes("business") || explicitType.includes("company") || explicitType.includes("enterprise") || explicitType.includes("sme")) {
      return "Commercial Lines";
    }
  }

  // 2. Policy & Line of Business candidates
  const candidates = [
    latestPolicy?.policyType,
    latestPolicy?.lineType,
    client.lineOfBusiness,
    client.policyType,
    client.industry,
    client.businessType,
  ];

  for (const c of candidates) {
    if (c) {
      const label = getClientTypeLabel(c);
      if (label) return label;
    }
  }

  // 3. Strong structural indicators (business name or registration)
  if (client.businessName || client.ssmNumber || client.taxId || client.registrationNumber) {
    return "Commercial Lines";
  }

  return "Personal Lines";
}

function resolveClientInsurer(client, latestPolicy) {
  if (!client) return "—";

  // 1. Active / bound policy carrier from actual bound policy
  if (latestPolicy?.carrier && String(latestPolicy.carrier).trim() && latestPolicy.carrier !== "—") {
    return String(latestPolicy.carrier).trim();
  }
  if (latestPolicy?.insurer && String(latestPolicy.insurer).trim() && latestPolicy.insurer !== "—") {
    return String(latestPolicy.insurer).trim();
  }

  // 2. Migration-provided latestInsurer from historical policies
  if (client.latestInsurer && String(client.latestInsurer).trim() && client.latestInsurer !== "—") {
    return String(client.latestInsurer).trim();
  }

  // Preferred insurer on client profile is strictly an internal reference note/preference.
  // It must never masquerade as an active bound policy insurer in the client list.
  return "—";
}

function toValidDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}


function getTrend(currentValue, previousValue) {
  if (previousValue === 0) {
    if (currentValue === 0) return { label: "0%", tone: "neutral" };
    return { label: "+100%", tone: "positive" };
  }

  const change = ((currentValue - previousValue) / previousValue) * 100;
  return {
    label: `${change >= 0 ? "+" : ""}${Math.abs(change).toFixed(Math.abs(change) >= 10 ? 0 : 1)}%`,
    tone: change >= 0 ? "positive" : "negative",
  };
}

// ─── Constants ────────────────────────────────────────────────────────────────
const WIDE_PRIMARY_TABS = ["All", "Active", "VIP"];
const WIDE_MORE_TABS = ["Pending", "Lapsed", "Cancelled", "Archived"];

const COMPACT_PRIMARY_TABS = ["All"];
const COMPACT_MORE_TABS = ["Active", "VIP", "Pending", "Lapsed", "Cancelled", "Archived"];

const STATUS_STYLES = {
  Active:       { background: "rgba(34,197,94,0.12)",   color: "#22c55e"                    },
  VIP:          { background: "rgba(245,158,11,0.15)",  color: "#f59e0b"                    },
  Pending:      { background: "rgba(234,179,8,0.12)",   color: "#eab308"                    },
  Lapsed:       { background: "rgba(239,68,68,0.12)",   color: "#ef4444"                    },
  Cancelled:    { background: "rgba(239,68,68,0.12)",   color: "#f87171"                    },
  Archived:     { background: "var(--muted)",           color: "var(--muted-foreground)"    },
  "In Process": { background: "rgba(59,130,246,0.12)",  color: "#60a5fa"                    },
  Done:         { background: "rgba(34,197,94,0.12)",   color: "#22c55e"                    },
};

const SORT_OPTIONS = [
  "Client No. (Ascending)",
  "Client No. (Descending)",
  "Newest First",
  "Oldest First",
  "Name A-Z",
  "Name Z-A",
  "Premium (High to Low)",
  "Premium (Low to High)",
];

const CLIENT_TYPE_OPTIONS = ["All Types", "Personal Lines", "Commercial Lines"];

const OPTIONAL_COLUMNS = [
  { id: "clientNumber", label: "Client No." },
  { id: "phone", label: "Phone Number" },
  { id: "email", label: "Email Address" },
  { id: "insurer", label: "Insurer" },
  { id: "clientType", label: "Client Type" },
  { id: "status", label: "Status" },
  { id: "premium", label: "Premium" },
];

export const COMPACT_CLIENT_COLUMNS = ["clientNumber", "phone", "clientType", "status"];
export const WIDE_CLIENT_COLUMNS = ["clientNumber", "phone", "email", "clientType", "insurer", "premium", "status"];
const DEFAULT_COLUMNS = COMPACT_CLIENT_COLUMNS;

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Clients({
  isActive = true,
  setActivePage,
  setEditingClient,
  setViewingClient,
  setSelectedClient,
  setClientBreadcrumbSource,
}) {
  const { fmt } = useCurrency();
  const { settings, regionPreset } = useSettings();
  const regionMeta = useMemo(() => getActiveExportRegionMeta(settings, regionPreset), [settings, regionPreset]);
  const taxLabel = regionMeta.taxLabel;
  const clients = useAppStore((s) => s.clients);
  const loadClients = useAppStore((s) => s.loadClients);
  const loadPolicies = useAppStore((s) => s.loadPolicies);
  const clientKPIs = useAppStore((s) => s.clientKPIs);
  const policyKPIs = useAppStore((s) => s.policyKPIs);
  const refreshClientKPIs = useAppStore((s) => s.refreshClientKPIs);
  const refreshPolicyKPIs = useAppStore((s) => s.refreshPolicyKPIs);
  const pagedClients = useAppStore((s) => s.pagedClients);
  const loadClientsPaged = useAppStore((s) => s.loadClientsPaged);
  const deleteClient   = useAppStore((s) => s.deleteClient);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const setActiveClientId = useAppStore((s) => s.setActiveClientId);
  const setEditingClientStore = useAppStore((s) => s.setEditingClient);
  const storePolicies = useAppStore((s) => s.policies);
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

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [clientForGuard, setClientForGuard] = useState(null);
  const rawVisibleColumns = useAppStore((s) => s.tableColumns?.clients);
  const visibleColumns = useMemo(() => {
    const isSmall = windowWidth < 1600;
    const defaultCols = isSmall ? COMPACT_CLIENT_COLUMNS : WIDE_CLIENT_COLUMNS;
    let cols = Array.isArray(rawVisibleColumns) && rawVisibleColumns.length > 0 ? rawVisibleColumns : defaultCols;
    // On small screens / laptops, purge legacy bloated default columns to prevent horizontal scrollbar
    if (isSmall && cols.includes("email") && cols.includes("insurer")) {
      return COMPACT_CLIENT_COLUMNS;
    }
    return cols;
  }, [rawVisibleColumns, windowWidth]);
  const setTableColumns = useAppStore((s) => s.setTableColumns);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Self-heal store if legacy bloat detected on small screen
  useEffect(() => {
    if (windowWidth < 1600) {
      if (Array.isArray(rawVisibleColumns) && rawVisibleColumns.includes("email") && rawVisibleColumns.includes("insurer")) {
        setTableColumns("clients", COMPACT_CLIENT_COLUMNS);
      }
    }
  }, [rawVisibleColumns, setTableColumns, windowWidth]);

  const handleColumnChange = (cols) => setTableColumns("clients", cols);
  const handleColumnReset = () => {
    const isSmall = (typeof window !== "undefined" ? window.innerWidth : 1920) < 1600;
    setTableColumns("clients", isSmall ? COMPACT_CLIENT_COLUMNS : WIDE_CLIENT_COLUMNS);
  };

  useEffect(() => {
    if (!isActive) return;
    refreshClientKPIs?.();
  }, [isActive, refreshClientKPIs]);

  const isVirtualActive = Boolean(pagedClients || (clients && clients.length > 50));

  const hydratedClients = useMemo(
    () => {
      if (isVirtualActive) return [];
      return (Array.isArray(clients) ? clients.filter(Boolean).map(inflateClient) : []);
    },
    [clients, isVirtualActive]
  );
  const policies = useMemo(
    () => (isVirtualActive ? [] : (Array.isArray(storePolicies) ? storePolicies.filter(Boolean) : [])),
    [storePolicies, isVirtualActive]
  );

  const [activeTab,   setActiveTab]   = useState("All");
  const [typeFilter,  setTypeFilter]  = useState("All Types");
  const [search,      setSearch]      = useState("");
  const debouncedSearch = useDebounce(search, 250);

  const [sortBy,      setSortBy]      = useState("Newest First");
  const comparisonDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date;
  }, []);

  // Pre-sort policies once upfront (Newest First) so [0] is always the latest policy
  const sortedPolicies = useMemo(() => {
    if (isVirtualActive) return [];
    return [...policies].sort((a, b) => {
      const bTime = new Date(b.createdAt || b.effectiveDate || b.startDate || 0).getTime() || 0;
      const aTime = new Date(a.createdAt || a.effectiveDate || a.startDate || 0).getTime() || 0;
      return bTime - aTime;
    });
  }, [policies, isVirtualActive]);

  // O(1) Policy Index Map by Client ID and Name
  const { policiesByClientId, policiesByClientName, latestPolicyByClientId } = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    const latestMap = new Map();
    if (isVirtualActive) return { policiesByClientId: byId, policiesByClientName: byName, latestPolicyByClientId: latestMap };

    for (const p of sortedPolicies) {
      if (!p) continue;
      const cleanId = String(p.clientId || "").trim();
      if (cleanId) {
        if (!byId.has(cleanId)) {
          byId.set(cleanId, []);
          latestMap.set(cleanId, p); // First one encountered is newest!
        }
        byId.get(cleanId).push(p);
      }
      const pName = String(p.clientName || "").trim().toLowerCase();
      if (pName) {
        if (!byName.has(pName)) byName.set(pName, []);
        byName.get(pName).push(p);
      }
    }
    return { policiesByClientId: byId, policiesByClientName: byName, latestPolicyByClientId: latestMap };
  }, [sortedPolicies, isVirtualActive]);

  const clientByIdMap = useMemo(() => {
    const map = new Map();
    if (isVirtualActive) return map;
    for (const c of hydratedClients) {
      if (c?.id) map.set(String(c.id), c);
    }
    return map;
  }, [hydratedClients, isVirtualActive]);

  const getClientPolicies = (clientId, clientObj = null) => {
    const cleanId = String(clientId || clientObj?.id || "").trim();
    const cleanName = String(clientObj?.name || clientObj?.fullName || "").trim().toLowerCase();
    return policiesByClientId.get(cleanId) || (cleanName ? policiesByClientName.get(cleanName) : null) || [];
  };

  const getLatestClientPolicy = (clientOrId) => {
    if (!clientOrId) return null;
    const clientObj = typeof clientOrId === "object" ? clientOrId : null;
    const cleanId = clientObj ? String(clientObj.id || "").trim() : String(clientOrId || "").trim();
    const found = latestPolicyByClientId.get(cleanId);
    if (found) return found;
    if (clientObj) {
      const cleanName = String(clientObj.name || clientObj.fullName || "").trim().toLowerCase();
      if (cleanName && policiesByClientName.has(cleanName)) {
        return policiesByClientName.get(cleanName)[0] || null;
      }
      if (clientObj.latestInsurer || clientObj.latestPolicyType || clientObj.latestPolicyStatus) {
        return {
          status: clientObj.latestPolicyStatus || clientObj.status || "Active",
          insurer: clientObj.latestInsurer || null,
          carrier: clientObj.latestInsurer || null,
          policyType: clientObj.latestPolicyType,
          premium: clientObj.totalPremium || clientObj.premium || 0,
        };
      }
    }
    return null;
  };

  // O(1) Pre-aggregated Client Financials: Single pass over policies + clients
  const clientFinancials = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const compMs = comparisonDate.getTime();

    const currentPremMap = new Map();
    const currentNamePremMap = new Map();
    const prevPremMap = new Map();
    const prevNamePremMap = new Map();

    if (isVirtualActive) {
      return {
        currentPremMap,
        currentNamePremMap,
        prevPremMap,
        prevNamePremMap,
        totalCurrentPrem: clientKPIs?.totalPremium ?? 0,
        totalPrevPrem: 0,
      };
    }

    let totalCurrentPrem = 0;
    let totalPrevPrem = 0;

    for (const p of policies) {
      if (!p) continue;
      const status = String(p.status || "").toLowerCase();
      const isInactive = status === "cancelled" || status === "lapsed" || status === "expired" || status === "archived";
      if (isInactive) continue;

      const prem = Number(p.premium ?? p.annualPremium ?? p.premiumAmount ?? 0);
      if (!Number.isFinite(prem) || prem === 0) continue;

      const dateRaw = p.createdAt || p.effectiveDate || p.startDate;
      const dateMs = dateRaw ? new Date(dateRaw).getTime() : 0;
      const isDateValid = !dateMs || !Number.isNaN(dateMs);

      const isCurrentEligible = !isDateValid || !dateMs || dateMs <= nowMs;
      const isPrevEligible = !isDateValid || !dateMs || dateMs <= compMs;

      const cId = p.clientId ? String(p.clientId).trim() : null;
      const cName = p.clientName ? String(p.clientName).trim().toLowerCase() : null;

      if (isCurrentEligible) {
        totalCurrentPrem += prem;
        if (cId) currentPremMap.set(cId, (currentPremMap.get(cId) || 0) + prem);
        if (cName) currentNamePremMap.set(cName, (currentNamePremMap.get(cName) || 0) + prem);
      }

      if (isPrevEligible) {
        totalPrevPrem += prem;
        if (cId) prevPremMap.set(cId, (prevPremMap.get(cId) || 0) + prem);
        if (cName) prevNamePremMap.set(cName, (prevNamePremMap.get(cName) || 0) + prem);
      }
    }

    // Include fallback for clients with client.totalPremium or client.premium who don't have separate policy rows
    for (const c of hydratedClients) {
      if (!c) continue;
      const cId = String(c.id || "").trim();
      const cName = String(c.name || c.fullName || "").trim().toLowerCase();

      const hasDirectCurrent = (cId && currentPremMap.has(cId)) || (cName && currentNamePremMap.has(cName));
      if (!hasDirectCurrent && (c.totalPremium !== undefined || c.premium !== undefined)) {
        const fallbackPrem = Number(c.totalPremium ?? c.premium) || 0;
        if (fallbackPrem > 0) {
          totalCurrentPrem += fallbackPrem;
          if (cId) currentPremMap.set(cId, fallbackPrem);
          if (cName) currentNamePremMap.set(cName, fallbackPrem);

          const cDateRaw = c.createdAt;
          const cDateMs = cDateRaw ? new Date(cDateRaw).getTime() : 0;
          if (!cDateMs || cDateMs <= compMs) {
            totalPrevPrem += fallbackPrem;
            if (cId) prevPremMap.set(cId, fallbackPrem);
            if (cName) prevNamePremMap.set(cName, fallbackPrem);
          }
        }
      }
    }

    return {
      currentPremMap,
      currentNamePremMap,
      prevPremMap,
      prevNamePremMap,
      totalCurrentPrem,
      totalPrevPrem,
    };
  }, [policies, hydratedClients, comparisonDate]);

  const getClientPremium = (client) => {
    if (!client) return 0;
    const cId = String(client.id || "").trim();
    if (cId && clientFinancials.currentPremMap.has(cId)) {
      return clientFinancials.currentPremMap.get(cId);
    }
    const cName = String(client.name || client.fullName || "").trim().toLowerCase();
    if (cName && clientFinancials.currentNamePremMap.has(cName)) {
      return clientFinancials.currentNamePremMap.get(cName);
    }
    return Number(client.totalPremium ?? client.premium) || 0;
  };

  // ── Stats (Synchronous Real-Time Live Ground-Truth in O(N)) ──
  const { total, personal, commercial, premium, premiumSub, tabCounts } = useMemo(() => {
    let personalCount = 0;
    let commercialCount = 0;
    const counts = {
      All: hydratedClients.length,
      Active: 0,
      VIP: 0,
      Pending: 0,
      Lapsed: 0,
      Cancelled: 0,
      Archived: 0,
    };

    for (const client of hydratedClients) {
      if (!client) continue;
      const latestPolicy = getLatestClientPolicy(client);
      const classification = resolveClientClassification(client, latestPolicy);
      if (classification === "Commercial Lines") {
        commercialCount++;
      } else {
        personalCount++;
      }

      if (client.isVip || client.vip) {
        counts.VIP++;
      }
      let pStatus = latestPolicy?.status;
      if (String(pStatus).toLowerCase() === "active" && latestPolicy?.expiryDate && new Date(latestPolicy.expiryDate).getTime() < Date.now()) {
        pStatus = "Lapsed";
      }
      const effectiveStatus = (client.status === "Archived" || client.status === "Cancelled")
        ? client.status
        : (pStatus || client.status || "Active");
      if (counts[effectiveStatus] !== undefined) {
        counts[effectiveStatus]++;
      }
    }

    const kpiTotal = clientKPIs?.total ?? hydratedClients.length;
    const kpiPersonal = clientKPIs?.personal ?? personalCount;
    const kpiCommercial = clientKPIs?.commercial ?? commercialCount;

    let kpiPremium = 0;
    let kpiPremiumSub = "Gross active book";
    if (activeTab === "All") {
      kpiPremium = clientKPIs?.totalBookPremium ?? policyKPIs?.totalBookPremium ?? 0;
      kpiPremiumSub = "Total client book";
    } else if (activeTab === "Lapsed") {
      kpiPremium = clientKPIs?.lapsedPremium ?? policyKPIs?.lapsedPremium ?? 0;
      kpiPremiumSub = "Lapsed client book";
    } else if (activeTab === "Active") {
      kpiPremium = clientKPIs?.totalPremium ?? policyKPIs?.totalPremium ?? clientFinancials.totalCurrentPrem;
      kpiPremiumSub = "Gross active book";
    } else {
      kpiPremium = policyKPIs?.tabPremiums?.[activeTab] ?? (clientKPIs?.totalPremium ?? clientFinancials.totalCurrentPrem);
      kpiPremiumSub = `${activeTab} client book`;
    }

    return {
      total: kpiTotal,
      personal: kpiPersonal,
      commercial: kpiCommercial,
      premium: kpiPremium,
      premiumSub: kpiPremiumSub,
      tabCounts: clientKPIs?.tabCounts || counts,
    };
  }, [hydratedClients, latestPolicyByClientId, policiesByClientName, clientFinancials.totalCurrentPrem, clientKPIs, policyKPIs, activeTab]);

  const tabCount = (tab) => {
    if (clientKPIs) {
      if (tab === "All") return clientKPIs.total;
      if (tab === "Active") return clientKPIs.active;
      if (tab === "VIP") return clientKPIs.vip;
      if (tab === "Pending") return clientKPIs.pending;
      if (tab === "Lapsed") return clientKPIs.lapsed;
      if (tab === "Cancelled") return clientKPIs.cancelled;
      if (tab === "Archived") return clientKPIs.archived;
    }
    if (tabCounts?.[tab] !== undefined) {
      return tabCounts[tab];
    }
    if (tab === "All") return hydratedClients.length;
    return 0;
  };

  const handleTabChange = useCallback((nextTab) => {
    React.startTransition(() => {
      setActiveTab(nextTab);
      setPage(1);
      setSelectAllMatching(false);
    });
  }, []);

  const trendStats = useMemo(() => {
    if (clientKPIs?.trends) {
      return clientKPIs.trends;
    }
    if (isVirtualActive) {
      return {
        total: { label: "+0%", tone: "neutral" },
        personal: { label: "+0%", tone: "neutral" },
        commercial: { label: "+0%", tone: "neutral" },
        premium: { label: "+0%", tone: "neutral" },
      };
    }

    const compMs = comparisonDate.getTime();

    let currentPersonal = 0;
    let previousPersonal = 0;
    let currentCommercial = 0;
    let previousCommercial = 0;
    let previousTotal = 0;

    for (const client of hydratedClients) {
      if (!client) continue;
      const cDateRaw = client.createdAt;
      const cDateMs = cDateRaw ? new Date(cDateRaw).getTime() : 0;
      const isPast = !cDateMs || cDateMs <= compMs;

      if (isPast) previousTotal++;

      const latestPolicy = getLatestClientPolicy(client);
      const isComm = resolveClientClassification(client, latestPolicy) === "Commercial Lines";
      if (isComm) {
        currentCommercial++;
        if (isPast) previousCommercial++;
      } else {
        currentPersonal++;
        if (isPast) previousPersonal++;
      }
    }

    return {
      total: getTrend(hydratedClients.length, previousTotal),
      personal: getTrend(currentPersonal, previousPersonal),
      commercial: getTrend(currentCommercial, previousCommercial),
      premium: getTrend(clientFinancials.totalCurrentPrem, clientFinancials.totalPrevPrem),
    };
  }, [isVirtualActive, hydratedClients, latestPolicyByClientId, policiesByClientName, comparisonDate, clientFinancials.totalCurrentPrem, clientFinancials.totalPrevPrem, clientKPIs]);

  // ── Filter + Sort ──
  const filtered = useMemo(() => {
    if (isVirtualActive) return [];

    let list = [...hydratedClients].filter(Boolean);

    if (activeTab === "VIP") {
      list = list.filter((c) => Boolean(c.isVip || c.vip));
    } else if (activeTab !== "All") {
      list = list.filter((c) => {
        const pol = getLatestClientPolicy(c);
        let pStatus = pol?.status;
        if (String(pStatus).toLowerCase() === "active" && pol?.expiryDate && new Date(pol.expiryDate).getTime() < Date.now()) {
          pStatus = "Lapsed";
        }
        const effective = (c.status === "Archived" || c.status === "Cancelled")
          ? c.status
          : (c.status === "Lapsed" ? "Lapsed" : (pStatus || c.status || "Active"));
        return effective === activeTab;
      });
    }

    if (typeFilter === "Personal Lines") {
      list = list.filter((c) => {
        const latestPolicy = getLatestClientPolicy(c);
        return resolveClientClassification(c, latestPolicy) === "Personal Lines";
      });
    } else if (typeFilter === "Commercial Lines") {
      list = list.filter((c) => {
        const latestPolicy = getLatestClientPolicy(c);
        return resolveClientClassification(c, latestPolicy) === "Commercial Lines";
      });
    }

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((c) => {
        if (q === "vip" && (c.isVip || c.vip)) return true;
        const directMatch = [c.fullName, c.name, c.displayName, c.firstName, c.lastName, c.phone, formatPhoneNumber(c.phone), c.email, c.city, c.insurer, c.clientNumber, c.clientNo]
          .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
        if (directMatch) return true;

        // Check linked household relationships with O(1) targetClient lookup
        const rels = Array.isArray(c.relationships) ? c.relationships : (Array.isArray(c.data?.relationships) ? c.data.relationships : []);
        for (const rel of rels) {
          if (rel?.notes && String(rel.notes).toLowerCase().includes(q)) return true;
          if (rel?.relationshipType && String(rel.relationshipType).toLowerCase().includes(q)) return true;
          const targetId = String(rel?.relatedClientId || rel?.clientId);
          const targetClient = clientByIdMap.get(targetId);
          if (targetClient && (targetClient.name || targetClient.displayName || "").toLowerCase().includes(q)) {
            return true;
          }
        }
        return false;
      });
    }

    if (sortBy === "Client No. (Ascending)") {
      list.sort((a, b) => {
        const aNum = a._clientNo || "";
        const bNum = b._clientNo || "";
        if (!aNum && !bNum) return 0;
        if (!aNum) return 1;
        if (!bNum) return -1;
        return aNum < bNum ? -1 : aNum > bNum ? 1 : 0;
      });
    } else if (sortBy === "Client No. (Descending)") {
      list.sort((a, b) => {
        const aNum = a._clientNo || "";
        const bNum = b._clientNo || "";
        if (!aNum && !bNum) return 0;
        if (!aNum) return 1;
        if (!bNum) return -1;
        return bNum < aNum ? -1 : bNum > aNum ? 1 : 0;
      });
    } else if (sortBy === "Newest First") {
      list.sort((a, b) => b._createdTime - a._createdTime);
    } else if (sortBy === "Oldest First") {
      list.sort((a, b) => a._createdTime - b._createdTime);
    } else if (sortBy === "Name A-Z") {
      list.sort((a, b) => (a._sortName < b._sortName ? -1 : a._sortName > b._sortName ? 1 : 0));
    } else if (sortBy === "Name Z-A") {
      list.sort((a, b) => (b._sortName < a._sortName ? -1 : b._sortName > a._sortName ? 1 : 0));
    } else if (sortBy === "Premium (High to Low)") {
      list.sort((a, b) => {
        const aPrem = getClientPremium(a);
        const bPrem = getClientPremium(b);
        return bPrem - aPrem;
      });
    } else if (sortBy === "Premium (Low to High)") {
      list.sort((a, b) => {
        const aPrem = getClientPremium(a);
        const bPrem = getClientPremium(b);
        return aPrem - bPrem;
      });
    }

    return list;
  }, [hydratedClients, activeTab, typeFilter, latestPolicyByClientId, policiesByClientName, debouncedSearch, sortBy, clientByIdMap, clientFinancials]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  useEffect(() => {
    if (!isActive) return;
    loadClientsPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: activeTab,
      clientType: typeFilter,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, typeFilter, sortBy, loadClientsPaged]);

  // Live real-time reactivity listener across windows/modals (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = (e) => {
      if (!isActive) return;
      const detail = e?.detail;
      const isClient = !detail || detail.entity === "client" || detail.entityType === "client" || detail.entityType === "bulk-client" || e.type === "pelsure:client_mutated";
      if (isClient) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          refreshClientKPIs?.();
          loadClientsPaged?.({
            page,
            pageSize: rowsPerPage,
            search: debouncedSearch,
            status: activeTab,
            clientType: typeFilter,
            sortBy,
          });
        }, 150);
      }
    };
    window.addEventListener("pelsure:client_mutated", handleMutation);
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:client_mutated", handleMutation);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
    };
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, typeFilter, sortBy, loadClientsPaged, refreshClientKPIs]);

  const totalPages = isVirtualActive && pagedClients?.totalCount
    ? Math.max(1, pagedClients?.totalPages || Math.ceil(pagedClients.totalCount / rowsPerPage))
    : Math.max(1, Math.ceil(filtered.length / rowsPerPage));

  // Auto-clamp page if items deleted on current page
  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const totalClientCount = isVirtualActive && pagedClients?.totalCount != null && pagedClients.totalCount > 0
    ? pagedClients.totalCount
    : (tabCount(activeTab) || filtered.length);

  const paginated = useMemo(() => {
    if (isVirtualActive && pagedClients?.items) {
      return pagedClients.items.map(inflateClient);
    }
    const start = (page - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [isVirtualActive, pagedClients, filtered, page, rowsPerPage]);

  // ── Helpers ──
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

  const toggleAll = () =>
    setSelectedIds((prev) => {
      const pageIds = paginated.map((c) => c?.id).filter(Boolean);
      const pageSelected = pageIds.length > 0 && pageIds.every((id) => prev.has(id));
      if (pageSelected) {
        setSelectAllMatching(false);
        return new Set();
      }
      return new Set(pageIds);
    });

  const handleDeleteSelected = async () => {
    let ids = Array.from(selectedIds);
    if (!ids.length && !selectAllMatching) return;
    let countToDelete = ids.length;

    if (selectAllMatching) {
      if (isVirtualActive && loadClientsPaged) {
        const fullPaged = await loadClientsPaged({
          page: 1,
          pageSize: 100000,
          search: debouncedSearch,
          status: activeTab,
          clientType: typeFilter,
          sortBy,
        });
        ids = (fullPaged?.items || []).map((c) => c?.id).filter(Boolean);
      } else {
        ids = filtered.map((c) => c?.id).filter(Boolean);
      }
      countToDelete = ids.length;
    }

    setClientForGuard({
      id: "bulk",
      ids,
      selectAllMatching,
      count: countToDelete,
      isBulk: true,
      displayName: `${countToDelete.toLocaleString()} Clients`,
    });
  };

  const handleEdit   = (client) => {
    setEditingClientStore(client);
    if (typeof setEditingClient === "function") setEditingClient(client);
    setActivePage("EditClient");
  };
  const handleDelete = (client) => {
    if (!client) return;
    setClientForGuard(client);
  };
  const handleView   = (client) => {
   if (typeof setClientBreadcrumbSource === "function") {
     setClientBreadcrumbSource("Clients");
   }
   if (typeof setPolicyDraft === "function") {
     setPolicyDraft({ clientId: client.id, editingPolicy: null, needsTxTypePrompt: false });
   }
   if (typeof setActiveClientId === "function") {
     setActiveClientId(client.id);
   }
   if (typeof setViewingClient === "function") {
     setViewingClient(client.id);
   }
   if (typeof setSelectedClient === "function") {
     setSelectedClient(client);
   }
   setActivePage("ClientView");
 };

  const clientExportColumns = useMemo(() => [
    // Identity & Demographics
    { 
      id: "clientNumber",
      label: "Client Number", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => c.clientNumber || c.client_number || "" 
    },
    { 
      id: "sourceRecordId",
      label: "Source Record ID", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => c.sourceRecordId || c.source_record_id || c.data?.rawSourceData?.["Source Record ID"] || c.data?.rawSourceData?.["Policy No"] || "" 
    },
    { 
      id: "clientName",
      label: "Client Name", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => getDisplayName(c) 
    },
    { 
      id: "clientType",
      label: "Client Type", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => {
        const t = c.clientType || (getClientTypeLabel(c?.clientType || c?.companyName) === "Commercial Lines" ? "Commercial" : "Individual");
        return (t === "Personal" || t === "Individual") ? "Individual" : t;
      }
    },
    { 
      id: "idType",
      label: "ID Document Type", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => {
        const explicit = c.idType || c.data?.idType || c.data?.customFields?.["ID Type"] || c.data?.rawSourceData?.["ID Type"];
        if (explicit) return explicit;
        const idNum = c.idNumber || c.id_number || c.panNumber || c.registrationNumber || c.uen || c.nric || c.data?.idNumber || c.data?.rawSourceData?.["NRIC / SSM Reg No"] || c.data?.rawSourceData?.[`${regionMeta.personalIdType} / ${regionMeta.commercialIdType} Reg No`];
        if (!idNum) return "";
        const isComm = String(c.clientType || c.client_type || "").toLowerCase() === "commercial";
        return isComm ? regionMeta.commercialIdType : regionMeta.personalIdType;
      } 
    },
    { 
      id: "idNumber",
      label: `${regionMeta.personalIdType} / ${regionMeta.commercialIdType} Reg No`, 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => c.idNumber || c.id_number || c.panNumber || c.registrationNumber || c.uen || c.nric || c.data?.idNumber || c.data?.rawSourceData?.["NRIC / SSM Reg No"] || c.data?.rawSourceData?.[`${regionMeta.personalIdType} / ${regionMeta.commercialIdType} Reg No`] || "" 
    },
    { 
      id: "gender",
      label: "Gender", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => c.gender || c.data?.gender || c.data?.rawSourceData?.["Gender"] || "" 
    },
    { 
      id: "dob",
      label: "Date of Birth", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => {
        const raw = c.dob || c.dateOfBirth || c.data?.dateOfBirth || c.data?.dob || "";
        return String(raw).split("T")[0];
      } 
    },
    { 
      id: "incorporationDate",
      label: "Date of Incorporation", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => {
        const raw = c.incorporationDate || c.data?.incorporationDate || "";
        return String(raw).split("T")[0];
      } 
    },
    { 
      id: "status",
      label: "Status", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => c.status || "Active" 
    },
    { 
      id: "vip",
      label: "VIP Account", 
      category: "Identity & Demographics",
      defaultSelected: true,
      get: (c) => (c.isVip || c.vip) ? "Yes" : "No" 
    },

    // Contact Channels
    { 
      id: "phone",
      label: "Phone Number", 
      category: "Contact Channels",
      defaultSelected: true,
      get: (c) => c.phone || c.mobile || "" 
    },
    { 
      id: "whatsapp",
      label: "WhatsApp Number", 
      category: "Contact Channels",
      defaultSelected: true,
      get: (c) => c.whatsapp || c.data?.whatsapp || "" 
    },
    { 
      id: "email",
      label: "Primary Email Address", 
      category: "Contact Channels",
      defaultSelected: true,
      get: (c) => c.email || "" 
    },
    { 
      id: "altEmail",
      label: "Billing / Accounts Email", 
      category: "Contact Channels",
      defaultSelected: true,
      get: (c) => c.altEmail || c.alternateEmail || c.data?.altEmail || "" 
    },
    { 
      id: "contactPerson",
      label: "Contact Person", 
      category: "Contact Channels",
      defaultSelected: true,
      get: (c) => c.contactPerson || c.data?.contactPerson || "" 
    },

    // Business & Tax
    { 
      id: "taxId",
      label: `Tax ID / ${taxLabel} Reg No`, 
      category: "Business & Tax",
      defaultSelected: true,
      get: (c) => c.sstRegNo || c.taxId || c.data?.taxId || c.data?.rawSourceData?.["Tax ID / SST Reg No"] || "" 
    },
    { 
      id: "industry",
      label: "Industry / Sector", 
      category: "Business & Tax",
      defaultSelected: true,
      get: (c) => c.industry || c.data?.industry || c.data?.rawSourceData?.["Industry / Occupation"] || "" 
    },
    { 
      id: "occupation",
      label: "Occupation / Designation", 
      category: "Business & Tax",
      defaultSelected: true,
      get: (c) => c.designation || c.occupation || c.data?.occupation || "" 
    },
    { 
      id: "producer",
      label: "Servicing Broker / Producer", 
      category: "Business & Tax",
      defaultSelected: true,
      get: (c) => c.producer || c.data?.producer || "Principal Broker" 
    },

    // Location & Address
    { 
      id: "addressLine1",
      label: "Street Address", 
      category: "Location & Address",
      defaultSelected: true,
      get: (c) => c.addressLine1 || c.address || "" 
    },
    { 
      id: "addressLine2",
      label: "Address Line 2", 
      category: "Location & Address",
      defaultSelected: true,
      get: (c) => c.addressLine2 || c.data?.addressLine2 || "" 
    },
    { 
      id: "city",
      label: "City", 
      category: "Location & Address",
      defaultSelected: true,
      get: (c) => c.city || "" 
    },
    { 
      id: "stateProvince",
      label: "State / Province", 
      category: "Location & Address",
      defaultSelected: true,
      get: (c) => c.stateProvince || c.state || "" 
    },
    { 
      id: "postalCode",
      label: "Postal Code", 
      category: "Location & Address",
      defaultSelected: true,
      get: (c) => c.postalCode || c.postal_code || "" 
    },
    { 
      id: "country",
      label: "Country", 
      category: "Location & Address",
      defaultSelected: true,
      get: (c) => {
        if (c.country && c.country !== "Malaysia") return c.country;
        if (regionMeta.name !== "Malaysia") return regionMeta.name;
        return c.country || regionMeta.name;
      } 
    },

    // Financials & Metadata
    { 
      id: "totalPolicies",
      label: "Total Policies", 
      category: "Financials & Metadata",
      defaultSelected: true,
      get: (c) => c.policiesCount ?? c.totalPolicies ?? (policiesByClientId.get(String(c.id))?.length || 0) 
    },
    { 
      id: "tags",
      label: "Tags", 
      category: "Financials & Metadata",
      defaultSelected: true,
      get: (c) => {
        if (Array.isArray(c.tags)) return c.tags.join(", ");
        if (c.tags) return c.tags;
        if (Array.isArray(c.data?.tags)) return c.data.tags.join(", ");
        if (c.data?.tags) return c.data.tags;
        return c.data?.rawSourceData?.["Tags"] || "";
      } 
    },
    { 
      id: "notes",
      label: "Notes", 
      category: "Financials & Metadata",
      defaultSelected: true,
      get: (c) => {
        const raw = c.notes || c.internalNotes || c.data?.notes || "";
        if (!raw) return "";
        const parts = String(raw).split(/---\s*Original Source Values:/i);
        const userNote = parts[0].trim();
        if (userNote) {
          return userNote.replace(/[\r\n]+/g, " ");
        }
        return "";
      } 
    },
    { 
      id: "createdAt",
      label: "Created Date", 
      category: "Financials & Metadata",
      defaultSelected: true,
      get: (c) => c.createdAt ? formatDisplayDate(c.createdAt) : "" 
    },
  ], [taxLabel, regionMeta, policiesByClientId]);

  const handlePerformExport = async (chosenColumns, targetFilename, progressCb) => {
    let rowsToExport = [];
    if (selectedIds.size > 0 && !selectAllMatching) {
      rowsToExport = filtered.filter((c) => selectedIds.has(c.id));
    } else {
      if (isVirtualActive && loadClientsPaged) {
        const fullPaged = await loadClientsPaged({
          page: 1,
          pageSize: 100000,
          search: debouncedSearch,
          status: activeTab,
          clientType: typeFilter,
          sortBy,
          skipStateUpdate: true, // Crucial: Prevents UI freeze & avoids overwriting table state!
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

  const clientHeaders = useMemo(() => [
    { id: "rowNum", label: "#" },
    ...(visibleColumns.includes("clientNumber") ? [{ id: "clientNumber", label: "Client No." }] : []),
    { id: "client", label: "Client" },
    ...(visibleColumns.includes("phone") ? [{ id: "phone", label: "Phone Number" }] : []),
    ...(visibleColumns.includes("email") ? [{ id: "email", label: "Email Address" }] : []),
    ...(visibleColumns.includes("insurer") ? [{ id: "insurer", label: "Insurer" }] : []),
    ...(visibleColumns.includes("clientType") ? [{ id: "clientType", label: "Client Type" }] : []),
    ...(visibleColumns.includes("status") ? [{ id: "status", label: "Status" }] : []),
    ...(visibleColumns.includes("premium") ? [{ id: "premium", label: "Premium" }] : []),
    { id: "actions", label: "Actions" },
  ], [visibleColumns]);

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">

      {/* ── Fixed KPI Cards Header ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 w-full shrink-0">
        <div 
          onClick={() => { setTypeFilter("All Types"); setActiveTab("All"); setPage(1); }} 
          className={`cursor-pointer transition-all rounded-xl ${typeFilter === "All Types" && activeTab === "All" ? "ring-2 ring-primary/50" : "hover:opacity-95"}`}
          title="Filter all client accounts"
        >
          <KPICard label="Total Clients"      value={total}           valueColor="text-foreground" sub="Active client accounts" trend={trendStats.total.label}      trendTone={trendStats.total.tone}      trendNote="vs last 30d" />
        </div>
        <div 
          onClick={() => { setTypeFilter("Personal Lines"); setPage(1); }} 
          className={`cursor-pointer transition-all rounded-xl ${typeFilter === "Personal Lines" ? "ring-2 ring-primary/50" : "hover:opacity-95"}`}
          title="Filter Personal Lines clients"
        >
          <KPICard label="Personal Lines"     value={personal}        valueColor="text-primary"    sub="Individual policyholders" trend={trendStats.personal.label}   trendTone={trendStats.personal.tone}   trendNote="vs last 30d" />
        </div>
        <div 
          onClick={() => { setTypeFilter("Commercial Lines"); setPage(1); }} 
          className={`cursor-pointer transition-all rounded-xl ${typeFilter === "Commercial Lines" ? "ring-2 ring-primary/50" : "hover:opacity-95"}`}
          title="Filter Commercial Lines clients"
        >
          <KPICard label="Commercial Lines"   value={commercial}      valueColor="text-primary"    sub="Corporate accounts" trend={trendStats.commercial.label} trendTone={trendStats.commercial.tone} trendNote="vs last 30d" />
        </div>
        <div>
          <KPICard label="Total Premium"      value={fmt(premium)}    valueColor="text-primary"    sub={premiumSub || "Total client book"} trend={trendStats.premium.label}    trendTone={trendStats.premium.tone}    trendNote="vs last 30d" dataPrivacy="amount" />
        </div>
      </div>

      {/* ── Table via TableShell ── */}
      <TableShell
        search={search}
        onSearch={(v) => { setSearch(v); setPage(1); setSelectAllMatching(false); }}
        searchPlaceholder="Search by names, phone, city..."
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
        headers={clientHeaders}
        selectedCount={selectedIds.size}
        totalCount={totalClientCount}
        allChecked={paginated.length > 0 && paginated.every((client) => selectedIds.has(client.id))}
        someChecked={selectedIds.size > 0 && paginated.some((c) => selectedIds.has(c.id)) && !paginated.every((c) => selectedIds.has(c.id))}
        onSelectAll={toggleAll}
        selectAllMatching={selectAllMatching}
        onSelectAllMatching={(v) => {
          setSelectAllMatching(v);
          if (!v) setSelectedIds(new Set());
        }}
        resultCount={isVirtualActive ? (pagedClients?.totalCount ?? filtered.length) : filtered.length}
        entityLabel="client(s)"
        extraActions={
          <>
            {selectedIds.size > 0 ? (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-destructive/30 bg-destructive/10 text-xs font-semibold text-destructive hover:bg-destructive/15 transition-colors cursor-pointer"
              >
                <Trash size={14} /> Delete selected ({selectAllMatching ? totalClientCount.toLocaleString() : selectedIds.size})
              </button>
            ) : null}

            <CustomSelect
              value={typeFilter}
              onChange={(v) => {
                setTypeFilter(v);
                setPage(1);
              }}
              options={CLIENT_TYPE_OPTIONS}
            />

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
            icon={<Users size={40} />}
            title="No clients found"
            subtitle="Add your first client using the New Client button"
            colSpan={clientHeaders.length + 1}
          />
        ) : (
          paginated.map((client, idx) => {
            if (!client) return null;
            const clientDisplayName =
              client.displayName ||
              client.name ||
              client.fullName ||
              [client.firstName, client.lastName].filter(Boolean).join(" ") ||
              client.businessName ||
              "Unknown";

            const phoneDisplay = client.phone || client.mobile || "";
            const rowNum = (page - 1) * rowsPerPage + idx + 1;

            const latestPolicy = getLatestClientPolicy(client);
            let latestPolicyStatus = client.latestPolicyStatus || latestPolicy?.status;
            if (String(latestPolicyStatus).toLowerCase() === "active" && (client.latestExpiryDate || latestPolicy?.expiryDate) && new Date(client.latestExpiryDate || latestPolicy.expiryDate).getTime() < Date.now()) {
              latestPolicyStatus = "Lapsed";
            }

            const insurer = resolveClientInsurer(client, latestPolicy);
            const clientTypeDisplay = resolveClientClassification(client, latestPolicy);

            const statusDisplay =
              (client.status === "Archived" || client.status === "Cancelled")
                ? client.status
                : (client.status || latestPolicyStatus || "Active");

            const premiumValue = getClientPremium(client);
            const isChecked = selectedIds.has(client.id);

            return (
              <tr
                key={client.id || idx}
                className="border-b border-border/60 hover:bg-muted/30 transition-colors cursor-pointer"
                onClick={() => handleView(client)}
              >
                {/* Checkbox */}
                <td className="w-9 2xl:w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                  <TableCheckbox
                    checked={isChecked}
                    onChange={() => toggleSelect(client.id)}
                  />
                </td>

                {/* # rowNum */}
                <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground tabular-nums">
                  {rowNum}
                </td>

                {/* Client No. */}
                {visibleColumns.includes("clientNumber") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground font-mono" data-privacy="client">
                    <div className="truncate max-w-[130px] 2xl:max-w-[160px]" title={client.clientNumber || ""}>
                      {client.clientNumber || "—"}
                    </div>
                  </td>
                )}

                {/* Client */}
                <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5" data-privacy="client">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClientAvatar
                      name={clientDisplayName}
                      photo={client.photo || client.avatar}
                      isVip={Boolean(client.isVip || client.vip)}
                    />
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-semibold text-foreground truncate max-w-[160px] 2xl:max-w-[220px]" title={clientDisplayName}>
                        {clientDisplayName}
                      </span>
                      {Boolean(client.isVip || client.vip) && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-400 shrink-0 shadow-2xs"
                          title="VIP Client"
                        >
                          <Star size={10} weight="fill" className="text-amber-400" />
                          VIP
                        </span>
                      )}
                    </div>
                  </div>
                </td>

                {/* Phone */}
                {visibleColumns.includes("phone") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground whitespace-nowrap" data-privacy="client">
                    {phoneDisplay ? <FormattedPhone phone={phoneDisplay} /> : "—"}
                  </td>
                )}

                {/* Email */}
                {visibleColumns.includes("email") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm whitespace-nowrap" data-privacy="client">
                    {client.email ? (
                      <a
                        href={`mailto:${client.email}`}
                        className="inline-flex items-center gap-1.5 text-primary hover:underline font-mono text-xs font-medium transition-colors"
                        title={client.email}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <EnvelopeSimple size={14} className="shrink-0 text-primary/70" />
                        <span className="truncate max-w-[160px] 2xl:max-w-[200px]">{client.email}</span>
                      </a>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </td>
                )}

                {/* Insurer */}
                {visibleColumns.includes("insurer") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm text-muted-foreground" data-privacy="insurer">
                    <div className="truncate max-w-[140px] 2xl:max-w-[180px]" title={insurer}>
                      {insurer}
                    </div>
                  </td>
                )}

                {/* Client Type */}
                {visibleColumns.includes("clientType") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                      clientTypeDisplay === "Commercial Lines"
                        ? "bg-sky-500/15 text-sky-400 border-sky-500/30"
                        : "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    }`}>
                      {clientTypeDisplay}
                    </span>
                  </td>
                )}

                {/* Status */}
                {visibleColumns.includes("status") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5">
                    <StatusBadge status={statusDisplay} />
                  </td>
                )}

                {/* Premium */}
                {visibleColumns.includes("premium") && (
                  <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 text-sm font-semibold text-foreground tabular-nums whitespace-nowrap" data-privacy="amount">
                    {fmt(premiumValue)}
                  </td>
                )}

                {/* Actions */}
                <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 whitespace-nowrap align-middle text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1.5 justify-end whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleView(client)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                      title="View Client Profile"
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(client)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                      title="Edit Client"
                    >
                      <PencilSimple size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(client)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30 transition-colors cursor-pointer"
                      title="Delete Client"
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

      {/* ── Enterprise Export Customizer Modal ── */}
      <ExportCustomizerModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Clients to CSV"
        entityKey="clients"
        recordCount={selectedIds.size > 0 && !selectAllMatching ? selectedIds.size : totalClientCount}
        isAllMatching={selectAllMatching || selectedIds.size === 0}
        defaultFilename={`clients-directory-${new Date().toISOString().split("T")[0]}.csv`}
        columns={clientExportColumns}
        sampleRows={filtered.slice(0, 50)}
        onExport={handlePerformExport}
      />

      {/* ── Enterprise Client Governance & Delete Guard Modal ── */}
      <DeleteGuardModal
        isOpen={Boolean(clientForGuard)}
        onClose={() => setClientForGuard(null)}
        entityType={clientForGuard?.isBulk ? "bulk-client" : "client"}
        entity={clientForGuard}
        onSuccess={async (res) => {
          if (clientForGuard?.isBulk) {
            setSelectedIds(new Set());
          }
          setClientForGuard(null);
          await Promise.allSettled([
            refreshClientKPIs?.(),
            refreshPolicyKPIs?.(),
            loadClientsPaged?.({
              page,
              pageSize: rowsPerPage,
              search: debouncedSearch,
              status: activeTab,
              clientType: typeFilter,
              sortBy,
            }),
            loadClients?.(true),
          ]);
        }}
      />
    </div>
  );
}