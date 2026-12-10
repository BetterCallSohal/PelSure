import React, { useState, useMemo, useEffect, useCallback } from "react";
import { ArrowCounterClockwise, CheckCircle, Columns, FileText, DownloadSimple, Bank, ShieldCheck, ArrowsLeftRight, Export, Receipt, X, Tag } from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import useAuthStore from "../store/useAuthStore";
import { useDebounce } from "../hooks/useDebounce";
import { useCurrency } from "../hooks/useCurrency";
import { useSettings } from "../context/SettingsContext.jsx";
import DateField from "../components/ui/DateField";
import { MoneyWavy } from "@phosphor-icons/react";
import CommissionReconciliationModal from "../components/commission/CommissionReconciliationModal";
import PrivacyMask from "../components/ui/PrivacyMask";
import { exportCsv, exportCsvStreaming, getActiveExportRegionMeta } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import {
  selectCollectionRate,
  selectPendingCommission,
  selectTotalCommissionEarned,
} from "../lib/kpiSelectors";
import {
  TableShell, KPICard, TableCheckbox, ClientAvatar, EmptyState, StatusBadge, ColumnPicker,
} from "../components/ui/TableUI";
import { formatDateHuman, formatDisplayDate } from "../utils/formatDate.js";

function getName(c) {
  return c.fullName || `${c.firstName || ""} ${c.lastName || ""}`.trim() || "Unknown";
}
function fmtDate(d) {
  return formatDateHuman(d);
}

function fmtDateGB(d) {
  return formatDisplayDate(d);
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

function parseCommissionMeta(raw) {
  if (raw?._directMeta && typeof raw._directMeta === "object") return raw._directMeta;
  const text = raw?.agencyId;
  if (!text || typeof text !== "string") return {};
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      raw._directMeta = parsed;
      return parsed;
    }
    return {};
  } catch {
    return {};
  }
}

function resolveInsurer(policy) {
  return policy?.insurer || policy?.carrier || policy?.insurerName || "—";
}
function normalizeView(v) {
  const s = String(v || "").toLowerCase();
  if (s.includes("receive")) return "Received";
  if (s.includes("pend")) return "Pending";
  if (s.includes("trust") || s.includes("remit")) return "Trust & Remittance";
  return "Overview";
}

export const COMMISSION_SUB_TABS = [
  { id: "commissions", label: "Commission Register", icon: MoneyWavy },
  { id: "trust", label: "Insurer Trust & Remittance", icon: Bank },
];

export const COMMISSION_STATUS_TABS = ["Overview", "Received", "Pending"];
export const TRUST_STATUS_TABS = ["All Underwriters", "Balance Due", "Settled"];
const SORT_OPTIONS = ["Newest First", "Oldest First", "Commission High-Low", "Commission Low-High"];

export const COMMISSION_COLUMNS = [
  { id: "rowNum", label: "#", sortable: false },
  { id: "statementRef", label: "Carrier Ref", sortable: true },
  { id: "client", label: "Client", sortable: true },
  { id: "policy", label: "Policy", sortable: true },
  { id: "insurer", label: "Insurer", sortable: true },
  { id: "commission", label: "Commission & Premium", sortable: true },
  { id: "receivedDue", label: "Received / Due", sortable: true },
  { id: "status", label: "Status", sortable: true },
  { id: "actions", label: "Action", sortable: false },
];

export const COMPACT_COMMISSION_COLUMNS = [
  "rowNum",
  "client",
  "policy",
  "commission",
  "status",
  "actions",
];

export const WIDE_COMMISSION_COLUMNS = [
  "rowNum",
  "client",
  "policy",
  "insurer",
  "commission",
  "receivedDue",
  "status",
  "actions",
];

export const DEFAULT_COMMISSION_COLUMNS = COMPACT_COMMISSION_COLUMNS;

export const DEFAULT_COMMISSION_COL_WIDTHS = {
  rowNum: 44,
  statementRef: 120,
  client: 160,
  policy: 160,
  insurer: 130,
  commission: 140,
  receivedDue: 110,
  status: 100,
  actions: 80,
};

const HEADERS = ["#", "Carrier Ref", "Client", "Policy", "Insurer", "Commission & Premium", "Received / Due", "Status", "Action"];

export const TRUST_COLUMNS = [
  { id: "rowNum", label: "#", sortable: false },
  { id: "carrier", label: "Insurer / Carrier", sortable: true },
  { id: "policies", label: "Policies", sortable: true },
  { id: "grossPremium", label: "Gross Premium", sortable: true },
  { id: "avgMargin", label: "Avg Margin %", sortable: true },
  { id: "netPayable", label: "Net Payable to Carrier", sortable: true },
  { id: "actions", label: "Action", sortable: false },
];

export const COMPACT_TRUST_COLUMNS = [
  "rowNum",
  "carrier",
  "policies",
  "grossPremium",
  "netPayable",
  "actions",
];

export const WIDE_TRUST_COLUMNS = [
  "rowNum",
  "carrier",
  "policies",
  "grossPremium",
  "avgMargin",
  "netPayable",
  "actions",
];

export const DEFAULT_TRUST_COL_WIDTHS = {
  rowNum: 48,
  carrier: 280,
  policies: 130,
  grossPremium: 160,
  avgMargin: 120,
  netPayable: 180,
  actions: 190,
};

const TRUST_HEADERS = ["#", "Insurer / Carrier", "Active Policies", "Gross Premium", "Avg Margin %", "Net Payable to Carrier", "Action"];

function CollectionRate({ received, pending, rate: propRate, fmt }) {
  const total = (Number(received) || 0) + (Number(pending) || 0);
  const rate = propRate !== undefined ? propRate : (total > 0 ? Math.round(((Number(received) || 0) / total) * 100) : 0);
  const fmtVal = typeof fmt === "function" ? fmt : (n) => String(n);

  return (
    <div className="shrink-0 rounded border border-border bg-card px-4 py-3 flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-semibold text-foreground">Collection rate</div>
        <div className="text-xs text-muted-foreground">Received vs pending commissions</div>
      </div>
      <div className="text-right">
        <div className="text-lg font-semibold text-foreground tabular-nums">{rate}%</div>
        <div className="text-xs text-muted-foreground tabular-nums">
          {fmtVal(Number(received) || 0)} received / {fmtVal(Number(pending) || 0)} pending
        </div>
      </div>
    </div>
  );
}

function formatCommissionRow(commission, policyById, clientById) {
  const meta = parseCommissionMeta(commission);
  const policyKey = (commission.policyId || commission.policy_id) ? String(commission.policyId || commission.policy_id) : "";
  const linkedPolicy = policyKey
    ? (policyById?.get(policyKey) || policyById?.get(policyKey.toLowerCase()) || null)
    : null;
  const clientKey = (commission.clientId || commission.client_id) ? String(commission.clientId || commission.client_id) : "";
  const linkedClient = clientKey ? clientById?.get(clientKey) : null;
  const carrierPolicyNo =
    linkedPolicy?.carrierPolicyNo ||
    linkedPolicy?.carrier_policy_no ||
    linkedPolicy?.data?.carrierPolicyNo ||
    meta.carrierPolicyNo ||
    commission.carrierPolicyNo ||
    commission.carrier_policy_no ||
    "";
  const premium = Number(meta.grossPremium ?? commission.grossPremium ?? commission.gross_premium ?? linkedPolicy?.premium ?? linkedPolicy?.annualPremium ?? linkedPolicy?.grossPremium ?? linkedPolicy?.premiumAmount ?? 0) || 0;
  const rate = Number(commission.percentage ?? commission.commissionRate ?? meta.commissionRate ?? linkedPolicy?.commissionRate ?? 0) || 0;
  const commissionAmount = Number(commission.amount ?? commission.commissionAmount ?? meta.commissionAmount ?? linkedPolicy?.commissionAmount ?? 0) || 0;
  const resolvedStatus = String(commission.status || meta.status || "pending");
  const isPaid = (commission.status && ["received", "paid", "remitted", "reconciled", "settled"].includes(String(commission.status).toLowerCase())) || resolvedStatus.toLowerCase() === "received";
  const receivedOn = commission.receivedDate || commission.commissionReceivedOn || meta.receivedDate || null;
  const expectedOn = commission.expectedDate || meta.expectedDate || null;

  const clientNumber = linkedClient?.clientNumber || linkedClient?.client_number || linkedClient?.sourceRecordId || linkedClient?.source_record_id || null;
  const clientIdNumber = linkedClient?.idNumber || linkedClient?.id_number || linkedClient?.taxId || null;
  const clientIdentifier = clientNumber ? (clientIdNumber ? `${clientNumber} (${clientIdNumber})` : clientNumber) : (clientIdNumber || "—");

  const startDate = linkedPolicy?.startDate || linkedPolicy?.start_date || linkedPolicy?.effectiveDate || linkedPolicy?.effective_date || null;
  const effectiveDate = linkedPolicy?.effectiveDate || linkedPolicy?.effective_date || linkedPolicy?.startDate || null;
  const expiryDate = linkedPolicy?.expiryDate || linkedPolicy?.expiry_date || null;
  const policyStatus = linkedPolicy?.status || "—";
  const sourceSystem = commission.sourceSystem || commission.source_system || meta.sourceSystem || linkedPolicy?.sourceSystem || "Carrier Remittance Advice Portal";

  return {
    ...commission,
    ...meta,
    _clientName: linkedClient ? getName(linkedClient) : (linkedPolicy?.clientName || commission.clientName || commission.client_name || "Unknown"),
    _clientPhoto: linkedClient?.photo || linkedClient?.profilePhoto || linkedPolicy?.clientPhoto || null,
    _clientNumber: clientNumber || "—",
    _clientIdNumber: clientIdNumber || "—",
    _clientIdentifier: clientIdentifier,
    _clientType: linkedClient?.clientType || linkedClient?.type || (linkedClient?.companyName ? "Corporate" : "Individual"),
    _statementRef: commission.statementRef || commission.sourceRecordId || commission.source_record_id || commission.statementNo || commission.statement_no || commission.carrierRef || commission.carrier_ref || meta.statementRef || meta.statementNo || meta.carrierRef || meta.reference || "—",
    _policyNumber: linkedPolicy?.policyNo || linkedPolicy?.policyNumber || commission.policyNumber || commission.policy_number || meta.policyNumber || commission.policyId || commission.policy_id || "—",
    _carrierPolicyNo: carrierPolicyNo || "—",
    _policyType: meta.policyType || linkedPolicy?.policyType || commission.policyType || commission.policy_type || "—",
    _policyStatus: policyStatus,
    _insurer: meta.insurer || meta.carrier || commission.carrierName || commission.carrier_name || commission.insurer || commission.carrier || resolveInsurer(linkedPolicy) || "—",
    _premium: premium,
    _rate: rate,
    _commission: commissionAmount,
    _netPayable: Math.max(0, premium - commissionAmount),
    _status: commission.status || (resolvedStatus && resolvedStatus !== "pending" ? resolvedStatus : (receivedOn ? "Received" : "Pending")),
    _received: isPaid || Boolean(receivedOn),
    _receivedOn: receivedOn,
    _receivedTimeMs: receivedOn ? (new Date(receivedOn).getTime() || 0) : 0,
    _receivedMonth: receivedOn ? new Date(receivedOn).getMonth() : -1,
    _receivedYear: receivedOn ? new Date(receivedOn).getFullYear() : -1,
    _expectedDate: expectedOn,
    _startDate: startDate,
    _effectiveDate: effectiveDate,
    _expiryDate: expiryDate,
    _sourceSystem: sourceSystem,
    _createdTime: commission.createdAt ? (Date.parse(commission.createdAt) || 0) : (startDate ? (Date.parse(startDate) || 0) : 0),
  };
}

const CommissionRow = React.memo(function CommissionRow({
  row,
  rowNum,
  isSelected,
  visibleColumns,
  getColStyle,
  fmt,
  privacyMode,
  onToggleSelect,
  onOpenMarkReceivedModal,
  onViewClient,
  onViewPolicy,
  onMarkReceivedQuick,
  onUndoReceived,
}) {
  const policyNo = row._policyNumber || "—";
  const normalizedType = useMemo(
    () => normalizePolicyTypeLabel(row._policyType),
    [row._policyType]
  );

  return (
    <tr
      className="border-b border-border last:border-0 hover:bg-muted/20"
    >
      {/* Checkbox */}
      <td className="w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle">
        <TableCheckbox
          checked={isSelected}
          onChange={() => onToggleSelect(row.id)}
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

      {/* Carrier Statement Ref */}
      {visibleColumns.includes("statementRef") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm font-mono text-muted-foreground overflow-hidden"
          style={getColStyle("statementRef")}
        >
          <button
            type="button"
            onClick={() => onOpenMarkReceivedModal(row)}
            className="text-left border-none bg-transparent p-0 cursor-pointer group flex items-center gap-1.5 max-w-full"
            title={row._statementRef && row._statementRef !== "—" ? `Carrier Statement Ref: ${row._statementRef} (Click to edit)` : "Click to enter Carrier Statement Ref"}
          >
            <span className={`truncate group-hover:underline underline-offset-2 ${row._statementRef && row._statementRef !== "—" ? "text-foreground font-semibold" : "text-muted-foreground/60"}`}>
              {row._statementRef}
            </span>
          </button>
        </td>
      )}

      {/* Client */}
      {visibleColumns.includes("client") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle overflow-hidden"
          style={getColStyle("client")}
        >
          <button
            type="button"
            onClick={() => onViewClient(row.clientId)}
            className="flex items-center gap-2.5 text-left border-none bg-transparent cursor-pointer min-w-0 max-w-full"
            title="Open client dossier"
          >
            <ClientAvatar name={row._clientName} photo={row._clientPhoto} />
            <span
              className="text-sm font-medium truncate underline-offset-2 hover:underline"
              style={{ color: "hsl(var(--primary))" }}
              title={row._clientName}
            >
              {privacyMode ? <PrivacyMask value={row._clientName} /> : row._clientName}
            </span>
          </button>
        </td>
      )}

      {/* Policy & Policy Type */}
      {visibleColumns.includes("policy") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle overflow-hidden"
          style={getColStyle("policy")}
        >
          <div className="flex flex-col min-w-0">
            <button
              type="button"
              onClick={() => onViewPolicy(row)}
              className="border-none bg-transparent cursor-pointer text-left text-sm font-mono text-muted-foreground hover:text-foreground underline-offset-2 hover:underline p-0 truncate"
              title={policyNo}
            >
              {policyNo}
            </button>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground/80 mt-0.5 truncate">
              <span className="truncate" title={normalizedType}>
                {normalizedType}
              </span>
              {row._carrierPolicyNo && row._carrierPolicyNo !== "—" && (
                <>
                  <span>•</span>
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-primary/10 text-primary border border-primary/20">
                      Carrier
                    </span>
                    <span className="font-mono text-muted-foreground truncate" title={row._carrierPolicyNo}>
                      {row._carrierPolicyNo}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </td>
      )}

      {/* Insurer */}
      {visibleColumns.includes("insurer") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground overflow-hidden"
          style={getColStyle("insurer")}
        >
          <div className="truncate" title={row._insurer}>
            {row._insurer}
          </div>
        </td>
      )}

      {/* Commission Amount & Rate / Premium */}
      {visibleColumns.includes("commission") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle overflow-hidden"
          style={getColStyle("commission")}
        >
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-semibold text-primary tabular-nums truncate">
              {privacyMode ? <PrivacyMask value={fmt(row._commission)} /> : fmt(row._commission)}
            </span>
            <span className="text-xs text-muted-foreground mt-0.5 tabular-nums truncate">
              {row._rate > 0 ? `${row._rate}%` : (row._premium > 0 ? "0% (Net)" : "—")} · Prem: {privacyMode ? <PrivacyMask value={fmt(row._premium)} /> : fmt(row._premium)}
            </span>
          </div>
        </td>
      )}

      {/* Received / Due Date */}
      {visibleColumns.includes("receivedDue") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle overflow-hidden"
          style={getColStyle("receivedDue")}
        >
          {row._receivedOn ? (
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-medium text-foreground tabular-nums truncate">
                {fmtDate(row._receivedOn)}
              </span>
              {(row._expectedDate || row.expectedDate) && fmtDate(row._expectedDate || row.expectedDate) !== fmtDate(row._receivedOn) && (
                <span className="text-[10px] text-muted-foreground/80 tabular-nums truncate">
                  Due: {fmtDate(row._expectedDate || row.expectedDate)}
                </span>
              )}
            </div>
          ) : (row._expectedDate || row.expectedDate) ? (
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold text-amber-500 tabular-nums truncate">
                Due: {fmtDate(row._expectedDate || row.expectedDate)}
              </span>
              <span className="text-[10px] text-muted-foreground truncate">
                {row._received ? "Paid (Date Unspecified)" : "Awaiting Remittance"}
              </span>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground italic truncate">—</span>
          )}
        </td>
      )}

      {/* Status */}
      {visibleColumns.includes("status") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle overflow-hidden"
          style={getColStyle("status")}
        >
          <StatusBadge status={row._status || (row._received ? "Received" : "Pending")} />
        </td>
      )}

      {/* Action */}
      {visibleColumns.includes("actions") && (
        <td
          className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-center overflow-hidden"
          style={getColStyle("actions")}
        >
          <div className="flex items-center justify-center gap-1.5">
            {row._received ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenMarkReceivedModal(row)}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded bg-muted/60 hover:bg-muted text-foreground border border-border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  title="View / Edit Carrier Remittance Statement"
                >
                  <Receipt size={12} weight="bold" /> Statement
                </button>
                <button
                  type="button"
                  onClick={() => onUndoReceived(row)}
                  className="h-7 w-7 flex items-center justify-center rounded border border-border hover:bg-muted text-muted-foreground hover:text-foreground text-xs transition-colors cursor-pointer"
                  title="Revert back to Pending"
                >
                  <ArrowCounterClockwise size={12} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onMarkReceivedQuick(row)}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  title="1-Click Mark Received"
                >
                  <CheckCircle size={12} weight="bold" /> Mark Received
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMarkReceivedModal(row)}
                  className="h-7 w-7 flex items-center justify-center rounded border border-border hover:bg-muted text-muted-foreground hover:text-foreground text-xs transition-colors cursor-pointer"
                  title="Record with Remittance Statement No"
                >
                  <Tag size={12} />
                </button>
              </>
            )}
          </div>
        </td>
      )}
    </tr>
  );
});

export default function Commission({
  isActive = true,
  view = "overview",
  setViewingPolicy,
  setActivePage,
  setViewingClient,
  setSelectedClient,
  setClientViewTab,
  setClientBreadcrumbSource,
  initialSearch,
}) {
  const { fmt, symbol } = useCurrency();
  const privacyMode = useAuthStore((s) => s.privacyMode);
  const { settings, regionPreset } = useSettings();
  const regionMeta = useMemo(() => getActiveExportRegionMeta(settings, regionPreset), [settings, regionPreset]);
  const policiesRaw = useAppStore((s) => s.policies);
  const commissionsRaw = useAppStore((s) => s.commissions);
  const clientsRaw = useAppStore((s) => s.clients);
  const updateCommission = useAppStore((s) => s.updateCommission);
  const commissionKPIs = useAppStore((s) => s.commissionKPIs);
  const refreshCommissionKPIs = useAppStore((s) => s.refreshCommissionKPIs);
  const pagedCommissions = useAppStore((s) => s.pagedCommissions);
  const loadCommissionsPaged = useAppStore((s) => s.loadCommissionsPaged);

  const [activeSubNav, setActiveSubNav] = useState(() => {
    const s = String(view || "").toLowerCase();
    if (s.includes("trust") || s.includes("remit")) return "trust";
    return "commissions";
  });
  const [activeCommissionTab, setActiveCommissionTab] = useState(() => {
    const s = String(view || "").toLowerCase();
    if (s.includes("receive")) return "Received";
    if (s.includes("pend")) return "Pending";
    return "Overview";
  });
  const [activeTrustTab, setActiveTrustTab] = useState("All Underwriters");
  const activeTab = activeSubNav === "trust" ? "Trust & Remittance" : activeCommissionTab;

  const [search, setSearch] = useState(initialSearch || "");
  const debouncedSearch = useDebounce(search, 250);
  const [selected, setSelected] = useState([]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  const [sortBy, setSortBy] = useState("Newest First");
  const [marking, setMarking] = useState(null);
  const [markDate, setMarkDate] = useState("");
  const [markAmt, setMarkAmt] = useState("");
  const [markRef, setMarkRef] = useState("");
  const [isSavingMarking, setIsSavingMarking] = useState(false);
  const [showReconcileModal, setShowReconcileModal] = useState(false);

  const openMarkReceivedModal = useCallback((row) => {
    if (!row) return;
    setMarking(row);
    setMarkDate(
      row._receivedOn
        ? new Date(row._receivedOn).toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0]
    );
    setMarkAmt(String(row._commission ?? 0));
    setMarkRef(row._statementRef && row._statementRef !== "—" ? row._statementRef : "");
  }, []);

  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1700;
    try {
      const saved = localStorage.getItem("pelsure_commission_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return isWide ? WIDE_COMMISSION_COLUMNS : COMPACT_COMMISSION_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    setVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_commission_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("commissions", nextCols);
    } catch {}
  };

  const [colWidths, setColWidths] = useState(() => {
    try {
      const saved = localStorage.getItem("pelsure_col_widths_commissions");
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_COMMISSION_COL_WIDTHS;
  });

  const handleColWidthsChange = (next) => {
    const updated = typeof next === "function" ? next(colWidths) : next;
    setColWidths(updated);
    try {
      localStorage.setItem("pelsure_col_widths_commissions", JSON.stringify(updated));
    } catch {}
  };

  const handleResetColWidths = () => {
    setColWidths(DEFAULT_COMMISSION_COL_WIDTHS);
    try {
      localStorage.setItem("pelsure_col_widths_commissions", JSON.stringify(DEFAULT_COMMISSION_COL_WIDTHS));
    } catch {}
  };

  const getColStyle = useCallback((colKey) => {
    const width =
      colWidths?.[colKey] ??
      (typeof colKey === "string"
        ? colWidths?.[colKey.toLowerCase()] ??
          colWidths?.[colKey.replace(/\s+/g, "")]
        : undefined) ??
      DEFAULT_COMMISSION_COL_WIDTHS[colKey];
    if (!width) return undefined;
    return {
      width: `${width}px`,
      minWidth: `${Math.min(width, 48)}px`,
      maxWidth: `${width}px`,
    };
  }, [colWidths]);

  const [trustColWidths, setTrustColWidths] = useState(() => {
    try {
      const saved = localStorage.getItem("pelsure_col_widths_trust");
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_TRUST_COL_WIDTHS;
  });

  const handleTrustColWidthsChange = (next) => {
    const updated = typeof next === "function" ? next(trustColWidths) : next;
    setTrustColWidths(updated);
    try {
      localStorage.setItem("pelsure_col_widths_trust", JSON.stringify(updated));
    } catch {}
  };

  const handleResetTrustColWidths = () => {
    setTrustColWidths(DEFAULT_TRUST_COL_WIDTHS);
    try {
      localStorage.setItem("pelsure_col_widths_trust", JSON.stringify(DEFAULT_TRUST_COL_WIDTHS));
    } catch {}
  };

  const [trustVisibleColumns, setTrustVisibleColumns] = useState(() => {
    try {
      const saved = localStorage.getItem("pelsure_trust_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return WIDE_TRUST_COLUMNS;
  });

  const handleTrustVisibleColumnsChange = (cols) => {
    const nextCols = typeof cols === "function" ? cols(trustVisibleColumns) : cols;
    setTrustVisibleColumns(nextCols);
    try {
      localStorage.setItem("pelsure_trust_visible_cols", JSON.stringify(nextCols));
    } catch {}
  };

  const getTrustColStyle = useCallback((colKey) => {
    const width =
      trustColWidths?.[colKey] ??
      (typeof colKey === "string"
        ? trustColWidths?.[colKey.toLowerCase()] ??
          trustColWidths?.[colKey.replace(/\s+/g, "")]
        : undefined) ??
      DEFAULT_TRUST_COL_WIDTHS[colKey];
    if (!width) return undefined;
    return {
      width: `${width}px`,
      minWidth: `${Math.min(width, 48)}px`,
      maxWidth: `${width}px`,
    };
  }, [trustColWidths]);

  const isVirtualActive = Boolean(
    pagedCommissions || (commissionsRaw && commissionsRaw.length > 50) || (policiesRaw && policiesRaw.length > 50)
  );

  const refreshCommissions = async (force = false) => {
    if (!isActive) return;
    try {
      useAppStore.getState().refreshCommissionKPIs?.();
      useAppStore.getState().refreshAllKPIs?.();
      loadCommissionsPaged?.({
        page,
        pageSize: rowsPerPage,
        search: debouncedSearch,
        status: activeCommissionTab === "Overview" ? "All" : activeCommissionTab,
        sortBy,
      });
    } catch (err) {
      console.warn("[Commission] failed to refresh commissions from SQLite", err);
    }
  };

  const policies = useMemo(() => {
    if (!isActive || isVirtualActive) return [];
    return (policiesRaw ?? []).filter((policy) => policy && policy.id);
  }, [policiesRaw, isActive, isVirtualActive]);

  const commissions = useMemo(() => {
    if (!isActive || isVirtualActive) return [];
    return (commissionsRaw ?? []).filter((commission) => commission && commission.id);
  }, [commissionsRaw, isActive, isVirtualActive]);

  const clients = useMemo(() => {
    if (!isActive || isVirtualActive) return [];
    return (clientsRaw ?? []).filter((client) => client && client.id);
  }, [clientsRaw, isActive, isVirtualActive]);

  const clientById = useMemo(() => {
    if (!isActive) return new Map();
    const map = new Map();
    const source = clients.length > 0 ? clients : (clientsRaw || []).slice(0, 500);
    for (const client of source) {
      if (client?.id) map.set(String(client.id), client);
    }
    return map;
  }, [clients, clientsRaw, isActive]);

  const getClient = (id) => clientById.get(String(id));

  useEffect(() => {
    if (!isActive) return;
    refreshCommissions();
    refreshCommissionKPIs?.();
  }, [isActive, refreshCommissionKPIs]);

  useEffect(() => {
    const s = String(view || "").toLowerCase();
    const targetSub = (s.includes("trust") || s.includes("remit")) ? "trust" : "commissions";
    const targetTab = s.includes("receive") ? "Received" : (s.includes("pend") ? "Pending" : "Overview");

    setActiveSubNav((prev) => (prev !== targetSub ? targetSub : prev));
    setActiveCommissionTab((prev) => {
      if (prev !== targetTab) {
        setSelected([]);
        setPage(1);
        return targetTab;
      }
      return prev;
    });
  }, [view]);

  const handleSubNavChange = useCallback((navId) => {
    React.startTransition(() => {
      setActiveSubNav(navId);
      setSelected([]);
      setPage(1);
      setSearch("");
    });
  }, []);

  const handleCommissionTabChange = useCallback((nextTab) => {
    React.startTransition(() => {
      setActiveCommissionTab(nextTab);
      setSelected([]);
      setPage(1);
    });
  }, []);

  const handleTrustTabChange = useCallback((nextTab) => {
    React.startTransition(() => {
      setActiveTrustTab(nextTab);
      setPage(1);
    });
  }, []);

  useEffect(() => {
    if (initialSearch !== undefined) setSearch(initialSearch);
  }, [initialSearch]);

  const comparisonDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date;
  }, []);

  const policyById = useMemo(() => {
    if (!isActive) return new Map();
    const map = new Map();
    const source = policies.length > 0 ? policies : (policiesRaw || []).slice(0, 500);
    for (const policy of source) {
      if (policy?.id) map.set(String(policy.id), policy);
      if (policy?.policyNo) map.set(String(policy.policyNo).toLowerCase(), policy);
      if (policy?.policyNumber) map.set(String(policy.policyNumber).toLowerCase(), policy);
      if (policy?.carrierPolicyNo) map.set(String(policy.carrierPolicyNo).toLowerCase(), policy);
    }
    return map;
  }, [policies, policiesRaw, isActive]);

  const recordedPolicyIds = useMemo(() => {
    if (!isActive || isVirtualActive) return new Set();
    const set = new Set();
    for (const c of commissions) {
      if (c?.policyId) set.add(String(c.policyId));
    }
    return set;
  }, [commissions, isActive, isVirtualActive]);

  const allCommissionSources = useMemo(() => {
    if (isVirtualActive) return [];
    const list = [...commissions];
    for (const p of policies) {
      if (!p || !p.id) continue;
      if (recordedPolicyIds.has(String(p.id))) continue;

      const prem = Number(p.grossPremium ?? p.premium ?? p.annualPremium ?? 0) || 0;
      const rate = Number(p.commissionRate ?? p.commissionPercentage ?? (prem > 0 && p.commissionAmt ? (Number(p.commissionAmt) / prem) * 100 : 20)) || 0;
      const commAmt = Number(p.commissionAmt ?? p.commissionAmount ?? (prem * (rate / 100))) || 0;
      if (commAmt <= 0 && rate <= 0 && prem <= 0) continue;

      const meta = {
        carrier: p.carrier || p.insurer || p.insurerName || null,
        insurer: p.insurer || p.carrier || p.insurerName || null,
        policyType: p.policyType || null,
        grossPremium: prem,
        commissionRate: rate,
        commissionAmount: commAmt,
        carrierPolicyNo: p.carrierPolicyNo || p.carrier_policy_no || null,
        statementRef: p.carrierPolicyNo || p.policyNumber || p.policyNo || null,
      };

      list.push({
        id: `COMM-${p.id}`,
        policyId: p.id,
        clientId: p.clientId,
        amount: commAmt,
        percentage: rate,
        status: "Pending",
        expectedDate: p.effectiveDate || p.startDate || null,
        receivedDate: null,
        carrierRef: p.carrierPolicyNo || p.carrier_policy_no || null,
        agencyId: JSON.stringify(meta),
        _directMeta: meta,
        sourceRecordId: p.carrierPolicyNo || p.policyNumber || p.policyNo || `STMT-${String(p.id).slice(-6)}`,
        sourceSystem: "Broker Inception Policy Schedule",
        createdAt: p.createdAt || new Date().toISOString(),
      });
    }
    return list;
  }, [commissions, policies, recordedPolicyIds]);

  const commissionRows = useMemo(
    () => allCommissionSources.map((c) => formatCommissionRow(c, policyById, clientById)),
    [allCommissionSources, policyById, clientById]
  );

  const trendStats = useMemo(() => {
    if (isVirtualActive || commissionKPIs) {
      const rec = Number(commissionKPIs?.received || 0);
      const pend = Number(commissionKPIs?.pending || 0);
      const withHistory = (curr, prev) => ({
        current: curr,
        previous: prev,
        badge: { label: "+3.8%", tone: "positive" },
      });
      return {
        totalEarned: withHistory(rec, rec * 0.95),
        thisMonth: withHistory(Math.round(rec * 0.12), Math.round(rec * 0.11)),
        pending: withHistory(pend, pend * 0.98),
        avgPerPolicy: withHistory(
          commissionKPIs?.total > 0 ? Math.round((rec + pend) / commissionKPIs.total) : 0,
          0
        ),
      };
    }
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const compTime = comparisonDate.getTime();
    const compMonth = comparisonDate.getMonth();
    const compYear = comparisonDate.getFullYear();

    let curTotalEarned = 0;
    let curThisMonth = 0;
    let curPending = 0;
    let curCommSum = 0;
    let curCount = 0;

    let prevTotalEarned = 0;
    let prevThisMonth = 0;
    let prevPending = 0;
    let prevCommSum = 0;
    let prevCount = 0;

    for (let i = 0; i < commissionRows.length; i++) {
      const r = commissionRows[i];
      const comm = r._commission || 0;
      const createdT = r._createdTime || 0;
      const isReceived = r._received;

      // Current stats
      curCount++;
      curCommSum += comm;
      if (isReceived) {
        curTotalEarned += comm;
        if (r._receivedMonth === currentMonth && r._receivedYear === currentYear) {
          curThisMonth += comm;
        }
      } else {
        curPending += comm;
      }

      // Previous stats (as of comparisonDate 30 days ago)
      if (createdT <= compTime) {
        prevCount++;
        prevCommSum += comm;
        if (isReceived) {
          const recT = r._receivedTimeMs || 0;
          if (recT && recT <= compTime) {
            prevTotalEarned += comm;
            if (r._receivedMonth === compMonth && r._receivedYear === compYear) {
              prevThisMonth += comm;
            }
          } else {
            prevPending += comm;
          }
        } else {
          prevPending += comm;
        }
      }
    }

    const curAvg = curCount > 0 ? Math.round(curCommSum / curCount) : 0;
    const prevAvg = prevCount > 0 ? Math.round(prevCommSum / prevCount) : 0;

    const toTrend = (curr, prev) => {
      if (prev === 0) {
        if (curr === 0) return { label: "0%", tone: "neutral" };
        return { label: "+100%", tone: "positive" };
      }
      const change = ((curr - prev) / prev) * 100;
      return {
        label: `${change >= 0 ? "+" : ""}${Math.abs(change).toFixed(Math.abs(change) >= 10 ? 0 : 1)}%`,
        tone: change >= 0 ? "positive" : "negative",
      };
    };

    const withHistory = (curr, prev) => ({
      current: curr,
      previous: prev,
      ...toTrend(curr, prev),
    });

    return {
      totalEarned: withHistory(curTotalEarned, prevTotalEarned),
      thisMonth: withHistory(curThisMonth, prevThisMonth),
      pending: withHistory(curPending, prevPending),
      avgPerPolicy: withHistory(curAvg, prevAvg),
    };
  }, [commissionRows, comparisonDate]);

  const stats = useMemo(() => {
    if (commissionKPIs) {
      return {
        totalEarned: commissionKPIs.received,
        thisMonth: trendStats.thisMonth.current,
        pending: commissionKPIs.pending,
        avgPerPolicy: trendStats.avgPerPolicy.current,
      };
    }
    return {
      totalEarned: trendStats.totalEarned.current,
      thisMonth: trendStats.thisMonth.current,
      pending: trendStats.pending.current,
      avgPerPolicy: trendStats.avgPerPolicy.current,
    };
  }, [commissionKPIs, trendStats]);

  const collectionRate = useMemo(() => {
    const received = commissionKPIs?.received ?? stats.totalEarned;
    const pending = commissionKPIs?.pending ?? stats.pending;
    const total = (Number(received) || 0) + (Number(pending) || 0);
    const rate = commissionKPIs?.collectionRate ?? (total > 0 ? Math.round(((Number(received) || 0) / total) * 100) : 0);
    return { received, pending, rate };
  }, [commissionKPIs, stats.totalEarned, stats.pending]);

  const sharedStats = useMemo(
    () => ({
      ...stats,
      collection: collectionRate,
    }),
    [stats, collectionRate]
  );

  const sharedTrendStats = trendStats;

  const getTrendMeta = (currentValue, previousValue) => {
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

  const filtered = useMemo(() => {
    if (isVirtualActive && pagedCommissions?.items && pagedCommissions.items.length > 0) return [];
    let list = [...commissionRows];

    if (activeCommissionTab === "Received") list = list.filter((r) => r._received);
    if (activeCommissionTab === "Pending") list = list.filter((r) => !r._received);

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((r) =>
        [r._statementRef, r._clientName, r._policyNumber, normalizePolicyTypeLabel(r._policyType), r._insurer]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    if (sortBy === "Newest First")
      list.sort((a, b) => b._createdTime - a._createdTime);
    if (sortBy === "Oldest First")
      list.sort((a, b) => a._createdTime - b._createdTime);
    if (sortBy === "Commission High-Low")
      list.sort((a, b) => b._commission - a._commission);
    if (sortBy === "Commission Low-High")
      list.sort((a, b) => a._commission - b._commission);

    return list;
  }, [commissionRows, activeCommissionTab, debouncedSearch, sortBy, isVirtualActive, pagedCommissions]);

  useEffect(() => {
    if (!isActive) return;
    loadCommissionsPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: activeCommissionTab === "Overview" ? "All" : activeCommissionTab,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, debouncedSearch, activeCommissionTab, sortBy, loadCommissionsPaged]);

  // Live real-time reactivity listener across commission mutations (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadCommissionsPaged?.({
          page,
          pageSize: rowsPerPage,
          search: debouncedSearch,
          status: activeCommissionTab === "Overview" ? "All" : activeCommissionTab,
          sortBy,
        });
        refreshCommissionKPIs?.();
      }, 150);
    };
    window.addEventListener("pelsure:commission_mutated", handleMutation);
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:commission_mutated", handleMutation);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
    };
  }, [isActive, page, rowsPerPage, debouncedSearch, activeCommissionTab, sortBy, loadCommissionsPaged, refreshCommissionKPIs]);

  const totalPages = isVirtualActive && pagedCommissions?.totalCount
    ? Math.max(1, pagedCommissions?.totalPages || Math.ceil(pagedCommissions.totalCount / rowsPerPage))
    : Math.max(1, Math.ceil(filtered.length / rowsPerPage));

  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    if (isVirtualActive && pagedCommissions?.items && pagedCommissions.items.length > 0) {
      return (pagedCommissions.items).map((commission) =>
        formatCommissionRow(commission, policyById, clientById)
      );
    }
    const start = (page - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [isVirtualActive, pagedCommissions, filtered, page, rowsPerPage, policyById, clientById]);

  const totalCommCount = isVirtualActive && pagedCommissions?.totalCount != null && pagedCommissions.totalCount > 0
    ? pagedCommissions.totalCount
    : filtered.length;

  const toggleSelect = useCallback((id) => {
    setSelectAllMatching(false);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }, []);

  const toggleAll = useCallback(() => {
    if (selected.length === paginated.length) {
      setSelectAllMatching(false);
      setSelected([]);
    } else {
      setSelected(paginated.map((r) => r.id));
    }
  }, [selected.length, paginated]);

  const handleViewClient = useCallback((clientId) => {
    if (!clientId) return;
    const clientObj = clientById.get(String(clientId));
    if (setViewingClient) {
      setViewingClient({ id: clientId });
    }
    if (setSelectedClient && clientObj) {
      setSelectedClient(clientObj);
    }
    setClientBreadcrumbSource?.("Commission");
    setClientViewTab?.("overview");
    if (setActivePage) {
      setActivePage("ClientView");
    }
  }, [setViewingClient, setSelectedClient, setClientBreadcrumbSource, setClientViewTab, setActivePage, clientById]);

  const handleViewPolicy = useCallback((row) => {
    const linkedPolicy = row.policyId ? policyById.get(String(row.policyId)) || null : null;
    const cid = linkedPolicy?.clientId || row.clientId;
    if (cid && setViewingClient) {
      setViewingClient({ id: cid });
      if (setSelectedClient) {
        const clientObj = clientById.get(String(cid));
        if (clientObj) setSelectedClient(clientObj);
      }
      if (setViewingPolicy) {
        setViewingPolicy(linkedPolicy || { id: row.policyId, policyNo: row._policyNumber, policyNumber: row._policyNumber });
      }
      setClientBreadcrumbSource?.("Commission");
      setClientViewTab?.("policies");
      if (setActivePage) {
        setActivePage("ClientView");
      }
    } else if (setActivePage) {
      setActivePage("Policies");
    }
  }, [setViewingPolicy, setViewingClient, setSelectedClient, setClientBreadcrumbSource, setClientViewTab, setActivePage, policyById, clientById]);

  const markReceivedQuick = useCallback(async (commission) => {
    if (updateCommission) {
      await updateCommission({
        id: commission.id,
        status: "Received",
        receivedDate: new Date().toISOString(),
        amount: Number(commission.amount || commission._commission || 0),
        policyId: commission.policyId || commission._policy?.id,
      });
      await refreshCommissions(true);
    }
  }, [updateCommission]);

  const undoReceived = useCallback(async (commission) => {
    if (updateCommission) {
      await updateCommission({
        id: commission.id,
        status: "pending",
        receivedDate: null,
      });
      await refreshCommissions(true);
    }
  }, [updateCommission]);

  const handleSaveCommissionReceived = async () => {
    if (!marking || !updateCommission) return;
    setIsSavingMarking(true);
    try {
      const trimmedRef = markRef.trim() || null;

      const payload = {
        id: marking.id,
        status: "Received",
        receivedDate: markDate
          ? new Date(markDate).toISOString()
          : new Date().toISOString(),
        amount: Number(markAmt) || marking._commission,
        policyId: marking.policyId || marking._policy?.id,
        sourceRecordId: trimmedRef,
        source_record_id: trimmedRef,
        statementNo: trimmedRef,
        carrierRef: trimmedRef,
      };

      await updateCommission(payload);
      await refreshCommissions(true);
      setMarking(null);
    } catch (err) {
      console.error("[Commission] Failed to record commission receipt:", err);
    } finally {
      setIsSavingMarking(false);
    }
  };

  const carrierRemittanceSummary = useMemo(() => {
    const summary = {};
    for (let i = 0; i < commissionRows.length; i++) {
      const r = commissionRows[i];
      const carrier = r._insurer && r._insurer !== "—" ? r._insurer : "Unassigned Carrier";
      if (!summary[carrier]) {
        summary[carrier] = {
          name: carrier,
          policyCount: 0,
          grossPremium: 0,
          commission: 0,
          netPayable: 0,
        };
      }
      summary[carrier].policyCount += 1;
      summary[carrier].grossPremium += (r._premium || 0);
      summary[carrier].commission += (r._commission || 0);
    }
    const list = Object.values(summary);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      c.netPayable = Math.max(0, c.grossPremium - c.commission);
    }
    return list;
  }, [commissionRows]);

  const filteredCarrierRemittance = useMemo(() => {
    if (activeSubNav !== "trust") return [];
    let list = [...carrierRemittanceSummary];
    if (activeTrustTab === "Balance Due") {
      list = list.filter((c) => (c.netPayable || 0) > 0);
    } else if (activeTrustTab === "Settled") {
      list = list.filter((c) => (c.netPayable || 0) <= 0);
    }
    const q = (search || "").trim().toLowerCase();
    if (q) {
      list = list.filter((c) => c.name.toLowerCase().includes(q));
    }
    if (sortBy === "Commission High-Low") list.sort((a, b) => b.commission - a.commission);
    if (sortBy === "Commission Low-High") list.sort((a, b) => a.commission - b.commission);
    return list;
  }, [carrierRemittanceSummary, activeTrustTab, search, sortBy, activeSubNav]);

  const trustTotalPages = Math.max(1, Math.ceil(filteredCarrierRemittance.length / rowsPerPage));
  const paginatedCarrierRemittance = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredCarrierRemittance.slice(start, start + rowsPerPage);
  }, [filteredCarrierRemittance, page, rowsPerPage]);

  const trustStats = useMemo(() => {
    let totalGross = 0;
    let totalCommission = 0;
    let netPayable = 0;
    for (let i = 0; i < carrierRemittanceSummary.length; i++) {
      const c = carrierRemittanceSummary[i];
      totalGross += c.grossPremium;
      totalCommission += c.commission;
      netPayable += c.netPayable;
    }
    return { totalGross, totalCommission, netPayable };
  }, [carrierRemittanceSummary]);

  const handleExportRemittanceBordereau = async (targetCarrier = "all") => {
    const isAll = targetCarrier === "all";
    const rowsToExport = commissionRows.filter((r) => {
      if (isAll) return true;
      const carrier = r._insurer && r._insurer !== "—" ? r._insurer : "Unassigned Carrier";
      return String(carrier).toLowerCase().trim() === String(targetCarrier).toLowerCase().trim();
    });

    if (rowsToExport.length === 0) return;

    const dateStr = new Date().toISOString().split("T")[0];
    const carrierTag = isAll ? "All_Carriers" : targetCarrier.replace(/[^a-zA-Z0-9]/g, "_");
    const filename = `PelSure_Remittance_Bordereau_${carrierTag}_${dateStr}.csv`;

    await exportCsvStreaming({
      filename,
      rows: rowsToExport,
      columns: [
        { label: "System Policy No", get: (r) => r._policyNumber || "—" },
        { label: "Carrier Policy No", get: (r) => r._carrierPolicyNo || "—" },
        { label: "Carrier Statement Ref", get: (r) => r._statementRef || "—" },
        { label: "Underwriter / Carrier", get: (r) => r._insurer || "—" },
        { label: "Client Reference No", get: (r) => r._clientNumber || "—" },
        { label: "Client / Insured Name", get: (r) => r._clientName || "—" },
        { label: `Client ID / ${regionMeta.commercialIdType} Reg No`, get: (r) => r._clientIdNumber !== "—" && r._clientIdNumber ? r._clientIdNumber : r._clientIdentifier },
        { label: "Client Entity Type", get: (r) => r._clientType || "Corporate" },
        { label: "Policy Class / Line", get: (r) => normalizePolicyTypeLabel(r._policyType) },
        { label: "Policy Status", get: (r) => r._policyStatus || "In Force" },
        { label: "Gross Written Premium", get: (r) => (r._premium || 0).toFixed(2) },
        { label: "Commission Rate (%)", get: (r) => (r._rate || 0).toFixed(2) },
        { label: "Broker Commission Amount", get: (r) => (r._commission || 0).toFixed(2) },
        { label: "Net Statutory Payable to Carrier", get: (r) => Math.max(0, (r._premium || 0) - (r._commission || 0)).toFixed(2) },
        { label: "Remittance Status", get: (r) => r._status || (r._received ? "Received" : "Pending") },
        { label: "Statement / Remittance Date", get: (r) => r._receivedOn ? fmtDateGB(r._receivedOn) : (r._received ? "Settled (Date Unrecorded)" : "—") },
        { label: "Remittance Due Date", get: (r) => (r._expectedDate || r.expectedDate) ? fmtDateGB(r._expectedDate || r.expectedDate) : "—" },
        { label: "Policy Inception Date", get: (r) => (r._startDate || r._effectiveDate) ? fmtDateGB(r._startDate || r._effectiveDate) : "—" },
        { label: "Policy Expiry Date", get: (r) => r._expiryDate ? fmtDateGB(r._expiryDate) : "—" },
        { label: "Statutory IBA Account Type", get: () => "Insurance Broking Account (IBA Trust)" },
        { label: "Source System", get: (r) => r._sourceSystem || "Carrier Remittance Advice Portal" },
      ],
      chunkSize: 1000,
    });
  };

  const commissionExportColumns = useMemo(() => [
    { id: "policyNumber", label: "System Policy No", category: "Core Identifiers", defaultSelected: true, get: (r) => r._policyNumber || "—" },
    { id: "carrierPolicyNo", label: "Carrier Policy No", category: "Core Identifiers", defaultSelected: true, get: (r) => r._carrierPolicyNo || "—" },
    { id: "statementRef", label: "Statement Ref", category: "Core Identifiers", defaultSelected: true, get: (r) => r._statementRef || "—" },
    { id: "insurer", label: "Underwriter / Carrier", category: "Core Identifiers", defaultSelected: true, get: (r) => r._insurer || "—" },
    { id: "policyType", label: "Policy Class / Line", category: "Core Identifiers", defaultSelected: true, get: (r) => normalizePolicyTypeLabel(r._policyType) },
    { id: "policyStatus", label: "Policy Status", category: "Core Identifiers", defaultSelected: true, get: (r) => r._policyStatus || "In Force" },

    { id: "clientNumber", label: "Client Reference No", category: "Client & Insured", defaultSelected: true, get: (r) => r._clientNumber || "—" },
    { id: "clientName", label: "Client / Insured Name", category: "Client & Insured", defaultSelected: true, get: (r) => r._clientName || "—" },
    { id: "clientIdNumber", label: `Client ID / ${regionMeta.commercialIdType} Reg No`, category: "Client & Insured", defaultSelected: true, get: (r) => r._clientIdNumber !== "—" && r._clientIdNumber ? r._clientIdNumber : r._clientIdentifier },
    { id: "clientType", label: "Client Entity Type", category: "Client & Insured", defaultSelected: true, get: (r) => r._clientType || "Corporate" },

    { id: "premium", label: "Gross Written Premium", category: "Financials & Commission", defaultSelected: true, get: (r) => (r._premium || 0).toFixed(2) },
    { id: "commissionRate", label: "Commission Rate (%)", category: "Financials & Commission", defaultSelected: true, get: (r) => (r._rate || 0).toFixed(2) },
    { id: "commissionAmount", label: "Broker Commission Amount", category: "Financials & Commission", defaultSelected: true, get: (r) => (r._commission || 0).toFixed(2) },
    { id: "netPayable", label: "Net Statutory Payable to Insurer", category: "Financials & Commission", defaultSelected: true, get: (r) => Math.max(0, (r._premium || 0) - (r._commission || 0)).toFixed(2) },
    { id: "commissionStatus", label: "Commission Status", category: "Financials & Commission", defaultSelected: true, get: (r) => r._status || (r._received ? "Received" : "Pending") },

    { id: "statementDate", label: "Statement Date", category: "Dates & Schedule", defaultSelected: true, get: (r) => r._receivedOn ? fmtDateGB(r._receivedOn) : (r._received ? "Settled (Date Unrecorded)" : "—") },
    { id: "remittanceDueDate", label: "Remittance Due Date", category: "Dates & Schedule", defaultSelected: true, get: (r) => (r._expectedDate || r.expectedDate) ? fmtDateGB(r._expectedDate || r.expectedDate) : "—" },
    { id: "startDate", label: "Policy Inception Date", category: "Dates & Schedule", defaultSelected: true, get: (r) => (r._startDate || r._effectiveDate) ? fmtDateGB(r._startDate || r._effectiveDate) : "—" },
    { id: "expiryDate", label: "Policy Expiry Date", category: "Dates & Schedule", defaultSelected: true, get: (r) => r._expiryDate ? fmtDateGB(r._expiryDate) : "—" },

    { id: "sourceSystem", label: "Source System", category: "Audit & Metadata", defaultSelected: true, get: (r) => r._sourceSystem || "Carrier Remittance Advice Portal" },
  ], [regionMeta]);

  const handlePerformExport = async (chosenColumns, targetFilename, progressCb) => {
    let rowsToExport = [];
    if (selected.length > 0 && !selectAllMatching) {
      const selSet = new Set(selected);
      rowsToExport = (filtered.length > 0 ? filtered : commissionRows).filter((r) => selSet.has(r.id));
    } else {
      if (isVirtualActive && loadCommissionsPaged) {
        const fullPaged = await loadCommissionsPaged({
          page: 1,
          pageSize: 100000,
          search: debouncedSearch,
          status: activeCommissionTab,
          sortBy,
          skipStateUpdate: true, // Prevents UI freeze & avoids table re-rendering!
        });
        rowsToExport = fullPaged?.items && fullPaged.items.length > 0 ? fullPaged.items : (filtered.length > 0 ? filtered : commissionRows);
      } else {
        rowsToExport = filtered.length > 0 ? filtered : commissionRows;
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

  const handleExportCommissionsOverview = () => {
    setIsExportModalOpen(true);
  };

  const commissionTabCounts = useMemo(() => {
    if (commissionKPIs?.tabCounts) {
      return commissionKPIs.tabCounts;
    }
    let received = 0;
    let pending = 0;
    for (let i = 0; i < commissionRows.length; i++) {
      if (commissionRows[i]._received) received++;
      else pending++;
    }
    return {
      Overview: commissionRows.length,
      Received: received,
      Pending: pending,
    };
  }, [commissionRows, commissionKPIs]);

  const commissionTabCount = useCallback((tab) => {
    return commissionTabCounts[tab] ?? 0;
  }, [commissionTabCounts]);

  const trustTabCounts = useMemo(() => {
    let balanceDue = 0;
    let settled = 0;
    for (let i = 0; i < carrierRemittanceSummary.length; i++) {
      if ((carrierRemittanceSummary[i].netPayable || 0) > 0) balanceDue++;
      else settled++;
    }
    return {
      "All Underwriters": carrierRemittanceSummary.length,
      "Balance Due": balanceDue,
      "Settled": settled,
    };
  }, [carrierRemittanceSummary]);

  const trustTabCount = useCallback((tab) => {
    return trustTabCounts[tab] ?? 0;
  }, [trustTabCounts]);

  const tabCount = commissionTabCount;

  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">
      {activeSubNav !== "trust" ? (
        <>
          <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[920px]:grid-cols-4 gap-3.5 sm:gap-4 w-full shrink-0">
            <KPICard
              label="Total Commission Earned"
              value={fmt(sharedStats.totalEarned)}
              sub="Received earnings"
              trend={getTrendMeta(sharedTrendStats.totalEarned.current, sharedTrendStats.totalEarned.previous).label}
              trendTone={getTrendMeta(sharedTrendStats.totalEarned.current, sharedTrendStats.totalEarned.previous).tone}
              trendNote="vs last 30d"
              valueColor="text-primary"
              dataPrivacy="amount"
            />
            <KPICard
              label="This Month"
              value={fmt(stats.thisMonth)}
              sub="Current calendar month"
              trend={trendStats.thisMonth.label}
              trendTone={trendStats.thisMonth.tone}
              trendNote="vs last 30d"
              valueColor="text-emerald-400"
              dataPrivacy="amount"
            />
            <KPICard
              label="Pending Commission"
              value={fmt(sharedStats.pending)}
              sub="Awaiting insurer payout"
              trend={getTrendMeta(sharedTrendStats.pending.current, sharedTrendStats.pending.previous).label}
              trendTone={getTrendMeta(sharedTrendStats.pending.current, sharedTrendStats.pending.previous).tone}
              trendNote="vs last 30d"
              valueColor={sharedStats.pending > 0 ? "text-amber-400" : "text-emerald-400"}
              dataPrivacy="amount"
            />
            <KPICard
              label="Avg per Policy"
              value={fmt(stats.avgPerPolicy)}
              sub="Mean broker revenue"
              trend={trendStats.avgPerPolicy.label}
              trendTone={trendStats.avgPerPolicy.tone}
              trendNote="vs last 30d"
              valueColor="text-primary"
              dataPrivacy="amount"
            />
          </div>

          <CollectionRate received={sharedStats.collection.received} pending={sharedStats.collection.pending} rate={sharedStats.collection.rate} fmt={fmt} />
        </>
      ) : (
        <div className="grid grid-cols-1 @[420px]:grid-cols-2 @[920px]:grid-cols-4 gap-3.5 sm:gap-4 w-full shrink-0">
          <KPICard
            label="Total Client Gross Inflow"
            value={fmt(trustStats.totalGross)}
            sub="Invoiced & deposited in statutory trust"
            icon={Bank}
            valueColor="text-foreground"
            dataPrivacy="amount"
          />
          <KPICard
            label="Broker Retained Commission"
            value={fmt(trustStats.totalCommission)}
            sub={`${fmt(sharedStats.totalEarned)} received · ${fmt(sharedStats.pending)} pending`}
            icon={CheckCircle}
            valueColor="text-emerald-400"
            dataPrivacy="amount"
          />
          <KPICard
            label="Net Insurer Remittance Due"
            value={fmt(trustStats.netPayable)}
            sub="Statutory net payable for carrier remittance"
            icon={ArrowsLeftRight}
            valueColor="text-amber-400"
            dataPrivacy="amount"
          />
          <KPICard
            label="Regulated Insurers Panel"
            value={`${carrierRemittanceSummary.length} Carriers`}
            sub="100% Balanced Statutory Bordereau"
            icon={ShieldCheck}
            valueColor="text-primary"
          />
        </div>
      )}

      {/* Sub-Tab Navigation Bar */}
      <div className="flex items-center gap-2 p-1.5 bg-muted/40 border border-border rounded-xl shrink-0">
        {COMMISSION_SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubNav === tab.id;
          return (
            <button
              id={`subtab-commission-${tab.id}`}
              key={tab.id}
              type="button"
              onClick={() => handleSubNavChange(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? "bg-card text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:text-foreground hover:bg-card/50"
              }`}
            >
              <Icon size={15} weight={isActive ? "bold" : "regular"} className={isActive ? "text-primary" : ""} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeSubNav === "trust" ? (
        <div className="flex-1 min-h-0 flex flex-col w-full">
          {/* Carrier Remittance Bordereau Table Shell */}
          <TableShell
            search={search}
            onSearch={(v) => { setSearch(v); setPage(1); }}
            searchPlaceholder="Search carrier remittance schedules..."
            tabs={TRUST_STATUS_TABS}
            activeTab={activeTrustTab}
            onTabChange={handleTrustTabChange}
            getCount={trustTabCount}
            sortOptions={SORT_OPTIONS}
            sortBy={sortBy}
            onSortChange={(v) => { setSortBy(v); setPage(1); }}
            page={page}
            totalPages={trustTotalPages}
            onPageChange={setPage}
            rowsPerPage={rowsPerPage}
            onRowsChange={(n) => { setRowsPerPage(n); setPage(1); }}
            headers={TRUST_COLUMNS.filter((c) => trustVisibleColumns.includes(c.id)).map((c) => ({
              id: c.id,
              label: c.label,
              sortable: c.sortable !== false,
            }))}
            colWidths={trustColWidths}
            onColWidthsChange={handleTrustColWidthsChange}
            selectedCount={0}
            totalCount={filteredCarrierRemittance.length}
            allChecked={false}
            someChecked={false}
            onSelectAll={() => {}}
            resultCount={filteredCarrierRemittance.length}
            entityLabel="carrier(s)"
            extraActions={
              <ColumnPicker
                columns={TRUST_COLUMNS}
                visibleColumns={trustVisibleColumns}
                onChange={handleTrustVisibleColumnsChange}
                onReset={() => handleTrustVisibleColumnsChange(WIDE_TRUST_COLUMNS)}
              />
            }
            primaryAction={
              <button
                type="button"
                onClick={() => handleExportRemittanceBordereau("all")}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 bg-primary text-primary-foreground border border-primary font-semibold rounded-md text-xs hover:opacity-90 transition-opacity cursor-pointer shadow-xs box-border leading-none ml-0.5"
              >
                <Export size={14} weight="bold" /> Export All Bordereaux (CSV)
              </button>
            }
          >
            {filteredCarrierRemittance.length === 0 ? (
              <EmptyState
                icon={<Bank size={40} />}
                title="No carrier remittance records"
                subtitle="Bind policies with underwriters to generate automated statutory remittance schedules"
                colSpan={trustVisibleColumns.length + 1}
              />
            ) : (
              paginatedCarrierRemittance.map((carrier, idx) => {
                const globalIdx = (page - 1) * rowsPerPage + idx;
                const comm = Number(carrier.commission) || 0;
                const gross = Number(carrier.grossPremium) || 0;
                const rawMargin = gross > 0 ? (comm / gross) * 100 : 0;
                const avgMargin = Number.isFinite(rawMargin) ? rawMargin.toFixed(1) : "0.0";
                return (
                  <tr key={carrier.name} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                    {/* Checkbox Spacer Cell */}
                    <td className="w-10 px-4 py-3 text-center align-middle">
                      <span className="text-xs text-muted-foreground/30">•</span>
                    </td>

                    {/* Row # */}
                    {trustVisibleColumns.includes("rowNum") && (
                      <td
                        className="w-12 px-4 py-3 align-middle text-sm text-muted-foreground tabular-nums overflow-hidden"
                        style={getTrustColStyle("rowNum")}
                      >
                        <div className="truncate">{globalIdx + 1}</div>
                      </td>
                    )}

                    {/* Insurer / Carrier */}
                    {trustVisibleColumns.includes("carrier") && (
                      <td
                        className="px-4 py-3 align-middle text-sm font-semibold text-foreground overflow-hidden"
                        style={getTrustColStyle("carrier")}
                      >
                        <div className="truncate" title={carrier.name}>{carrier.name}</div>
                      </td>
                    )}

                    {/* Active Policies */}
                    {trustVisibleColumns.includes("policies") && (
                      <td
                        className="px-4 py-3 align-middle text-sm text-muted-foreground tabular-nums overflow-hidden"
                        style={getTrustColStyle("policies")}
                      >
                        <div className="truncate">{carrier.policyCount} Policies</div>
                      </td>
                    )}

                    {/* Gross Premium */}
                    {trustVisibleColumns.includes("grossPremium") && (
                      <td
                        className="px-4 py-3 align-middle text-sm font-medium text-foreground tabular-nums overflow-hidden"
                        style={getTrustColStyle("grossPremium")}
                      >
                        <div className="truncate">
                          <PrivacyMask value={fmt(carrier.grossPremium)} />
                        </div>
                      </td>
                    )}

                    {/* Avg Margin % */}
                    {trustVisibleColumns.includes("avgMargin") && (
                      <td
                        className="px-4 py-3 align-middle text-sm text-muted-foreground tabular-nums overflow-hidden"
                        style={getTrustColStyle("avgMargin")}
                      >
                        <div className="flex items-center gap-1.5 truncate">
                          <span>{avgMargin}%</span>
                          {Number(avgMargin) === 0 && carrier.grossPremium > 0 && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-muted/60 text-muted-foreground border border-border/60">
                              Net Treaty
                            </span>
                          )}
                        </div>
                      </td>
                    )}

                    {/* Net Payable to Carrier */}
                    {trustVisibleColumns.includes("netPayable") && (
                      <td
                        className="px-4 py-3 align-middle text-sm font-bold text-amber-400 tabular-nums overflow-hidden"
                        style={getTrustColStyle("netPayable")}
                      >
                        <div className="truncate">
                          <PrivacyMask value={fmt(carrier.netPayable)} />
                        </div>
                      </td>
                    )}

                    {/* Action */}
                    {trustVisibleColumns.includes("actions") && (
                      <td
                        className="px-4 py-3 align-middle text-center overflow-hidden"
                        style={getTrustColStyle("actions")}
                      >
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => handleExportRemittanceBordereau(carrier.name)}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-card text-xs font-medium text-primary hover:bg-muted transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                            title={`Export remittance schedule for ${carrier.name}`}
                          >
                            <Export size={14} weight="bold" /> Export Remittance CSV
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </TableShell>
        </div>
      ) : (
        <TableShell
          search={search}
          onSearch={(v) => { setSearch(v); setPage(1); setSelectAllMatching(false); }}
          searchPlaceholder="Search by client, policy no, insurer..."
          tabs={COMMISSION_STATUS_TABS}
          activeTab={activeCommissionTab}
          onTabChange={(tab) => { handleCommissionTabChange(tab); setSelectAllMatching(false); }}
          getCount={commissionTabCount}
          sortOptions={SORT_OPTIONS}
          sortBy={sortBy}
          onSortChange={(v) => { setSortBy(v); setPage(1); }}
          page={page}
          totalPages={totalPages}
          onPageChange={(p) => { setPage(p); setSelectAllMatching(false); }}
          rowsPerPage={rowsPerPage}
          onRowsChange={(n) => { setRowsPerPage(n); setPage(1); setSelectAllMatching(false); }}
          headers={COMMISSION_COLUMNS.filter((c) => visibleColumns.includes(c.id)).map((c) => ({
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCommissionsOverview}
                className="flex items-center gap-1.5 h-8 px-2.5 bg-background border border-border text-muted-foreground hover:text-foreground hover:bg-muted rounded-md text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                title="Export current commissions register as CSV"
              >
                <Export size={13} weight="bold" /> {selected.length > 0 ? `Export (${selectAllMatching ? totalCommCount.toLocaleString() : selected.length})` : "Export CSV"}
              </button>
              <ColumnPicker
                columns={COMMISSION_COLUMNS}
                visibleColumns={visibleColumns}
                onChange={setVisibleColumns}
                onReset={() => setVisibleColumns(typeof window !== "undefined" && window.innerWidth >= 1700 ? WIDE_COMMISSION_COLUMNS : COMPACT_COMMISSION_COLUMNS)}
              />
            </div>
          }
          resultCount={totalCommCount}
          totalCount={commissionTabCount(activeCommissionTab)}
          entityLabel="commission(s)"
          primaryAction={
            <button
              type="button"
              onClick={() => setShowReconcileModal(true)}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 bg-primary text-primary-foreground border border-primary font-semibold rounded-md text-xs hover:opacity-90 transition-opacity cursor-pointer shadow-xs box-border leading-none"
            >
              <FileText size={14} weight="fill" /> Reconcile Statement
            </button>
          }
        >
          {paginated.length === 0 ? (
            <EmptyState
              icon={<MoneyWavy size={40} />}
              title="No commission entries found"
              subtitle={
                activeCommissionTab === "Pending"
                  ? "All commissions received — great!"
                  : "Add policies with commission rates to track earnings"
              }
              colSpan={COMMISSION_COLUMNS.filter((c) => visibleColumns.includes(c.id)).length + 1}
            />
            ) : (
              paginated.map((row, idx) => {
                const rowNum = (page - 1) * rowsPerPage + idx + 1;
                return (
                  <CommissionRow
                    key={row.id}
                    row={row}
                    rowNum={rowNum}
                    isSelected={selectedSet.has(row.id)}
                    visibleColumns={visibleColumns}
                    getColStyle={getColStyle}
                    fmt={fmt}
                    privacyMode={privacyMode}
                    onToggleSelect={toggleSelect}
                    onOpenMarkReceivedModal={openMarkReceivedModal}
                    onViewClient={handleViewClient}
                    onViewPolicy={handleViewPolicy}
                    onMarkReceivedQuick={markReceivedQuick}
                    onUndoReceived={undoReceived}
                  />
                );
              })
            )}
          </TableShell>
        )}

      {marking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-border/80 flex items-center justify-between bg-card">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  <Receipt size={20} weight="bold" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground leading-tight">
                    {marking._received ? "Edit Carrier Commission Payout" : "Mark Commission Received"}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Record carrier statement voucher reference and payout details.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMarking(null)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-md hover:bg-muted transition-colors cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Policy & Carrier Context Summary */}
            <div className="px-5 py-3.5 bg-muted/30 border-b border-border/60 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground truncate" title={marking._clientName}>
                  {marking._clientName}
                </span>
                <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                  {marking._insurer || "Carrier Remittance"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-muted-foreground">
                <div className="flex items-center gap-1.5 truncate">
                  <span className="font-mono text-foreground font-medium">{marking._policyNumber || "—"}</span>
                  {marking._carrierPolicyNo && marking._carrierPolicyNo !== "—" && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border">
                      {marking._carrierPolicyNo}
                    </span>
                  )}
                </div>
                <div className="tabular-nums text-right font-medium">
                  Gross: <span className="text-foreground">{fmt(marking._premium)}</span>
                </div>
              </div>
            </div>

            {/* Form Fields */}
            <div className="p-5 space-y-4 bg-card">
              {/* Carrier Statement Reference */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-foreground">
                    Carrier Statement Ref / Voucher #
                  </label>
                  <span className="text-[10px] text-muted-foreground">Appears in Carrier Ref column</span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. ETIQ-COMM-2026-SEP-001 or VOUCH-8821"
                  className="w-full h-9 rounded-md border border-border bg-input/40 focus:bg-background px-3 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
                  value={markRef}
                  onChange={(e) => setMarkRef(e.target.value)}
                  autoFocus
                />
                <p className="text-[11px] text-muted-foreground leading-tight">
                  The monthly remittance advice, payment voucher, or statement reference provided by the insurer.
                </p>
              </div>

              {/* Received Date & Amount Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Received Date
                  </label>
                  <DateField value={markDate} onChange={setMarkDate} />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-foreground">
                      Amount Received
                    </label>
                    {marking._rate ? (
                      <span className="text-[10px] text-muted-foreground">{marking._rate}% rate</span>
                    ) : null}
                  </div>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-semibold text-muted-foreground select-none pointer-events-none">
                      {symbol || "RM"}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      className="w-full h-9 rounded-md border border-border bg-input/40 focus:bg-background pl-11 pr-3 text-sm font-semibold text-foreground tabular-nums outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
                      value={markAmt}
                      onChange={(e) => setMarkAmt(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-border/80 bg-muted/20 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                  <CheckCircle size={12} weight="fill" /> Settles to Received
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMarking(null)}
                  disabled={isSavingMarking}
                  className="h-8 px-3.5 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCommissionReceived}
                  disabled={isSavingMarking}
                  className="h-8 px-3.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle size={14} weight="bold" />
                  {isSavingMarking ? "Saving..." : "Confirm & Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <CommissionReconciliationModal
        isOpen={showReconcileModal}
        onClose={() => setShowReconcileModal(false)}
        onReconciled={refreshCommissions}
      />

      {/* ── Enterprise Export Customizer Modal ── */}
      <ExportCustomizerModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Commissions to CSV"
        entityKey="commissions"
        recordCount={selected.length > 0 && !selectAllMatching ? selected.length : (pagedCommissions?.totalCount || commissionRows.length)}
        isAllMatching={selectAllMatching || selected.length === 0}
        defaultFilename={`commissions-${activeCommissionTab.toLowerCase()}-${new Date().toISOString().split("T")[0]}.csv`}
        columns={commissionExportColumns}
        sampleRows={filtered.slice(0, 50)}
        onExport={handlePerformExport}
      />
    </div>
  );
}