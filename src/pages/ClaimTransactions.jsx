import { useState, useMemo, useEffect } from "react";
import { Plus, Trash, Columns, PencilSimple, Printer, Notepad, Export } from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useDebounce } from "../hooks/useDebounce";
import { useCurrency } from "../hooks/useCurrency";
import {
  TableShell, KPICard, TableCheckbox, ClientAvatar,
  EmptyState, StatusBadge, CustomSelect, ColumnPicker,
} from "../components/ui/TableUI";
import { exportCsv, exportCsvStreaming, getActiveExportRegionMeta } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import { generateClaimVoucherHtml, openPrintDocument } from "../utils/documentStudio.js";
import DeleteGuardModal from "../components/ui/DeleteGuardModal";
import { useSettings } from "../context/SettingsContext.jsx";
import { formatDateHuman, formatDisplayDate } from "../utils/formatDate.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getName(c) {
  return c.fullName || `${c.firstName || ""} ${c.lastName || ""}`.trim() || "Unknown";
}
function fmtDate(d) {
  return formatDateHuman(d);
}

function normalizePolicyTypeLabel(value) {
  const raw = String(value || "").trim();
  if (!raw || raw === "—") return "—";
  const key = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (key === "commercial" || key === "commercial lines" || key === "commerciallines" || key === "business") {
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

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUS_BADGE_MAP = {
  "Submitted":         "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "Under Review":      "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "Awaiting Adjuster": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "Approved":          "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  "Rejected":          "bg-rose-500/10 text-rose-400 border-rose-500/20",
  "Settled":           "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  "Closed":            "bg-muted/60 text-muted-foreground border-border",
  "Pending":           "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "Open":              "bg-blue-500/10 text-blue-400 border-blue-500/20",
};

const WIDE_PRIMARY_TABS = ["All", "Submitted", "Under Review", "Approved"];
const WIDE_MORE_TABS    = ["Settled", "Rejected", "Closed"];

const COMPACT_PRIMARY_TABS = ["All"];
const COMPACT_MORE_TABS    = ["Submitted", "Under Review", "Approved", "Settled", "Rejected", "Closed"];
const TABS                 = [...WIDE_PRIMARY_TABS, ...WIDE_MORE_TABS];
const SORT_OPTIONS   = [
  "Newest First",
  "Oldest First",
  "Amount High-Low",
  "Amount Low-High",
  "Settled High-Low",
  "Settled Low-High",
  "Client (A-Z)",
  "Client (Z-A)",
  "Claim No (A-Z)",
  "Claim No (Z-A)",
  "Status",
];
const STATUS_OPTIONS = ["Submitted", "Under Review", "Approved", "Settled", "Rejected", "Closed"];

const CLAIM_COLUMNS = [
  { id: "rowNum", label: "#", sortable: false },
  { id: "claimNo", label: "Claim No.", sortable: true },
  { id: "client", label: "Client", sortable: true },
  { id: "policyType", label: "Claim Type / Incident", sortable: true },
  { id: "insurer", label: "Insurer", sortable: true },
  { id: "claimDate", label: "Claim Date", sortable: true },
  { id: "amount", label: "Amount", sortable: true },
  { id: "settled", label: "Settled", sortable: true },
  { id: "status", label: "Status", sortable: true },
  { id: "actions", label: "Actions", sortable: false },
];

export const COMPACT_CLAIM_COLUMNS = [
  "rowNum",
  "claimNo",
  "client",
  "policyType",
  "amount",
  "status",
  "actions",
];

export const WIDE_CLAIM_COLUMNS = [
  "rowNum",
  "claimNo",
  "client",
  "policyType",
  "insurer",
  "amount",
  "status",
  "actions",
];

export const DEFAULT_CLAIM_COLUMNS = COMPACT_CLAIM_COLUMNS;

const DEFAULT_CLAIM_COL_WIDTHS = {
  rowNum: 44,
  claimNo: 130,
  client: 160,
  policyType: 170,
  insurer: 140,
  claimDate: 100,
  amount: 100,
  settled: 100,
  status: 110,
  actions: 80,
};

// ─── Main Component ───────────────────────────────────────────────────────────
export default function ClaimTransactions({
  isActive = true,
  setActivePage,
  setViewingClient,
  setSelectedClient,
  setClientBreadcrumbSource,
  setClientViewTab,
}) {
  const { fmt, symbol } = useCurrency();
  const { settings, regionPreset } = useSettings();
  const regionMeta = useMemo(() => getActiveExportRegionMeta(settings, regionPreset), [settings, regionPreset]);
  const claimsRaw   = useAppStore((s) => s.claims);
  const pagedClaims = useAppStore((s) => s.pagedClaims);
  const loadClaimsPaged = useAppStore((s) => s.loadClaimsPaged);
  const clientsRaw  = useAppStore((s) => s.clients);
  const policiesRaw = useAppStore((s) => s.policies);
  const updateClaim = useAppStore((s) => s.updateClaim);
  const deleteClaim = useAppStore((s) => s.deleteClaim);
  const claimKPIs = useAppStore((s) => s.claimKPIs);
  const refreshClaimKPIs = useAppStore((s) => s.refreshClaimKPIs);
  const loadClaims = useAppStore((s) => s.loadClaims);
  const loadClients = useAppStore((s) => s.loadClients);
  const loadPolicies = useAppStore((s) => s.loadPolicies);

  useEffect(() => {
    if (!isActive) return;
    refreshClaimKPIs?.();
  }, [isActive, refreshClaimKPIs]);

  const claims = useMemo(
    () => {
      if (!isActive) return [];
      return (claimsRaw ?? []).filter((claim) => claim && claim.id);
    },
    [isActive, claimsRaw]
  );
  const clients = useMemo(
    () => {
      if (!isActive) return [];
      return (clientsRaw ?? []).filter((client) => client && client.id);
    },
    [isActive, clientsRaw]
  );
  const policies = useMemo(
    () => {
      if (!isActive) return [];
      return (policiesRaw ?? []).filter((policy) => policy && policy.id);
    },
    [isActive, policiesRaw]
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
  const [sortBy,      setSortBy]      = useState("Newest First");
  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_claims_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return isWide ? WIDE_CLAIM_COLUMNS : COMPACT_CLAIM_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    setVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_claims_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("claims", nextCols);
    } catch {}
  };
  const [deleteGuardClaim, setDeleteGuardClaim] = useState(null);

  const [colWidths, setColWidths] = useState(() => {
    try {
      const saved = localStorage.getItem("pelsure_col_widths_claims");
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_CLAIM_COL_WIDTHS;
  });

  const handleColWidthsChange = (next) => {
    const updated = typeof next === "function" ? next(colWidths) : next;
    setColWidths(updated);
    try {
      localStorage.setItem("pelsure_col_widths_claims", JSON.stringify(updated));
    } catch {}
  };

  const handleResetColWidths = () => {
    setColWidths(DEFAULT_CLAIM_COL_WIDTHS);
    try {
      localStorage.setItem("pelsure_col_widths_claims", JSON.stringify(DEFAULT_CLAIM_COL_WIDTHS));
    } catch {}
  };

  const getColStyle = (colKey) => {
    const width =
      colWidths?.[colKey] ??
      (typeof colKey === "string"
        ? colWidths?.[colKey.toLowerCase()] ??
          colWidths?.[colKey.replace(/\s+/g, "")]
        : undefined) ??
      DEFAULT_CLAIM_COL_WIDTHS[colKey];
    if (!width) return undefined;
    return {
      width: `${width}px`,
      minWidth: `${Math.min(width, 65)}px`,
      maxWidth: `${width}px`,
    };
  };

  const comparisonDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date;
  }, []);

  const getPolicy = (id) => policies.find((p) => p.id === id);

  const resolveClaimClient = (c) => {
    if (!c) return null;
    const directId = String(c.clientId || c.client_id || "").trim();
    if (directId) {
      const byId = clients.find((cl) => {
        if (!cl) return false;
        const target = directId.toLowerCase();
        return (
          String(cl.id || "").toLowerCase() === target ||
          String(cl.clientNumber || "").toLowerCase() === target ||
          String(cl.sourceRecordId || "").toLowerCase() === target
        );
      });
      if (byId) return byId;
    }
    // Fallback 1: via linked policy
    const policy = getPolicy(c.policyId || c.policy_id);
    if (policy?.clientId || policy?.client_id) {
      const polClientId = String(policy.clientId || policy.client_id).trim();
      const byPolId = clients.find((cl) => {
        if (!cl) return false;
        const target = polClientId.toLowerCase();
        return (
          String(cl.id || "").toLowerCase() === target ||
          String(cl.clientNumber || "").toLowerCase() === target ||
          String(cl.sourceRecordId || "").toLowerCase() === target
        );
      });
      if (byPolId) return byPolId;
    }
    if (policy?.clientName) {
      const polNameNorm = policy.clientName.trim().toLowerCase();
      const byPolName = clients.find((cl) => (cl.name || cl.fullName || "").trim().toLowerCase() === polNameNorm);
      if (byPolName) return byPolName;
    }
    // Fallback 2: claimant in remarks/description
    const claimantMatch = (c.remarks || c.description || "").match(/Claimant:\s*([^|]+)/i);
    const claimant = (claimantMatch ? claimantMatch[1] : (c.claimant || c.clientName || "")).trim().toLowerCase();
    if (claimant) {
      const byClaimant = clients.find((cl) => (cl.name || cl.fullName || "").trim().toLowerCase() === claimant);
      if (byClaimant) return byClaimant;
    }
    return null;
  };

  const handleOpenClient = async (claim, targetTab = "claims") => {
    let client = resolveClaimClient(claim);
    const policy = getPolicy(claim.policyId || claim.policy_id);
    let targetClientId = client?.id || claim.clientId || claim.client_id || policy?.clientId || policy?.client_id;

    // If client wasn't found in memory yet, attempt DB lookup
    if (!client && targetClientId) {
      try {
        const storeLookup = useAppStore.getState().getClientById;
        if (typeof storeLookup === "function") {
          client = await storeLookup(targetClientId);
          if (client?.id) targetClientId = client.id;
        }
      } catch (err) {
        console.warn("[ClaimTransactions] DB client lookup fallback error", err);
      }
    }

    if (!targetClientId) return;

    const resolvedName = client ? getName(client) : (claim.clientName || claim.claimant || "Client");
    const store = useAppStore.getState();
    store.setActivityFocus?.(null);
    store.setActiveClientId?.(targetClientId);
    store.setPolicyDraft?.({
      ...(store.policyDraft || {}),
      clientId: targetClientId,
      claimId: claim.id,
      openTab: targetTab,
    });
    setClientBreadcrumbSource?.("Claims");
    setViewingClient?.(targetClientId);
    if (typeof setSelectedClient === "function") {
      setSelectedClient(client || { id: targetClientId, name: resolvedName, clientNumber: client?.clientNumber });
    }
    if (typeof setClientViewTab === "function") {
      setClientViewTab(targetTab);
    }
    setActivePage?.("ClientView");
  };

  const getClient = (idOrClaim) => {
    if (!idOrClaim) return null;
    if (typeof idOrClaim === "object") return resolveClaimClient(idOrClaim);
    const strId = String(idOrClaim).trim().toLowerCase();
    return (
      clients.find(
        (c) =>
          String(c.id || "").toLowerCase() === strId ||
          String(c.clientNumber || "").toLowerCase() === strId ||
          String(c.sourceRecordId || "").toLowerCase() === strId
      ) || null
    );
  };

  const resolveClaimPolicyType = (claim) => {
    const policy = getPolicy(claim.policyId);
    return normalizePolicyTypeLabel(claim.policyType || claim.claimType || policy?.policyType);
  };

  const resolveClaimNumber = (claim) => claim.claimNo || claim.claimNumber || claim.claim_number || "-";

  const resolveClaimInsurer = (claim) => {
    const policy = getPolicy(claim.policyId);
    return claim.insurer || claim.carrier || policy?.insurer || policy?.carrier || policy?.insurerName || "—";
  };

  // ── KPI Stats (Total Database Values) ──
  const stats = useMemo(() => {
    if (claimKPIs) {
      return {
        total: claimKPIs.total,
        pending: claimKPIs.pending,
        settled: claimKPIs.settled,
        totalClaimed: claimKPIs.totalClaimed,
        totalSettled: claimKPIs.totalSettled,
        ratio: claimKPIs.ratio,
      };
    }
    const totalClaimed = claims.reduce((s, c) => s + (Number(c.claimAmount ?? c.amount) || 0), 0);
    const totalSettled = claims.reduce((s, c) => s + (Number(c.settledAmount) || 0), 0);
    const pending      = claims.filter((c) => ["Submitted", "Under Review", "Awaiting Adjuster", "Reported", "Open", "Pending"].includes(c.status) || /review|adjust|submit|report|open/i.test(c.status || "")).length;
    const settled      = claims.filter((c) => ["Settled", "Closed", "Paid"].includes(c.status) || /settl|paid|close/i.test(c.status || "")).length;
    const ratio        = totalClaimed > 0 ? Math.round((totalSettled / totalClaimed) * 100) : (claims.length > 0 ? Math.round((settled / claims.length) * 100) : 0);
    return { total: claims.length, pending, settled, totalClaimed, totalSettled, ratio };
  }, [claims, claimKPIs]);

  const trendStats = useMemo(() => {
    const toValidDate = (value) => {
      const date = value ? new Date(value) : null;
      return date && !Number.isNaN(date.getTime()) ? date : null;
    };

    const snapshotAsOf = (asOfDate) => {
      const scopedClaims = claims.filter((claim) => {
        const createdAt = toValidDate(claim.createdAt || claim.claimDate);
        return !createdAt || createdAt <= asOfDate;
      });

      const totalClaimed = scopedClaims.reduce((sum, claim) => sum + (Number(claim.claimAmount ?? claim.amount) || 0), 0);
      const pending = scopedClaims.filter((claim) => ["Submitted", "Under Review", "Awaiting Adjuster", "Reported", "Open", "Pending"].includes(claim.status) || /review|adjust|submit|report|open/i.test(claim.status || "")).length;
      const settled = scopedClaims.filter((claim) => ["Settled", "Closed", "Paid"].includes(claim.status) || /settl|paid|close/i.test(claim.status || "")).length;

      return {
        total: scopedClaims.length,
        pending,
        settled,
        totalClaimed,
      };
    };

    const toTrend = (currentValue, previousValue) => {
      const current = Number(currentValue) || 0;
      const previous = Number(previousValue) || 0;
      if (previous === 0) {
        if (current === 0) return { label: "0%", tone: "neutral" };
        return { label: "+100%", tone: "positive" };
      }
      const rawChange = ((current - previous) / previous) * 100;
      const change = Number.isFinite(rawChange) ? rawChange : 0;
      return {
        label: `${change >= 0 ? "+" : ""}${Math.abs(change).toFixed(Math.abs(change) >= 10 ? 0 : 1)}%`,
        tone: change >= 0 ? "positive" : "negative",
      };
    };

    const current = snapshotAsOf(new Date());
    const previous = snapshotAsOf(comparisonDate);

    return {
      total: toTrend(current.total, previous.total),
      pending: toTrend(current.pending, previous.pending),
      settled: toTrend(current.settled, previous.settled),
      totalClaimed: toTrend(current.totalClaimed, previous.totalClaimed),
    };
  }, [claims, comparisonDate]);

  const hasPagedItems = Boolean(pagedClaims && Array.isArray(pagedClaims.items) && pagedClaims.items.length > 0);
  const isVirtualActive = Boolean(
    pagedClaims && (pagedClaims.totalCount > 0 || hasPagedItems || (claimsRaw && claimsRaw.length > 100))
  );

  // ── Filter + Sort ──
  const filtered = useMemo(() => {
    if (isVirtualActive && hasPagedItems) return [];

    let list = [...claims];

    if (activeTab !== "All") {
      const tabLower = activeTab.toLowerCase();
      list = list.filter((c) => {
        const st = String(c.status || "").toLowerCase();
        if (tabLower === "under review") return st === "under review" || st === "awaiting adjuster" || st === "in review" || st === "pending";
        if (tabLower === "submitted") return st === "submitted" || st === "reported" || st === "open" || st === "new";
        if (tabLower === "settled") return st === "settled" || st === "paid";
        if (tabLower === "closed") return st === "closed" || st === "completed";
        return st === tabLower;
      });
    }

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((c) => {
        const client = resolveClaimClient(c);
        const name   = client ? getName(client) : (c.clientName || c.claimant || "");
        return [resolveClaimNumber(c), resolveClaimInsurer(c), resolveClaimPolicyType(c), c.description, name]
          .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
      });
    }

    if (sortBy === "Newest First") {
      list.sort((a, b) => new Date(b.claimDate || b.filedDate || b.createdAt || 0) - new Date(a.claimDate || a.filedDate || a.createdAt || 0));
    } else if (sortBy === "Oldest First") {
      list.sort((a, b) => new Date(a.claimDate || a.filedDate || a.createdAt || 0) - new Date(b.claimDate || b.filedDate || b.createdAt || 0));
    } else if (sortBy === "Amount High-Low") {
      list.sort((a, b) => (Number(b.claimAmount ?? b.amount) || 0) - (Number(a.claimAmount ?? a.amount) || 0));
    } else if (sortBy === "Amount Low-High") {
      list.sort((a, b) => (Number(a.claimAmount ?? a.amount) || 0) - (Number(b.claimAmount ?? b.amount) || 0));
    } else if (sortBy === "Settled High-Low") {
      list.sort((a, b) => (Number(b.settledAmount) || 0) - (Number(a.settledAmount) || 0));
    } else if (sortBy === "Settled Low-High") {
      list.sort((a, b) => (Number(a.settledAmount) || 0) - (Number(b.settledAmount) || 0));
    } else if (sortBy === "Client (A-Z)") {
      list.sort((a, b) => {
        const cA = resolveClaimClient(a);
        const cB = resolveClaimClient(b);
        const nA = cA ? getName(cA) : (a.clientName || a.claimant || "");
        const nB = cB ? getName(cB) : (b.clientName || b.claimant || "");
        return nA.localeCompare(nB);
      });
    } else if (sortBy === "Client (Z-A)") {
      list.sort((a, b) => {
        const cA = resolveClaimClient(a);
        const cB = resolveClaimClient(b);
        const nA = cA ? getName(cA) : (a.clientName || a.claimant || "");
        const nB = cB ? getName(cB) : (b.clientName || b.claimant || "");
        return nB.localeCompare(nA);
      });
    } else if (sortBy === "Claim No (A-Z)") {
      list.sort((a, b) => resolveClaimNumber(a).localeCompare(resolveClaimNumber(b)));
    } else if (sortBy === "Claim No (Z-A)") {
      list.sort((a, b) => resolveClaimNumber(b).localeCompare(resolveClaimNumber(a)));
    } else if (sortBy === "Status") {
      list.sort((a, b) => String(a.status || "").localeCompare(String(b.status || "")));
    }

    return list;
  }, [claims, activeTab, debouncedSearch, sortBy, clients, policies, isVirtualActive, hasPagedItems]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  useEffect(() => {
    if (!isActive) return;
    loadClaimsPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: activeTab,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, sortBy, loadClaimsPaged]);

  // Live real-time reactivity listener across windows/modals (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = (e) => {
      if (!isActive) return;
      const detail = e?.detail;
      if (!detail || detail.entity === "claim" || detail.entityType === "claim" || e.type === "pelsure:claim_mutated") {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          refreshClaimKPIs?.();
          loadClaimsPaged?.({
            page,
            pageSize: rowsPerPage,
            search: debouncedSearch,
            status: activeTab,
            sortBy,
          });
        }, 150);
      }
    };
    window.addEventListener("pelsure:claim_mutated", handleMutation);
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:claim_mutated", handleMutation);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
    };
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, sortBy, loadClaimsPaged, refreshClaimKPIs]);

  const totalPages = isVirtualActive && pagedClaims?.totalCount
    ? Math.max(1, pagedClaims?.totalPages || Math.ceil(pagedClaims.totalCount / rowsPerPage))
    : Math.max(1, Math.ceil(filtered.length / rowsPerPage));

  // Auto-clamp page if items deleted on current page
  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    if (isVirtualActive && hasPagedItems) {
      return (pagedClaims?.items || []);
    }
    const start = (page - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [isVirtualActive, hasPagedItems, pagedClaims, filtered, page, rowsPerPage]);

  const totalClaimCount = isVirtualActive && pagedClaims?.totalCount != null && pagedClaims.totalCount > 0
    ? pagedClaims.totalCount
    : filtered.length;

  // ── Selection ──
  const toggleSelect = (id) => {
    setSelectAllMatching(false);
    setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  };
  const toggleAll = () => {
    if (selected.length === paginated.length && paginated.length > 0) {
      setSelectAllMatching(false);
      setSelected([]);
    } else {
      setSelected(paginated.map((c) => c.id));
    }
  };

  // ── Actions ──
  const handleStatusChange = (claim, newStatus) => {
    if (updateClaim) updateClaim({ ...claim, status: newStatus });
  };
  const handleDelete = (claim) => {
    setDeleteGuardClaim(claim);
  };

  const handlePrintClaim = (claim) => {
    if (!claim) return;
    const client = resolveClaimClient(claim) || { displayName: claim.clientName || claim.claimant || "Client" };
    const policy = getPolicy(claim.policyId || claim.policy_id);
    const enrichedClaim = {
      ...claim,
      policyNumber: claim.policyNumber || claim.policyNo || policy?.policyNumber || policy?.policyNo || "—",
      carrierPolicyNo: claim.carrierPolicyNo || policy?.carrierPolicyNo || policy?.data?.carrierPolicyNo || "",
      insurer: claim.insurer || claim.carrier || policy?.insurer || policy?.carrier || "Underwriter",
      claimAmount: claim.claimAmount ?? claim.amount ?? 0,
      incidentDate: claim.filedDate || claim.lossDate || claim.claimDate || claim.createdAt,
      claimType: resolveClaimPolicyType(claim) || claim.claimType,
    };
    const html = generateClaimVoucherHtml(enrichedClaim, client, settings || {});
    const claimNo = resolveClaimNumber(claim);
    openPrintDocument(html, `Claim Voucher - ${claimNo}`);
  };

  const claimExportColumns = useMemo(() => [
    // ── Core Policy Identifiers ──
    { id: "policyNumber", label: "System Policy No", category: "Policy Identifiers", defaultSelected: true, get: (c) => {
      const pol = getPolicy(c.policyId);
      return c.policyNumber || pol?.policyNo || pol?.policyNumber || "";
    }},
    { id: "carrierPolicyNo", label: "Carrier Policy No", category: "Policy Identifiers", defaultSelected: true, get: (c) => {
      const pol = getPolicy(c.policyId);
      return c.carrierPolicyNo || pol?.carrierPolicyNo || pol?.data?.carrierPolicyNo || "";
    }},

    // ── Claim Incident Ledger ──
    { id: "claimNo", label: "Claim No", category: "Incident Ledger", defaultSelected: true, get: (c) => resolveClaimNumber(c) },
    { id: "sourceRecordId", label: "Source ID", category: "Incident Ledger", defaultSelected: true, get: (c) => c.sourceRecordId || c.claimNumber || "" },
    { id: "claimantName", label: "Claimant Name", category: "Incident Ledger", defaultSelected: true, get: (c) => {
      const client = resolveClaimClient(c);
      return client ? getName(client) : (c.clientName || c.claimant || "Unknown");
    }},
    { id: "insurer", label: "Insurer / Underwriter", category: "Incident Ledger", defaultSelected: true, get: (c) => resolveClaimInsurer(c) },
    { id: "claimType", label: "Claim Type / Incident", category: "Incident Ledger", defaultSelected: true, get: (c) => resolveClaimPolicyType(c) },
    { id: "status", label: "Status", category: "Incident Ledger", defaultSelected: true, get: (c) => c.status || "Submitted" },

    // ── Financials ──
    { id: "claimAmount", label: "Claim Amount (RM)", category: "Financials", defaultSelected: true, get: (c) => Number(c.claimAmount ?? c.amount ?? 0).toFixed(2) },
    { id: "reserveAmount", label: "Reserve Amount (RM)", category: "Financials", defaultSelected: true, get: (c) => Number(c.reserveAmount ?? 0).toFixed(2) },
    { id: "recoveryAmount", label: "Recovery Amount (RM)", category: "Financials", defaultSelected: true, get: (c) => Number(c.recoveryAmount ?? 0).toFixed(2) },
    { id: "settledAmount", label: "Settled Amount (RM)", category: "Financials", defaultSelected: true, get: (c) => Number(c.settledAmount ?? 0).toFixed(2) },

    // ── Timeline ──
    { id: "lossDate", label: "Loss Date", category: "Timeline & Dates", defaultSelected: true, get: (c) => {
      const d = c.lossDate || "";
      return d ? formatDisplayDate(d) : "";
    }},
    { id: "filedDate", label: "Report / Filed Date", category: "Timeline & Dates", defaultSelected: true, get: (c) => {
      const d = c.filedDate || c.claimDate || c.createdAt || "";
      return d ? formatDisplayDate(d) : "";
    }},
    { id: "settledDate", label: "Settled Date", category: "Timeline & Dates", defaultSelected: true, get: (c) => {
      const d = c.settledDate || "";
      return d ? formatDisplayDate(d) : "";
    }},

    // ── Policy Master ──
    { id: "policyClass", label: "Policy Class / Line of Business", category: "Policy Details", defaultSelected: true, get: (c) => {
      const pol = getPolicy(c.policyId);
      return normalizePolicyTypeLabel(pol?.policyType || "General Insurance");
    }},
    { id: "policyStatus", label: "Policy Status", category: "Policy Details", defaultSelected: true, get: (c) => {
      const pol = getPolicy(c.policyId);
      return pol?.status || "Active";
    }},
    { id: "policyEffectiveDate", label: "Policy Effective Date", category: "Policy Details", defaultSelected: true, get: (c) => {
      const pol = getPolicy(c.policyId);
      const d = pol?.effectiveDate || pol?.startDate || "";
      return d ? formatDisplayDate(d) : "";
    }},
    { id: "policyExpiryDate", label: "Policy Expiry Date", category: "Policy Details", defaultSelected: true, get: (c) => {
      const pol = getPolicy(c.policyId);
      const d = pol?.expiryDate || pol?.endDate || "";
      return d ? formatDisplayDate(d) : "";
    }},

    // ── Client Master Profile ──
    { id: "clientNumber", label: "Client Number", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.clientNumber || cl?.clientNo || cl?.sourceRecordId || "";
    }},
    { id: "clientLegalName", label: "Client Legal Name", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl ? getName(cl) : (c.clientName || c.claimant || "");
    }},
    { id: "clientType", label: "Client Entity Type", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.clientType || cl?.type || (cl?.ssmNumber ? "Commercial" : "Individual");
    }},
    { id: "clientIc", label: `${regionMeta.personalIdType} / ${regionMeta.commercialIdType} Reg No`, category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.idNumber || cl?.panNumber || cl?.nric || cl?.ssmNumber || "";
    }},
    { id: "clientPhone", label: "Primary Phone", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.phone || cl?.mobile || "";
    }},
    { id: "clientEmail", label: "Primary Email", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.email || "";
    }},
    { id: "clientAddress", label: "Street Address", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.addressLine1 || cl?.address || "";
    }},
    { id: "clientCity", label: "City", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.city || "";
    }},
    { id: "clientState", label: "State / Province", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.stateProvince || cl?.state || "";
    }},
    { id: "clientPostalCode", label: "Postal Code", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      return cl?.postalCode || cl?.postal_code || "";
    }},
    { id: "clientCountry", label: "Country", category: "Client Profile", defaultSelected: true, get: (c) => {
      const cl = resolveClaimClient(c);
      if (cl?.country && cl?.country !== "Malaysia") return cl.country;
      if (regionMeta.name !== "Malaysia") return regionMeta.name;
      return cl?.country || regionMeta.name;
    }},
  ], [regionPreset, regionMeta]);

  const handlePerformExport = async (chosenColumns, targetFilename, progressCb) => {
    let rowsToExport = [];
    if (selected.length > 0 && !selectAllMatching) {
      const selSet = new Set(selected);
      rowsToExport = filtered.filter((c) => selSet.has(c.id));
    } else {
      if (isVirtualActive && loadClaimsPaged) {
        const fullPaged = await loadClaimsPaged({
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

  const tabCount = (tab) => {
    if (tab === "All") return claims.length;
    const tabLower = tab.toLowerCase();
    return claims.filter((c) => {
      const st = String(c.status || "").toLowerCase();
      if (tabLower === "under review") return st === "under review" || st === "awaiting adjuster" || st === "in review" || st === "pending";
      if (tabLower === "submitted") return st === "submitted" || st === "reported" || st === "open" || st === "new";
      if (tabLower === "settled") return st === "settled" || st === "paid";
      if (tabLower === "closed") return st === "closed" || st === "completed";
      return st === tabLower;
    }).length;
  };

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">

      {/* ── Page Header & Action ── */}
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-lg font-bold text-foreground">Claim Transactions</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track all insurance claims and settlement status across the agency
          </p>
        </div>
        <button
          onClick={() => setActivePage?.("AddClaim")}
          className="flex items-center gap-1.5 h-8 px-3 bg-primary text-primary-foreground
            rounded-md text-sm font-medium hover:bg-primary/90 transition-colors cursor-pointer border-none"
        >
          <Plus size={15} /> Add Claim
        </button>
      </div>

      {/* ── Fixed KPI Cards Header ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 w-full shrink-0">
        <KPICard label="Total Claims" value={stats.total} sub="All registered losses" trend={trendStats.total.label} trendTone={trendStats.total.tone} trendNote="vs last 30d" valueColor="text-foreground" />
        <KPICard label="Pending Review" value={stats.pending} sub="Under adjuster review" trend={trendStats.pending.label} trendTone={trendStats.pending.tone} trendNote="vs last 30d" valueColor="text-amber-400" />
        <KPICard label="Settled" value={stats.settled} sub="Approved & paid" trend={trendStats.settled.label} trendTone={trendStats.settled.tone} trendNote="vs last 30d" valueColor="text-emerald-400" />
        <KPICard label="Total Claimed" value={fmt(Math.round(stats.totalClaimed))} sub="Gross loss amount" trend={trendStats.totalClaimed.label} trendTone={trendStats.totalClaimed.tone} trendNote="vs last 30d" valueColor="text-primary" dataPrivacy="amount" />
        <KPICard label="Settlement Ratio" value={`${stats.ratio}%`} sub="Settled / total claims" trend={trendStats.settled.label} trendTone={trendStats.settled.tone} trendNote="vs last 30d" valueColor={stats.ratio > 50 ? "text-emerald-400" : "text-amber-400"} />
      </div>

        {/* ── Table via TableShell ── */}
        <TableShell
          search={search}
          onSearch={(v) => { setSearch(v); setPage(1); setSelectAllMatching(false); }}
          searchPlaceholder="Search by client, claim no, insurer..."
          tabs={primaryTabs}
          moreTabs={moreTabs}
          activeTab={activeTab}
          onTabChange={(tab) => { setActiveTab(tab); setPage(1); setSelectAllMatching(false); }}
          getCount={tabCount}
          sortOptions={SORT_OPTIONS}
          sortBy={sortBy}
          onSortChange={(v) => { setSortBy(v); setPage(1); }}
          page={page}
          totalPages={totalPages}
          onPageChange={(p) => { setPage(p); setSelectAllMatching(false); }}
          rowsPerPage={rowsPerPage}
          onRowsChange={(n) => { setRowsPerPage(n); setPage(1); setSelectAllMatching(false); }}
          resultCount={totalClaimCount}
          totalCount={tabCount(activeTab)}
          entityLabel="claim(s)"
          headers={CLAIM_COLUMNS.filter((c) => visibleColumns.includes(c.id)).map((c) => ({
            id: c.id,
            label: c.label,
            sortable: c.sortable !== false,
          }))}
          colWidths={colWidths}
          onColWidthsChange={handleColWidthsChange}
          selectedCount={selected.length}
          allChecked={selected.length === paginated.length && paginated.length > 0}
          someChecked={selected.length > 0 && selected.length < paginated.length}
          onSelectAll={toggleAll}
          selectAllMatching={selectAllMatching}
          onSelectAllMatching={(v) => {
            setSelectAllMatching(v);
            if (!v) setSelected([]);
          }}
          extraActions={
            <>
              {selected.length > 0 ? (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/30 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                >
                  <Export size={14} /> Export selected ({selectAllMatching ? totalClaimCount.toLocaleString() : selected.length})
                </button>
              ) : null}

              <ColumnPicker
                columns={CLAIM_COLUMNS}
                visibleColumns={visibleColumns}
                onChange={setVisibleColumns}
                onReset={() =>
                  setVisibleColumns(
                    typeof window !== "undefined" && window.innerWidth >= 1600
                      ? WIDE_CLAIM_COLUMNS
                      : COMPACT_CLAIM_COLUMNS
                  )
                }
              />
            </>
          }
          onExportCsv={handleExportCsv}
        >
          {paginated.length === 0 ? (
            <EmptyState
              icon={<Notepad size={40} />}
              title="No claims found"
              subtitle='Add a claim using the "+ Add Claim" button above'
              colSpan={CLAIM_COLUMNS.filter((c) => visibleColumns.includes(c.id)).length + 1}
            />
          ) : paginated.map((claim, idx) => {
            const rowNum = (page - 1) * rowsPerPage + idx + 1;
            const client = resolveClaimClient(claim);
            const name   = client ? getName(client) : (claim.clientName || claim.claimant || "Unknown");
            const policy = getPolicy(claim.policyId || claim.policy_id);

            return (
              <tr
                key={claim.id}
                className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
              >
                {/* Checkbox */}
                <td className="w-9 2xl:w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                  <TableCheckbox
                    checked={selectedSet.has(claim.id)}
                    onChange={() => toggleSelect(claim.id)}
                  />
                </td>

                {/* # */}
                {visibleColumns.includes("rowNum") && (
                  <td
                    className="w-12 px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground tabular-nums overflow-hidden"
                    style={getColStyle("rowNum")}
                  >
                    <div className="truncate">{rowNum}</div>
                  </td>
                )}

                {/* Claim No. */}
                {visibleColumns.includes("claimNo") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm font-mono text-primary font-medium overflow-hidden"
                    style={getColStyle("claimNo")}
                    data-privacy="policy"
                  >
                    <div className="truncate">
                      <button
                        type="button"
                        onClick={() => handleOpenClient(claim, "claims")}
                        className="underline-offset-2 hover:underline cursor-pointer bg-transparent border-none p-0 text-inherit text-left font-mono truncate max-w-full"
                        title="View claim in client dossier"
                      >
                        {resolveClaimNumber(claim) || `CLM-${String(rowNum).padStart(6, "0")}`}
                      </button>
                    </div>
                  </td>
                )}

                {/* Client */}
                {visibleColumns.includes("client") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle overflow-hidden"
                    style={getColStyle("client")}
                    data-privacy="client"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenClient(claim, "overview")}
                      className="flex items-center gap-2.5 bg-transparent border-none p-0 cursor-pointer text-left group min-w-0 max-w-full"
                      title="Open client dossier"
                    >
                      <ClientAvatar name={name} photo={client?.photo || client?.profilePhoto} />
                      <span className="text-sm font-medium text-foreground truncate group-hover:text-primary group-hover:underline" title={name}>
                        {name}
                      </span>
                    </button>
                  </td>
                )}

                {/* Policy Type (Claim Incident & Policy Class) */}
                {visibleColumns.includes("policyType") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-foreground overflow-hidden"
                    style={getColStyle("policyType")}
                    data-privacy="policy"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-medium text-foreground truncate" title={resolveClaimPolicyType(claim)}>
                        {resolveClaimPolicyType(claim)}
                      </span>
                      {policy && (
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground truncate mt-0.5">
                          <span>{normalizePolicyTypeLabel(policy.policyType || "General Insurance")}</span>
                          <span>•</span>
                          <span className="font-mono font-medium text-foreground/90">{policy.policyNo || policy.policyNumber || "—"}</span>
                          {(policy.carrierPolicyNo || policy.data?.carrierPolicyNo || claim.carrierPolicyNo) && (
                            <div className="inline-flex items-center gap-1 shrink-0">
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-primary/10 text-primary border border-primary/20">
                                Carrier
                              </span>
                              <span className="font-mono text-muted-foreground truncate" title={policy.carrierPolicyNo || policy.data?.carrierPolicyNo || claim.carrierPolicyNo}>
                                {policy.carrierPolicyNo || policy.data?.carrierPolicyNo || claim.carrierPolicyNo}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                )}

                {/* Insurer */}
                {visibleColumns.includes("insurer") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground overflow-hidden"
                    style={getColStyle("insurer")}
                    data-privacy="insurer"
                  >
                    <div className="truncate" title={resolveClaimInsurer(claim)}>
                      {resolveClaimInsurer(claim)}
                    </div>
                  </td>
                )}

                {/* Claim Date */}
                {visibleColumns.includes("claimDate") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground overflow-hidden"
                    style={getColStyle("claimDate")}
                    data-privacy="date"
                  >
                    <div className="truncate font-medium text-foreground">
                      {fmtDate(claim.filedDate || claim.claimDate || claim.createdAt)}
                    </div>
                    {claim.lossDate && String(claim.lossDate).slice(0, 10) !== String(claim.filedDate || claim.claimDate).slice(0, 10) && (
                      <div className="text-[11px] text-muted-foreground/80 truncate">
                        Loss: {fmtDate(claim.lossDate)}
                      </div>
                    )}
                  </td>
                )}

                {/* Amount */}
                {visibleColumns.includes("amount") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm font-semibold text-primary tabular-nums overflow-hidden"
                    style={getColStyle("amount")}
                    data-privacy="amount"
                  >
                    <div className="truncate">
                      {fmt(claim.claimAmount ?? claim.amount ?? 0)}
                    </div>
                  </td>
                )}

                {/* Settled */}
                {visibleColumns.includes("settled") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm font-semibold text-green-500 tabular-nums overflow-hidden"
                    style={getColStyle("settled")}
                    data-privacy="amount"
                  >
                    <div className="truncate">
                      {fmt(claim.settledAmount ?? 0)}
                    </div>
                  </td>
                )}

                {/* Status Badge & Inline Quick Picker */}
                {visibleColumns.includes("status") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle overflow-hidden"
                    style={getColStyle("status")}
                  >
                    <CustomSelect
                      small
                      value={
                        STATUS_OPTIONS.includes(claim.status)
                          ? claim.status
                          : (/adjust|review/i.test(claim.status || "")
                              ? "Under Review"
                              : (/report|open/i.test(claim.status || "")
                                  ? "Submitted"
                                  : (/settl|paid/i.test(claim.status || "")
                                      ? "Settled"
                                      : (claim.status || "Submitted"))))
                      }
                      onChange={(s) => handleStatusChange(claim, s)}
                      options={STATUS_OPTIONS}
                    />
                  </td>
                )}

                {/* Actions */}
                {visibleColumns.includes("actions") && (
                  <td
                    className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-center overflow-hidden"
                    style={getColStyle("actions")}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const store = useAppStore.getState();
                          store.setPolicyDraft?.({
                            ...(store.policyDraft || {}),
                            editingClaim: claim,
                          });
                          setActivePage?.("AddClaim");
                        }}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Edit Claim"
                      >
                        <PencilSimple size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintClaim(claim)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Print Claim Voucher"
                      >
                        <Printer size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(claim)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30 transition-colors cursor-pointer"
                        title="Delete Claim (Governance Guard)"
                      >
                        <Trash size={15} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </TableShell>

        {/* Claim Governance & Retention Shield Modal */}
        <DeleteGuardModal
          isOpen={Boolean(deleteGuardClaim)}
          onClose={() => setDeleteGuardClaim(null)}
          entityType="claim"
          entity={deleteGuardClaim}
          onSuccess={async ({ action, id }) => {
            setSelected((s) => s.filter((x) => x !== id));
            setDeleteGuardClaim(null);
            await Promise.allSettled([
              refreshClaimKPIs?.(),
              loadClaimsPaged?.({
                page,
                pageSize: rowsPerPage,
                search: debouncedSearch,
                status: activeTab,
                sortBy,
              }),
              loadClaims?.(true),
            ]);
          }}
        />

      {/* ── Enterprise Export Customizer Modal ── */}
      <ExportCustomizerModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Claims to CSV"
        entityKey="claims"
        recordCount={selected.length > 0 && !selectAllMatching ? selected.length : (pagedClaims?.totalCount || claims.length)}
        isAllMatching={selectAllMatching || selected.length === 0}
        defaultFilename={"claims-register-" + new Date().toISOString().split("T")[0] + ".csv"}
        columns={claimExportColumns}
        sampleRows={filtered.slice(0, 50)}
        onExport={handlePerformExport}
      />
    </div>
  );
}