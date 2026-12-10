import React, { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  ShieldCheck,
  CheckCircle,
  Export,
  X,
  MagnifyingGlass,
  ArrowClockwise,
  User,
  CaretDown,
  CaretRight,
  Copy,
  Check,
  FileText,
  Key,
  Gear,
  Receipt,
  Users,
  Briefcase,
  Sliders,
  ArrowRight,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { exportCsv } from "../../utils/exportCsv.js";
import { formatDisplayDate } from "../../utils/formatDate.js";
import { RowsSelect } from "../ui/TableUI";
import useDebounce from "../../hooks/useDebounce";

const CATEGORIES = [
  { id: "ALL", label: "All Events" },
  { id: "AUTH", label: "Auth & Sessions", icon: Key },
  { id: "CLIENT", label: "Clients", icon: Users },
  { id: "POLICY", label: "Policies", icon: ShieldCheck },
  { id: "QUOTE", label: "Quotes", icon: Briefcase },
  { id: "FINANCE", label: "Accounting & Cash", icon: Receipt },
  { id: "CLAIM", label: "Claims", icon: FileText },
  { id: "SYSTEM", label: "Settings & System", icon: Gear },
];

const TIME_RANGES = [
  { id: "ALL", label: "All Time" },
  { id: "TODAY", label: "Today" },
  { id: "WEEK", label: "Last 7 Days" },
  { id: "MONTH", label: "Last 30 Days" },
];

const ACTION_LABELS = {
  USER_LOGGED_IN: "User Session Login",
  USER_LOGGED_OUT: "User Session Logout",
  CLIENT_CREATED: "Client Registered",
  CLIENT_UPDATED: "Profile Updated",
  CLIENT_DELETED: "Client Removed",
  CLIENT_ARCHIVED: "Client Archived",
  CLIENT_REACTIVATED: "Client Reactivated",
  POLICY_BOUND: "Policy Bound",
  POLICY_CREATED: "Policy Drafted",
  POLICY_UPDATED: "Policy Endorsed",
  POLICY_CANCELLED: "Policy Cancelled",
  POLICY_DELETED: "Policy Removed",
  QUOTE_CREATED: "Quote Drafted",
  QUOTE_BOUND: "Quote Bound",
  QUOTE_UPDATED: "Quote Revised",
  QUOTE_DELETED: "Quote Discarded",
  JOURNAL_POSTED: "Journal Posted",
  TRANSACTION_UPDATED: "Payment Settled",
  TRANSACTION_CREATED: "Receipt Issued",
  SETTINGS_UPDATED: "Settings Reconfigured",
  BACKUP_CREATED: "Backup Snapshot Saved",
  DATABASE_RESTORED: "Database Snapshot Restored",
  CLAIM_CREATED: "Claim Registered",
  CLAIM_UPDATED: "Claim Stage Updated",
  LEAD_CREATED: "Lead Ingested",
  LEAD_UPDATED: "Lead Converted",
  COMMISSION_UPDATED: "Commission Updated",
  COMMISSION_CREATED: "Commission Recorded",
  COMMISSION_RECONCILED: "Commission Reconciled",
};

const FIELD_LABEL_MAP = {
  id: "Record ID",
  clientId: "Client ID",
  client_id: "Client ID",
  clientName: "Client Name",
  client_name: "Client Name",
  policyId: "Policy Reference",
  policy_id: "Policy Reference",
  policyNumber: "Policy Number",
  policy_number: "Policy Number",
  status: "Payment / Record Status",
  receivedDate: "Received Date",
  received_date: "Received Date",
  amount: "Commission / Payment Amount",
  sourceRecordId: "Source Reference ID",
  source_record_id: "Source Reference ID",
  statementNo: "Statement Number",
  statement_no: "Statement Number",
  carrierId: "Carrier ID",
  carrier_id: "Carrier ID",
  carrierName: "Carrier Name",
  carrier_name: "Carrier Name",
  grossPremium: "Gross Written Premium",
  gross_premium: "Gross Written Premium",
  netPremium: "Net Premium",
  net_premium: "Net Premium",
  commissionRate: "Commission Rate %",
  commission_rate: "Commission Rate %",
  commissionAmt: "Commission Amount",
  commission_amt: "Commission Amount",
  taxAmount: "Tax Amount",
  tax_amount: "Tax Amount",
  totalDue: "Total Due",
  total_due: "Total Due",
  effectiveDate: "Inception / Effective Date",
  effective_date: "Inception / Effective Date",
  expiryDate: "Expiry Date",
  expiry_date: "Expiry Date",
  totalDebit: "Total Debit",
  total_debit: "Total Debit",
  totalCredit: "Total Credit",
  total_credit: "Total Credit",
  entryNumber: "Journal Reference",
  entry_number: "Journal Reference",
  quoteRef: "Quote Reference",
  quote_ref: "Quote Reference",
  description: "Description / Notes",
  reason: "Reason / Memo",
  count: "Records Affected",
  keys: "Settings Keys",
  updatedFields: "Updated Fields",
  changes: "Field Changes",
};

function humanizeFieldName(field) {
  if (!field) return "";
  const str = String(field).trim();
  if (FIELD_LABEL_MAP[str]) return FIELD_LABEL_MAP[str];
  return str
    .replace(/_/g, " ")
    .replace(/([A-Z])/g, " $1")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function resolveDetailedNarrative(log, meta, entityNameMap) {
  const action = String(log.actionType || "").toUpperCase();
  const actor = log.userId || "System";
  const clientName = (meta.clientId && entityNameMap.get(String(meta.clientId))) || meta.clientName || "";
  const policyRef = meta.policyNumber || meta.policyId || "";
  const entryRef = meta.entryNumber || meta.quoteRef || "";

  if (action === "COMMISSION_UPDATED" || action === "COMMISSION_RECONCILED") {
    const fieldsCount = Array.isArray(meta.updatedFields) ? meta.updatedFields.length : 0;
    const clientStr = clientName ? ` for client "${clientName}"` : "";
    const policyStr = policyRef ? ` on policy ${policyRef}` : "";
    const fieldsStr = fieldsCount > 0 ? ` (${fieldsCount} attribute${fieldsCount > 1 ? "s" : ""} modified)` : "";
    return `Commission ledger reconciled${policyStr}${clientStr} by ${actor}${fieldsStr}.`;
  }

  if (action === "JOURNAL_POSTED") {
    const total = meta.totalDebit ? ` with debit total ${meta.totalDebit}` : "";
    return `Financial journal entry ${entryRef || log.entityId || ""} posted into general ledger by ${actor}${total}.`;
  }

  if (action === "TRANSACTION_UPDATED" || action === "TRANSACTION_CREATED") {
    const amt = meta.amount ? ` of ${meta.amount}` : "";
    return `Cash / payment transaction${amt} recorded by ${actor}.`;
  }

  if (action === "SETTINGS_UPDATED") {
    const keysCount = Array.isArray(meta.keys) ? meta.keys.length : "";
    return `System workspace configuration updated across ${keysCount ? `${keysCount} settings keys` : "workspace settings"} by ${actor}.`;
  }

  if (action === "CLIENT_CREATED") {
    return `New client account registered for ${clientName || log.entityId || "client"} by ${actor}.`;
  }

  if (action === "CLIENT_UPDATED") {
    const changesCount = Array.isArray(meta.changes) ? meta.changes.length : (Array.isArray(meta.updatedFields) ? meta.updatedFields.length : 0);
    return `Client profile updated for ${clientName || log.entityId || "client"} by ${actor}${changesCount > 0 ? ` (${changesCount} fields updated)` : ""}.`;
  }

  if (action === "POLICY_BOUND") {
    return `Policy ${policyRef || log.entityId || ""} bound and issued into active ledger by ${actor}${clientName ? ` for ${clientName}` : ""}.`;
  }

  if (action === "POLICY_CREATED" || action === "POLICY_UPDATED") {
    return `Policy schedule ${policyRef || log.entityId || ""} updated by ${actor}${clientName ? ` for ${clientName}` : ""}.`;
  }

  if (action === "CLAIM_CREATED" || action === "CLAIM_UPDATED") {
    return `Claim docket registered / modified by ${actor}${policyRef ? ` against policy ${policyRef}` : ""}.`;
  }

  if (action === "USER_LOGGED_IN") {
    return `Operator session authenticated for ${actor}.`;
  }

  if (action === "USER_LOGGED_OUT") {
    return `Operator session terminated for ${actor}.`;
  }

  if (meta.description) return meta.description;
  if (meta.summary) return meta.summary;
  if (meta.note) return meta.note;

  const actionHuman = ACTION_LABELS[action] || action.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  const target = clientName || policyRef || log.entityId || "workspace";
  return `${actionHuman} operation recorded for ${target} by ${actor}.`;
}

function parseMetadata(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return { raw };
  }
}

function resolveEventBadge(actionType, entityType) {
  const normAction = String(actionType || "").toUpperCase();
  const normEntity = String(entityType || "").toUpperCase();
  const humanLabel = ACTION_LABELS[normAction] || normAction.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

  if (normAction.includes("BOUND") || normAction.includes("POSTED") || normAction.includes("SUCCESS") || normAction.includes("CREATED") || normAction.includes("LOGIN") || normAction.includes("REACTIVATED")) {
    return {
      bg: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
      dot: "bg-emerald-400",
      label: humanLabel,
    };
  }
  if (normAction.includes("UPDATED") || normAction.includes("EDITED") || normAction.includes("SYNC") || normAction.includes("SETTLE")) {
    return {
      bg: "bg-primary/15 text-primary border-primary/25",
      dot: "bg-primary",
      label: humanLabel,
    };
  }
  if (normAction.includes("CANCEL") || normAction.includes("DELETE") || normAction.includes("PURGE") || normAction.includes("ARCHIVE") || normAction.includes("DISCARD") || normAction.includes("FAIL")) {
    return {
      bg: "bg-rose-500/15 text-rose-400 border-rose-500/25",
      dot: "bg-rose-400",
      label: humanLabel,
    };
  }
  if (normEntity === "SETTINGS" || normEntity === "BACKUP" || normEntity === "MIGRATION") {
    return {
      bg: "bg-purple-500/15 text-purple-400 border-purple-500/25",
      dot: "bg-purple-400",
      label: humanLabel,
    };
  }
  return {
    bg: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
    label: humanLabel,
  };
}

function resolveEntityName(log, entityNameMap) {
  const meta = parseMetadata(log.metadata);
  const id = String(log.entityId || "").trim();

  // 1. Direct metadata name
  if (meta.clientName) return meta.clientName;
  if (meta.name && typeof meta.name === "string" && meta.name.trim() !== "") return meta.name;
  if (meta.policyNumber) return meta.policyNumber;
  if (meta.entryNumber) return meta.entryNumber;
  if (meta.quoteRef) return meta.quoteRef;

  // 2. Cross-reference meta.clientId or meta.policyId if available
  if (meta.clientId && entityNameMap.has(String(meta.clientId))) {
    const cName = entityNameMap.get(String(meta.clientId));
    if (meta.policyId) return `${cName} (${meta.policyId})`;
    return cName;
  }
  if (meta.policyId) {
    return meta.policyId;
  }

  // 3. Resolved from historical entity cache
  if (id && entityNameMap.has(id)) {
    return entityNameMap.get(id);
  }

  // 4. Fallback to readable reference
  if (log.entityType === "SETTINGS") return "Global Settings";
  if (log.entityType === "AUTH") return "User Authentication";
  if (id) {
    if (id.length > 18) {
      return `${id.slice(0, 8)}...${id.slice(-4)}`;
    }
    return id;
  }
  return "System Workspace";
}

function resolveFriendlyNote(log, entityNameMap) {
  const meta = parseMetadata(log.metadata);
  const action = log.actionType;
  const targetName = resolveEntityName(log, entityNameMap);

  if (meta.description) return meta.description;
  if (meta.summary) return meta.summary;
  if (meta.note) return meta.note;

  if (action === "USER_LOGGED_IN") {
    return `User authenticated into workspace (${log.userId || "admin"})`;
  }
  if (action === "JOURNAL_POSTED") {
    const dr = meta.totalDebit ? ` · Total: ${meta.totalDebit}` : "";
    return `Posted financial journal ${meta.entryNumber || ""}${dr}`;
  }
  if (action === "TRANSACTION_UPDATED") {
    const fields = Array.isArray(meta.updatedFields) ? ` (${meta.updatedFields.slice(0, 3).map(humanizeFieldName).join(", ")})` : "";
    const amt = meta.amount ? ` · Amount: ${meta.amount}` : "";
    return `Payment transaction settled${amt}${fields}`;
  }
  if (action === "COMMISSION_UPDATED" || action === "COMMISSION_RECONCILED") {
    const fields = Array.isArray(meta.updatedFields)
      ? meta.updatedFields.map(humanizeFieldName).slice(0, 3).join(", ")
      : "";
    const more = Array.isArray(meta.updatedFields) && meta.updatedFields.length > 3
      ? ` (+${meta.updatedFields.length - 3} more)`
      : "";
    const clientStr = meta.clientId && entityNameMap.has(String(meta.clientId))
      ? ` for ${entityNameMap.get(String(meta.clientId))}`
      : (targetName && targetName !== log.entityId && !targetName.includes("...") ? ` for ${targetName}` : "");
    const policyStr = meta.policyId || meta.policyNumber ? ` (${meta.policyId || meta.policyNumber})` : "";
    return `Commission ledger updated${clientStr}${policyStr}${fields ? `: ${fields}${more}` : ""}`;
  }
  if (action === "SETTINGS_UPDATED") {
    const count = Array.isArray(meta.keys) ? `${meta.keys.length} system configuration keys` : "system settings";
    return `Updated ${count}`;
  }
  if (action === "POLICY_BOUND") {
    return `Policy bound: ${meta.policyNumber || targetName || "New Policy"}`;
  }
  if (action === "CLIENT_CREATED") {
    return `Registered new client: ${targetName}`;
  }
  if (action === "CLIENT_DELETED") {
    return `Deleted client account: ${targetName}`;
  }
  if (action === "CLIENT_UPDATED") {
    if (Array.isArray(meta.changes) && meta.changes.length > 0) {
      const fieldNames = meta.changes.slice(0, 3).map((c) => c.label || humanizeFieldName(c.field)).join(", ");
      const more = meta.changes.length > 3 ? ` (+${meta.changes.length - 3} more)` : "";
      return `Updated ${targetName}: ${fieldNames}${more}`;
    }
    return `Profile updated for ${targetName}`;
  }
  if (action === "QUOTE_CREATED") {
    return `Quote proposal drafted: ${targetName}`;
  }

  if (Array.isArray(meta.updatedFields) && meta.updatedFields.length > 0) {
    const readable = meta.updatedFields.slice(0, 3).map(humanizeFieldName).join(", ");
    return `Updated ${meta.updatedFields.length} field(s) on ${targetName}: ${readable}${meta.updatedFields.length > 3 ? "..." : ""}`;
  }

  const actionHuman = ACTION_LABELS[action] || action;
  return `${actionHuman} · ${targetName}`;
}

export default function ActivityLogViewerModal({ isOpen, onClose = () => {} }) {
  if (!isOpen) return null;
  return <ActivityLogViewerModalContent isOpen={isOpen} onClose={onClose} />;
}

function ActivityLogViewerModalContent({ isOpen, onClose = () => {} }) {
  const getAuditLogs = useAppStore((s) => s.getAuditLogs);
  const clients = useAppStore((s) => s.clients) || [];
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedTimeRange, setSelectedTimeRange] = useState("ALL");
  const [expandedRowId, setExpandedRowId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [showRawJsonMap, setShowRawJsonMap] = useState({});
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAuditLogs?.({ limit: 1500 });
      setLogs(Array.isArray(res) ? res : []);
    } catch (err) {
      console.error("[ActivityLogViewerModal] Failed to fetch audit logs:", err);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [getAuditLogs]);

  useEffect(() => {
    if (isOpen) {
      fetchLogs();
    }
  }, [isOpen, fetchLogs]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Build high-speed historical entity resolution dictionary
  const entityNameMap = useMemo(() => {
    const map = new Map();

    // 1. Seed active clients from store
    for (const c of clients) {
      if (!c || !c.id) continue;
      const name = c.displayName || c.name || c.fullName || c.companyName;
      if (name) map.set(String(c.id), name);
      if (c.clientNumber) map.set(String(c.clientNumber), name);
    }

    // 2. Scan audit logs chronologically to reconstruct deleted/prior names
    for (const log of logs) {
      if (!log || !log.entityId) continue;
      const meta = parseMetadata(log.metadata);
      const name = meta.clientName || meta.name || meta.policyNumber || meta.entryNumber || meta.quoteRef;
      if (name && typeof name === "string" && name.trim() !== "") {
        map.set(String(log.entityId), name.trim());
      }
    }

    return map;
  }, [clients, logs]);

  // Filtering
  const filteredLogs = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();
    const now = Date.now();

    return logs.filter((log) => {
      // 1. Category Filter
      if (selectedCategory !== "ALL") {
        const ent = String(log.entityType || "").toUpperCase();
        if (selectedCategory === "AUTH" && ent !== "AUTH" && !log.actionType.includes("LOGIN") && !log.actionType.includes("LOGOUT")) return false;
        if (selectedCategory === "CLIENT" && ent !== "CLIENT") return false;
        if (selectedCategory === "POLICY" && ent !== "POLICY") return false;
        if (selectedCategory === "QUOTE" && ent !== "QUOTE") return false;
        if (selectedCategory === "FINANCE" && ent !== "TRANSACTION" && ent !== "JOURNAL" && ent !== "COMMISSION") return false;
        if (selectedCategory === "CLAIM" && ent !== "CLAIM") return false;
        if (selectedCategory === "SYSTEM" && ent !== "SETTINGS" && ent !== "BACKUP" && ent !== "MIGRATION" && ent !== "SYSTEM") return false;
      }

      // 2. Time Range Filter
      if (selectedTimeRange !== "ALL") {
        const ts = new Date(log.timestamp).getTime();
        if (Number.isFinite(ts)) {
          if (selectedTimeRange === "TODAY" && now - ts > 24 * 60 * 60 * 1000) return false;
          if (selectedTimeRange === "WEEK" && now - ts > 7 * 24 * 60 * 60 * 1000) return false;
          if (selectedTimeRange === "MONTH" && now - ts > 30 * 24 * 60 * 60 * 1000) return false;
        }
      }

      // 3. Search Filter
      if (term) {
        const actor = String(log.userId || "").toLowerCase();
        const action = String(log.actionType || "").toLowerCase();
        const entity = String(log.entityType || "").toLowerCase();
        const entityId = String(log.entityId || "").toLowerCase();
        const resolvedName = (entityNameMap.get(String(log.entityId || "")) || "").toLowerCase();
        const metaStr = typeof log.metadata === "string" ? log.metadata.toLowerCase() : JSON.stringify(log.metadata || "").toLowerCase();
        const friendly = resolveFriendlyNote(log, entityNameMap).toLowerCase();

        return (
          actor.includes(term) ||
          action.includes(term) ||
          entity.includes(term) ||
          entityId.includes(term) ||
          resolvedName.includes(term) ||
          metaStr.includes(term) ||
          friendly.includes(term)
        );
      }

      return true;
    });
  }, [logs, selectedCategory, selectedTimeRange, debouncedSearch, entityNameMap]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / rowsPerPage));
  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredLogs.slice(start, start + rowsPerPage);
  }, [filteredLogs, page, rowsPerPage]);

  const handleCopyJson = (log) => {
    try {
      const meta = parseMetadata(log.metadata);
      navigator.clipboard.writeText(JSON.stringify({ ...log, metadata: meta }, null, 2));
      setCopiedId(log.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleExportCsv = async () => {
    if (filteredLogs.length === 0) return;
    const exportRows = filteredLogs.map((log) => {
      const meta = parseMetadata(log.metadata);
      const targetName = resolveEntityName(log, entityNameMap);
      return {
        timestamp: log.timestamp,
        formattedTime: formatDisplayDate(log.timestamp),
        user: log.userId || "System",
        category: log.entityType,
        action: ACTION_LABELS[log.actionType] || log.actionType,
        targetRef: targetName,
        details: resolveFriendlyNote(log, entityNameMap),
        rawUuid: log.entityId || "—",
        metadata: JSON.stringify(meta),
      };
    });

    await exportCsv({
      filename: `pelsure_system_audit_log_${new Date().toISOString().slice(0, 10)}.csv`,
      columns: [
        { key: "formattedTime", label: "Date & Time" },
        { key: "user", label: "Actor / User" },
        { key: "category", label: "Category" },
        { key: "action", label: "Action Type" },
        { key: "targetRef", label: "Target / Entity" },
        { key: "details", label: "Audit Details" },
        { key: "rawUuid", label: "Entity UUID" },
        { key: "metadata", label: "Raw Metadata" },
      ],
      rows: exportRows,
    });
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/80 backdrop-blur-xs select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex flex-col w-full max-w-6xl h-[94vh] sm:h-[88vh] max-h-[900px] rounded-2xl border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        style={{ backgroundColor: "hsl(var(--card))" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── 1. Enterprise Header ── */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border shrink-0 bg-secondary/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary shrink-0 shadow-xs">
              <ShieldCheck size={22} weight="bold" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                <h2 className="text-sm sm:text-base font-semibold text-foreground tracking-tight whitespace-nowrap">
                  System Activity &amp; Audit Trail
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 whitespace-nowrap">
                  <CheckCircle size={13} weight="bold" />
                  <span>SQLite Ledger Verified</span>
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground border border-border whitespace-nowrap">
                  {logs.length} Total Records
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 truncate max-w-md sm:max-w-xl">
                Immutable chronological log of all workspace events, client mutations, bound policies, and journals.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="p-1.5 sm:p-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary border border-border transition-colors cursor-pointer"
              title="Refresh Audit Trail"
            >
              <ArrowClockwise size={15} weight="bold" className={loading ? "animate-spin text-primary" : ""} />
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredLogs.length === 0}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="Export filtered audit logs to RFC-4180 CSV"
            >
              <Export size={15} weight="bold" />
              <span className="hidden xs:inline">Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
              title="Close (Esc)"
            >
              <X size={18} weight="bold" />
            </button>
          </div>
        </div>

        {/* ── 2. Filters & Search Control Bar ── */}
        <div className="flex flex-col gap-2.5 px-4 sm:px-6 py-3 border-b border-border bg-card shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap sm:flex-nowrap">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search audit trail by client name, actor, action, reference ID, or payload..."
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={12} weight="bold" />
                </button>
              )}
            </div>

            {/* Time Range Pills */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-background border border-border shrink-0">
              {TIME_RANGES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTimeRange(t.id);
                    setPage(1);
                  }}
                  className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    selectedTimeRange === t.id
                      ? "bg-primary text-primary-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSel = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all shrink-0 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    isSel
                      ? "bg-primary/15 text-primary border border-primary/30 font-semibold"
                      : "bg-secondary/40 text-muted-foreground hover:text-foreground hover:bg-secondary border border-transparent"
                  }`}
                >
                  {Icon && <Icon size={13} weight={isSel ? "bold" : "regular"} />}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── 3. Table Container ── */}
        <div className="flex-1 overflow-auto bg-background/50">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-2">
              <ArrowClockwise size={24} weight="bold" className="animate-spin text-primary" />
              <p className="text-xs">Loading immutable audit ledger...</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-2 text-center p-6">
              <ShieldCheck size={36} weight="duotone" className="text-muted-foreground/60" />
              <p className="text-sm font-medium text-foreground">No audit records match the current filter</p>
              <p className="text-xs max-w-sm">
                Try clearing your search query or switching to &ldquo;All Events&rdquo; to view complete system activity.
              </p>
            </div>
          ) : (
            <div className="min-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead className="sticky top-0 z-10 bg-card border-b border-border shadow-xs text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th className="py-2.5 px-4 w-40 min-w-[130px]">Date &amp; Time</th>
                    <th className="py-2.5 px-4 w-36 min-w-[110px]">Actor / User</th>
                    <th className="py-2.5 px-4 w-44 min-w-[140px]">Event / Action</th>
                    <th className="py-2.5 px-4 w-48 min-w-[140px]">Target / Entity</th>
                    <th className="py-2.5 px-4 min-w-[240px]">Audit Note &amp; Summary</th>
                    <th className="py-2.5 px-4 w-12 text-center">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 text-xs text-foreground">
                  {paginatedLogs.map((log) => {
                    const isExpanded = expandedRowId === log.id;
                    const badge = resolveEventBadge(log.actionType, log.entityType);
                    const targetName = resolveEntityName(log, entityNameMap);
                    const note = resolveFriendlyNote(log, entityNameMap);
                    const meta = parseMetadata(log.metadata);
                    const hasChanges = Array.isArray(meta.changes) && meta.changes.length > 0;

                    return (
                      <React.Fragment key={log.id}>
                        <tr
                          onClick={() => setExpandedRowId(isExpanded ? null : log.id)}
                          className={`hover:bg-muted/20 transition-colors cursor-pointer ${
                            isExpanded ? "bg-muted/30" : ""
                          }`}
                        >
                          {/* Timestamp */}
                          <td className="py-2.5 px-4 whitespace-nowrap align-top font-mono text-[11px] text-muted-foreground">
                            {formatDisplayDate(log.timestamp)}
                          </td>

                          {/* Actor */}
                          <td className="py-2.5 px-4 align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="w-5 h-5 rounded-full bg-secondary flex items-center justify-center text-muted-foreground shrink-0 border border-border">
                                <User size={11} weight="bold" />
                              </span>
                              <span className="truncate max-w-[120px] font-medium text-foreground" title={log.userId}>
                                {log.userId || "System"}
                              </span>
                            </div>
                          </td>

                          {/* Event Badge */}
                          <td className="py-2.5 px-4 align-top">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.bg}`}>
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${badge.dot}`} />
                              <span className="truncate max-w-[140px]">{badge.label}</span>
                            </span>
                          </td>

                          {/* Target Reference */}
                          <td className="py-2.5 px-4 align-top">
                            <div className="flex flex-col min-w-0">
                              <span className="font-semibold text-foreground truncate max-w-[160px]" title={targetName}>
                                {targetName}
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[140px]">
                                {log.entityType} {log.entityId ? `· ${log.entityId.slice(0, 8)}...` : ""}
                              </span>
                            </div>
                          </td>

                          {/* Audit Details */}
                          <td className="py-2.5 px-4 align-top">
                            <p className="text-foreground leading-relaxed line-clamp-2">
                              {note}
                            </p>
                          </td>

                          {/* Details Accordion Chevron */}
                          <td className="py-2.5 px-4 align-top text-center">
                            <span className="text-muted-foreground hover:text-foreground inline-flex items-center justify-center w-6 h-6 rounded-md hover:bg-secondary">
                              {isExpanded ? <CaretDown size={14} weight="bold" /> : <CaretRight size={14} weight="bold" />}
                            </span>
                          </td>
                        </tr>

                        {/* Expanded Clean Details & Diff Drawer */}
                        {isExpanded && (() => {
                          const resolvedClientName = meta.clientName ||
                            (meta.clientId && entityNameMap.get(String(meta.clientId))) ||
                            (log.entityType === "CLIENT" && targetName !== log.entityId ? targetName : null);
                          const resolvedPolicyRef = meta.policyNumber || meta.policyId || (log.entityType === "POLICY" && targetName !== log.entityId ? targetName : null);
                          const detailedNarrative = resolveDetailedNarrative(log, meta, entityNameMap);
                          const isRawOpen = !!showRawJsonMap[log.id];

                          // Build clean de-duplicated metadata properties list (flat, no nested boxes)
                          const properties = [];
                          properties.push({ label: "Event Type", value: badge.label });
                          properties.push({ label: "Target Entity", value: targetName });
                          properties.push({ label: "Actor / Operator", value: log.userId || "System" });
                          properties.push({
                            label: "Timestamp",
                            value: `${formatDisplayDate(log.timestamp)} · ${log.timestamp?.includes("T") ? log.timestamp.split("T")[1].slice(0, 8) : ""}`
                          });

                          if (resolvedClientName && resolvedClientName !== targetName) {
                            properties.push({ label: "Related Client", value: resolvedClientName });
                          }
                          if (resolvedPolicyRef && resolvedPolicyRef !== targetName) {
                            properties.push({ label: "Related Policy", value: resolvedPolicyRef });
                          }
                          if (meta.amount) {
                            properties.push({ label: "Amount", value: String(meta.amount) });
                          }
                          if (meta.totalDebit) {
                            properties.push({ label: "Total Debit", value: String(meta.totalDebit) });
                          }
                          if (meta.totalCredit) {
                            properties.push({ label: "Total Credit", value: String(meta.totalCredit) });
                          }
                          if (meta.statementNo) {
                            properties.push({ label: "Statement Number", value: String(meta.statementNo) });
                          }
                          if (meta.reason) {
                            properties.push({ label: "Memo / Reason", value: String(meta.reason) });
                          }

                          const alreadyShownKeys = new Set([
                            "clientId", "client_id", "clientName", "client_name",
                            "policyId", "policy_id", "policyNumber", "policy_number",
                            "amount", "totalDebit", "total_debit", "totalCredit", "total_credit",
                            "statementNo", "statement_no", "reason", "entryNumber", "entry_number",
                            "updatedFields", "changes",
                            "description", "summary", "note",
                          ]);

                          for (const [k, v] of Object.entries(meta)) {
                            if (alreadyShownKeys.has(k)) continue;
                            if (v === undefined || v === null || v === "") continue;
                            const strVal = typeof v === "object" ? JSON.stringify(v) : String(v);
                            if (strVal === targetName || strVal === log.entityId) continue;
                            properties.push({
                              label: humanizeFieldName(k),
                              value: strVal,
                            });
                          }

                          return (
                            <tr className="bg-muted/30 border-b border-border">
                              <td colSpan={6} className="px-4 py-4 sm:px-6 sm:py-5">
                                <div className="flex flex-col gap-3.5 rounded-xl border border-border/60 bg-card/60 p-4 sm:p-5">
                                  {/* Header Row: Title, ID & Copy Button */}
                                  <div className="flex items-center justify-between border-b border-border/50 pb-3 flex-wrap gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className={`w-2 h-2 rounded-full ${badge.dot}`} />
                                      <span className="text-xs font-semibold text-foreground">
                                        {badge.label}
                                      </span>
                                      <span className="text-xs text-muted-foreground">·</span>
                                      <span className="text-xs font-mono text-muted-foreground truncate max-w-[280px]">
                                        {log.entityType} {targetName && targetName !== log.entityType ? `(${targetName})` : ""}
                                      </span>
                                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground/80 ml-1">
                                        ID: {log.id ? `${log.id.slice(0, 8)}...${log.id.slice(-4)}` : "—"}
                                      </span>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleCopyJson(log);
                                      }}
                                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-secondary hover:bg-secondary/80 text-foreground border border-border flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                                      title="Copy event payload"
                                    >
                                      {copiedId === log.id ? (
                                        <>
                                          <Check size={12} weight="bold" className="text-emerald-400" />
                                          <span className="text-emerald-400 font-semibold">Copied!</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy size={12} weight="bold" />
                                          <span>Copy</span>
                                        </>
                                      )}
                                    </button>
                                  </div>

                                  {/* Clean Concise Narrative (Subtle accent line, NO BOXES) */}
                                  <div className="text-xs text-foreground/90 pl-3 border-l-2 border-primary/60 leading-relaxed py-0.5">
                                    {detailedNarrative}
                                  </div>

                                  {/* Unified Flat Metadata Grid (NO BOXES, NO BORDERS) */}
                                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-6 gap-y-3 pt-1">
                                    {properties.map((p, idx) => (
                                      <div key={idx} className="min-w-0">
                                        <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                                          {p.label}
                                        </span>
                                        <span className="text-xs font-medium text-foreground mt-0.5 block truncate" title={p.value}>
                                          {p.value}
                                        </span>
                                      </div>
                                    ))}
                                  </div>

                                  {/* Updated Attributes Tags (Clean subtle pills, only if present) */}
                                  {Array.isArray(meta.updatedFields) && meta.updatedFields.length > 0 && (
                                    <div className="pt-2 border-t border-border/40 flex items-center gap-2 flex-wrap">
                                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider shrink-0">
                                        Updated Fields:
                                      </span>
                                      <div className="flex flex-wrap gap-1.5">
                                        {meta.updatedFields.map((field, i) => (
                                          <span
                                            key={i}
                                            className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-primary/10 text-primary border border-primary/20"
                                          >
                                            {humanizeFieldName(field)}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Field Changes Comparison Table (only if changes recorded) */}
                                  {hasChanges && (
                                    <div className="pt-2 border-t border-border/40">
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">
                                        Field Changes ({meta.changes.length})
                                      </span>
                                      <div className="rounded-lg border border-border/60 overflow-hidden">
                                        <table className="w-full text-left text-xs bg-background/50">
                                          <thead className="bg-muted/40 text-[10px] uppercase text-muted-foreground border-b border-border/60">
                                            <tr>
                                              <th className="py-1.5 px-3">Field</th>
                                              <th className="py-1.5 px-3">Previous</th>
                                              <th className="py-1.5 px-3">New</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/40">
                                            {meta.changes.map((ch, idx) => (
                                              <tr key={idx} className="hover:bg-muted/10">
                                                <td className="py-1.5 px-3 font-medium text-foreground whitespace-nowrap">
                                                  {ch.label || humanizeFieldName(ch.field)}
                                                </td>
                                                <td className="py-1.5 px-3 font-mono text-[11px] text-rose-400/90 whitespace-nowrap">
                                                  {String(ch.from || "—")}
                                                </td>
                                                <td className="py-1.5 px-3 font-mono text-[11px] text-emerald-400 whitespace-nowrap">
                                                  {String(ch.to || "—")}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}

                                  {/* Subtle Collapsible Raw JSON Link */}
                                  <div className="pt-2 border-t border-border/40 flex items-center justify-between text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => setShowRawJsonMap((prev) => ({ ...prev, [log.id]: !prev[log.id] }))}
                                      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      {isRawOpen ? <CaretDown size={12} weight="bold" /> : <CaretRight size={12} weight="bold" />}
                                      <span>{isRawOpen ? "Hide Raw Payload" : "View Raw Payload (JSON)"}</span>
                                    </button>
                                    <span className="text-muted-foreground/60 font-mono text-[10px]">
                                      {log.id}
                                    </span>
                                  </div>

                                  {isRawOpen && (
                                    <pre className="p-3 rounded-lg bg-background text-[11px] font-mono text-foreground/80 overflow-x-auto max-h-48 border border-border/60">
                                      {JSON.stringify(meta, null, 2)}
                                    </pre>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })()}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── 4. Footer & Pagination ── */}
        <div className="flex flex-col sm:flex-row items-center justify-between px-4 sm:px-6 py-2.5 sm:py-3 border-t border-border bg-card shrink-0 gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>
              Showing {filteredLogs.length === 0 ? 0 : (page - 1) * rowsPerPage + 1}–
              {Math.min(page * rowsPerPage, filteredLogs.length)} of {filteredLogs.length} events
            </span>
          </div>

          <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap">
            <RowsSelect
              value={rowsPerPage}
              onChange={(v) => {
                setRowsPerPage(Number(v));
                setPage(1);
              }}
              options={[15, 25, 50, 100]}
            />

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-2.5 py-1 text-xs rounded-md bg-secondary hover:bg-secondary/80 text-foreground border border-border disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="px-2 text-xs font-medium text-foreground whitespace-nowrap">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-2.5 py-1 text-xs rounded-md bg-secondary hover:bg-secondary/80 text-foreground border border-border disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
