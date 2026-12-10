import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowClockwise, Buildings, Export, Eye, PencilSimple, Phone, User, Printer, Trash, DotsThreeVertical, ShieldCheck, FileText, Hourglass, Lock, Briefcase, TrendUp, Coins, UsersFour, Heartbeat, Hammer, Certificate, Anchor } from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { dbGetSavedQuotes, dbDeleteQuoteDraft } from "../db/queries.ts";
import { normalizeQuoteSeed } from "../lib/quoteSeed.js";
import { useDebounce } from "../hooks/useDebounce";
import { useCurrency } from "../hooks/useCurrency";
import { EmptyState, StatusBadge, TableShell, TableCheckbox, KPICard, ColumnPicker } from "../components/ui/TableUI";
import { exportCsv, exportCsvStreaming, getActiveExportRegionMeta } from "../utils/exportCsv.js";
import ExportCustomizerModal from "../components/ui/ExportCustomizerModal.jsx";
import { generateQuoteProposalHtml, generateQuoteWhatsAppMessage, openPrintDocument } from "../utils/documentStudio.js";
import DocumentPreviewModal from "../components/documents/DocumentPreviewModal.jsx";
import { useSettings } from "../SettingsContext";
import { formatDateHuman } from "../utils/formatDate.js";
import { resolveQuoteTargetPage, getCommercialCategoryForPolicyType } from "../config/quoteFieldHelper.js";

const CATEGORY_ICONS = {
  Buildings: Buildings,
  ShieldCheck: ShieldCheck,
  Briefcase: Briefcase,
  TrendUp: TrendUp,
  Coins: Coins,
  UsersFour: UsersFour,
  Heartbeat: Heartbeat,
  Hammer: Hammer,
  Certificate: Certificate,
  Anchor: Anchor,
};

const WIDE_PRIMARY_TABS = ["All", "Draft", "Quoted"];
const WIDE_MORE_TABS = ["Bound", "Lost"];

const COMPACT_PRIMARY_TABS = ["All"];
const COMPACT_MORE_TABS = ["Draft", "Quoted", "Bound", "Lost"];
const SORT_OPTIONS = [
  "Newest First",
  "Oldest First",
  "Premium: High to Low",
  "Premium: Low to High",
  "Client Name A-Z",
  "Quote Ref A-Z",
];

const QUOTE_COLUMNS = [
  { id: "rowNum", label: "#" },
  { id: "quoteRef", label: "Quote Ref" },
  { id: "client", label: "Client" },
  { id: "policyType", label: "Product / Policy Type" },
  { id: "insurer", label: "Insurer" },
  { id: "premium", label: "Premium" },
  { id: "status", label: "Status" },
  { id: "createdAt", label: "Created On" },
  { id: "updatedAt", label: "Updated On" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_QUOTE_COLUMNS = [
  "rowNum",
  "quoteRef",
  "client",
  "policyType",
  "premium",
  "status",
  "actions",
];

export const WIDE_QUOTE_COLUMNS = [
  "rowNum",
  "quoteRef",
  "client",
  "policyType",
  "insurer",
  "premium",
  "status",
  "actions",
];

export const DEFAULT_QUOTE_COLUMNS = COMPACT_QUOTE_COLUMNS;

const STATUS_MAP = {
  Draft: "bg-blue-500/10 text-blue-400",
  Quoted: "bg-amber-500/10 text-amber-400",
  Bound: "bg-green-500/10 text-green-400",
  Lost: "bg-rose-500/10 text-rose-400",
};

function formatDate(value) {
  return formatDateHuman(value);
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeQuoteStatus(value) {
  const normalized = normalizeText(value);
  if (!normalized) return "Draft";
  if (["draft", "saved", "pending", "in progress", "open"].includes(normalized) || normalized.includes("draft")) return "Draft";
  if (["quoted", "quote", "sent", "issued", "submitted"].includes(normalized) || normalized.includes("quoted")) return "Quoted";
  if (["bound", "active", "won", "completed"].includes(normalized) || normalized.includes("bound")) return "Bound";
  if (["lost", "declined", "rejected", "cancelled", "canceled", "expired", "lapsed"].includes(normalized) || normalized.includes("lost")) return "Lost";
  return String(value || "");
}

function looksLikeUuid(value) {
  const text = String(value || "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text);
}

function getQuoteReference(quote) {
  const reference = (
    quote?.quoteNumber ||
    quote?.quoteNo ||
    quote?.quoteRef ||
    quote?.quoteData?.quoteNumber ||
    quote?.quoteData?.quoteNo ||
    quote?.quoteData?.quoteRef ||
    quote?.quoteData?.setup?.quoteNumber ||
    quote?.quoteData?.setup?.refNum ||
    quote?.quoteData?.policy?.quoteRef ||
    quote?.quoteData?.policy?.quoteNumber ||
    quote?.refNum ||
    quote?.setup?.refNum ||
    null
  );

  return reference && !looksLikeUuid(reference) ? String(reference).trim() : null;
}

function buildPolicyIndex(policies = [], targetQuotes = []) {
  const byId = new Map();
  const byQuoteId = new Map();
  const byQuoteRef = new Map();
  if (Array.isArray(policies)) {
    // When running with 10k enterprise policies, only index policies matching known quote drafts
    const quoteTargets = new Set();
    if (policies.length > 200 && Array.isArray(targetQuotes) && targetQuotes.length > 0) {
      for (const q of targetQuotes) {
        if (!q) continue;
        if (q.id) quoteTargets.add(String(q.id));
        if (q.boundPolicyId) quoteTargets.add(String(q.boundPolicyId));
        if (q.policyId) quoteTargets.add(String(q.policyId));
        const ref = getQuoteReference(q);
        if (ref) quoteTargets.add(String(ref));
      }
    }
    const hasTargetFilter = quoteTargets.size > 0;

    for (const p of policies) {
      if (!p) continue;
      const pid = p.id ? String(p.id) : null;
      const pQuoteId = p.quoteDraftId ? String(p.quoteDraftId) : (p.quoteId ? String(p.quoteId) : null);
      const pQuoteRef = p.quoteRef ? String(p.quoteRef) : (p.quoteNumber ? String(p.quoteNumber) : null);

      if (hasTargetFilter) {
        const isTarget =
          (pid && quoteTargets.has(pid)) ||
          (pQuoteId && quoteTargets.has(pQuoteId)) ||
          (pQuoteRef && quoteTargets.has(pQuoteRef)) ||
          (p.data?.quoteDraftId && quoteTargets.has(String(p.data.quoteDraftId))) ||
          (p.data?.quoteRef && quoteTargets.has(String(p.data.quoteRef)));
        if (!isTarget) continue;
      }

      if (pid) byId.set(pid, p);
      if (pQuoteId) byQuoteId.set(pQuoteId, p);
      if (p.data?.quoteDraftId) byQuoteId.set(String(p.data.quoteDraftId), p);
      if (p.data?.quoteId) byQuoteId.set(String(p.data.quoteId), p);
      if (pQuoteRef) byQuoteRef.set(pQuoteRef, p);
      if (p.data?.quoteRef) byQuoteRef.set(String(p.data.quoteRef), p);
      if (p.data?.quoteNumber) byQuoteRef.set(String(p.data.quoteNumber), p);
    }
  }
  return { byId, byQuoteId, byQuoteRef, raw: policies };
}

function findMatchedPolicyForQuote(quote, policySource = []) {
  if (!quote || !policySource) return null;
  const quoteRef = getQuoteReference(quote);
  const quoteId = quote?.id ? String(quote.id) : null;
  const clientId = quote?.clientId ? String(quote.clientId) : null;
  const boundPolicyId = quote?.boundPolicyId || quote?.policyId || quote?.quoteData?.boundPolicyId;
  const quotePolicyType = normalizeText(quote?.policyType || quote?.lineType || quote?.quoteData?.setup?.policyType || "");

  if (policySource && policySource.byId) {
    if (boundPolicyId && policySource.byId.has(String(boundPolicyId))) {
      return policySource.byId.get(String(boundPolicyId));
    }
    if (quoteId && policySource.byQuoteId.has(quoteId)) {
      return policySource.byQuoteId.get(quoteId);
    }
    if (quoteRef && policySource.byQuoteRef.has(quoteRef)) {
      const p = policySource.byQuoteRef.get(quoteRef);
      if (!clientId || !p.clientId || String(p.clientId) === clientId) {
        return p;
      }
    }
    return null;
  }

  const policies = Array.isArray(policySource) ? policySource : [];
  if (policies.length === 0) return null;

  // Direct ID / reference match
  const directMatch = policies.find((p) => {
    if (!p) return false;
    if (boundPolicyId && String(p.id) === String(boundPolicyId)) return true;
    if (quoteId && (
      String(p.quoteDraftId) === quoteId || 
      String(p.quoteId) === quoteId || 
      String(p.id) === quoteId ||
      String(p.data?.quoteDraftId) === quoteId ||
      String(p.data?.quoteId) === quoteId
    )) {
      return true;
    }
    if (quoteRef && (
      p.quoteRef === quoteRef || 
      p.quoteNumber === quoteRef || 
      p.data?.quoteRef === quoteRef ||
      p.data?.quoteNumber === quoteRef
    )) {
      if (clientId && p.clientId && String(p.clientId) !== clientId) return false;
      if (quotePolicyType && p.policyType) {
        const polType = normalizeText(p.policyType);
        const isQuoteMotor = quotePolicyType.includes("motor") || quotePolicyType.includes("auto") || quotePolicyType.includes("vehicle");
        const isPolMotor = polType.includes("motor") || polType.includes("auto") || polType.includes("vehicle");
        if (isQuoteMotor !== isPolMotor) return false;
      }
      return true;
    }
    return false;
  });
  if (directMatch) return directMatch;

  return null;
}

function resolveQuoteStatus(quote, policies = []) {
  if (!quote) return "Draft";
  const directStatus = normalizeQuoteStatus(quote.status);
  if (directStatus === "Bound" || directStatus === "Lost") return directStatus;

  const matched = findMatchedPolicyForQuote(quote, policies);
  if (matched) return "Bound";

  return directStatus;
}

function extractCarrierName(val) {
  if (!val) return "";
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed === "—" ? "" : trimmed;
  }
  if (typeof val === "object") {
    const name = val.name || val.carrier || val.carrierName || val.insurer || val.insurerName || "";
    if (typeof name === "string") {
      const trimmed = name.trim();
      return trimmed === "—" ? "" : trimmed;
    }
  }
  return "";
}

function resolveQuoteInsurer(quote, policies = []) {
  if (!quote) return "—";

  // 1. If matched to a bound policy, pull the policy insurer
  const matched = findMatchedPolicyForQuote(quote, policies);
  if (matched) {
    const matchedCarrier = extractCarrierName(matched.carrier || matched.insurer || matched.insurerName);
    if (matchedCarrier) return matchedCarrier;
  }

  // 2. Direct insurer property on quote if bound
  const status = resolveQuoteStatus(quote, policies);
  if (status === "Bound") {
    const winning = extractCarrierName(quote.winningCarrier);
    if (winning) return winning;

    const ins = extractCarrierName(quote.insurer);
    if (ins && !ins.includes("Carriers Quoting")) return ins;

    const carr = extractCarrierName(quote.carrier);
    if (carr) return carr;

    if (Array.isArray(quote.carriers) && quote.carriers.length > 0) {
      const enabled = quote.carriers.filter((c) => c && (typeof c === "string" || c.enabled !== false));
      const target = enabled.length > 0 ? enabled[0] : quote.carriers[0];
      const first = extractCarrierName(target);
      if (first) return first;
    } else {
      const carrs = extractCarrierName(quote.carriers);
      if (carrs && !carrs.includes("Carriers Quoting")) return carrs;
    }
  }

  // 3. Inside quoteData
  let rawData = quote.quoteData;
  if (typeof rawData === "string") {
    try { rawData = JSON.parse(rawData); } catch { rawData = {}; }
  }
  if (!rawData && typeof quote.data === "string") {
    try { rawData = JSON.parse(quote.data); } catch { rawData = {}; }
  }
  rawData = rawData || {};

  const explicit = extractCarrierName(
    rawData.selectedCarrier ||
    rawData.winningQuote ||
    null
  );
  if (explicit) return explicit;

  const setupCarriers = rawData.setup?.carriers || rawData.carriers || [];
  if (Array.isArray(setupCarriers)) {
    const enabled = setupCarriers.filter((c) => c && c.enabled !== false);
    if (enabled.length > 1) {
      return `${enabled.length} Carriers Quoting`;
    }
    if (enabled.length === 1) {
      const single = extractCarrierName(enabled[0]);
      if (single) return single;
    }
  }

  // 4. Fallback direct properties if not bound
  const ins = extractCarrierName(quote.insurer);
  if (ins && !ins.includes("Carriers Quoting")) return ins;

  const carr = extractCarrierName(quote.carrier);
  if (carr) return carr;

  if (Array.isArray(quote.carriers) && quote.carriers.length > 0) {
    const enabled = quote.carriers.filter((c) => c && (typeof c === "string" || c.enabled !== false));
    const target = enabled.length > 0 ? enabled[0] : quote.carriers[0];
    const first = extractCarrierName(target);
    if (first) return first;
  } else {
    const carrs = extractCarrierName(quote.carriers);
    if (carrs && !carrs.includes("Carriers Quoting")) return carrs;
  }

  return "—";
}

function resolveQuoteNumericPremium(quote, policies = []) {
  if (!quote) return 0;

  // 1. If bound to a policy, pull policy premium
  const matched = findMatchedPolicyForQuote(quote, policies);
  if (matched) {
    const num = Number(matched.premium ?? matched.annualPremium ?? matched.grossPremium ?? 0);
    if (Number.isFinite(num) && num > 0) return num;
  }

  // 2. Check direct properties & inside quoteData
  let rawData = quote.quoteData;
  if (typeof rawData === "string") {
    try { rawData = JSON.parse(rawData); } catch { rawData = {}; }
  }
  if (!rawData && typeof quote.data === "string") {
    try { rawData = JSON.parse(quote.data); } catch { rawData = {}; }
  }
  rawData = rawData || {};

  const candidates = [
    quote.premium,
    quote.annualPremium,
    quote.grossPremium,
    quote.premiumAmount,
    quote.rawRecord?.premium,
    quote.rawRecord?.estimated_premium,
    quote.rawRecord?.annual_premium,
    rawData.annualPremium,
    rawData.premium,
    rawData.grossPremium,
    rawData.estimatedPremium,
    rawData.totalPayable,
    rawData.selectedRate?.totalPayable,
    rawData.selectedRate?.premium,
    rawData.policy?.annualPremium,
    rawData.policy?.premium,
    rawData.policy?.grossPremium,
    rawData.pricing?.annual,
    rawData.pricing?.premium,
    rawData.pricing?.totalDue,
    rawData.selectedCarrier?.annual,
    rawData.selectedCarrier?.premium,
    rawData.selectedCarrier?.grossPremium,
    rawData.winningQuote?.annual,
    rawData.winningQuote?.premium,
    rawData.results?.[0]?.annual,
    rawData.results?.[0]?.premium,
    rawData.results?.[0]?.totalPayable,
    rawData.results?.[0]?.monthly ? Number(rawData.results[0].monthly) * 12 : null,
    rawData.manualResults?.[0]?.annual,
    rawData.manualResults?.[0]?.premium,
  ];

  for (const c of candidates) {
    const num = Number(c);
    if (Number.isFinite(num) && num > 0) {
      return num;
    }
  }

  return 0;
}

function resolveQuoteDisplayPremium(quote, policies = [], fmt) {
  const num = resolveQuoteNumericPremium(quote, policies);
  if (num > 0) {
    return typeof fmt === "function" ? fmt(num) : num.toLocaleString();
  }
  return "—";
}

function mergeQuoteDrafts(existingDrafts, incomingDrafts) {
  const merged = new Map();

  for (const draft of Array.isArray(existingDrafts) ? existingDrafts : []) {
    if (!draft || draft.id == null) continue;
    merged.set(String(draft.id), draft);
  }

  for (const draft of Array.isArray(incomingDrafts) ? incomingDrafts : []) {
    if (!draft || draft.id == null) continue;
    const id = String(draft.id);
    merged.set(id, {
      ...(merged.get(id) || {}),
      ...draft,
      status: normalizeQuoteStatus(draft.status),
    });
  }

  return Array.from(merged.values());
}

function getQuotePage(policyType, quoteData, explicitSourcePage = null) {
  return resolveQuoteTargetPage(policyType, quoteData, explicitSourcePage);
}

function getQuoteSearchText(quote) {
  const insurerStr = extractCarrierName(quote._insurer) || extractCarrierName(quote.insurer);
  const polType = quote.policyType || quote.lineType || quote.quoteData?.setup?.policyType || "";
  const cat = getCommercialCategoryForPolicyType(polType)?.label || "";
  return [
    getQuoteReference(quote),
    quote.clientName,
    quote.clientPhone,
    insurerStr,
    polType,
    cat,
    quote.lineType,
  ]
    .filter(Boolean)
    .map(String)
    .join(" ")
    .toLowerCase();
}

function getClientName(client) {
  if (!client) return null;
  return client.displayName || client.name || client.fullName || null;
}

function QuoteActionMenu({
  quote,
  status,
  openQuote,
  handlePrintProposal,
  openClient,
  deleteQuoteDraft,
  openPolicy,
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
      const menuHeight = 180;
      if (spaceBelow < menuHeight) {
        setCoords({
          top: Math.max(10, rect.top - menuHeight - 4),
          left: Math.max(10, rect.right - 192),
        });
      } else {
        setCoords({
          top: rect.bottom + 4,
          left: Math.max(10, rect.right - 192),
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
    <div className="relative inline-block">
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label="More actions"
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
              width: 192,
              zIndex: 99999,
              boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
            }}
            onClick={(e) => e.stopPropagation()}
            className="rounded-xl border border-border bg-card p-1.5 shadow-2xl text-xs text-left"
          >
            {status === "Bound" ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openPolicy(quote);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer font-medium"
              >
                <ShieldCheck size={14} className="text-emerald-500" weight="bold" />
                <span>View Bound Policy</span>
              </button>
            ) : status === "Quoted" ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openQuote(quote, { goToResults: true });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer font-medium"
                >
                  <PencilSimple size={14} className="text-primary" />
                  <span>View Rates & Bind</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openQuote(quote, { goToForm: true });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <PencilSimple size={14} />
                  <span>Edit Quote Form</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openQuote(quote);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <PencilSimple size={14} />
                <span>Resume Draft</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                handlePrintProposal(quote);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Printer size={14} />
              <span>Print Proposal (PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openClient(quote);
              }}
              disabled={!quote.clientId}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Buildings size={14} />
              <span>View Client Profile</span>
            </button>

            <div className="my-1 border-t border-border/60" />

            {status === "Bound" ? (
              <div
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-muted-foreground/60 cursor-not-allowed select-none bg-muted/20"
                title="Cannot delete: Bound quotes are permanent regulatory compliance records linked to an active policy."
              >
                <Lock size={14} className="text-muted-foreground/70 shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="font-semibold text-[11px] text-muted-foreground/80 leading-tight">Cannot Delete</span>
                  <span className="text-[10px] text-muted-foreground/60 truncate">Policy Bound (Compliance)</span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  if (quote.id) {
                    try {
                      await deleteQuoteDraft(quote.id);
                    } catch (err) {
                      console.error("[Quotes] Failed to delete draft", err);
                    }
                  }
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-destructive hover:bg-destructive/10 transition-colors cursor-pointer font-medium"
              >
                <Trash size={14} />
                <span>Delete Draft</span>
              </button>
            )}
          </div>,
          document.body
        )}

    </div>
  );
}

export default function Quotes({
  isActive = true,
  setActivePage,
  setViewingClient,
  setSelectedClient,
  setClientBreadcrumbSource,
  clients = [],
}) {
  const { fmt, symbol } = useCurrency();
  const { settings, regionPreset } = useSettings?.() || {};
  const regionMeta = useMemo(() => getActiveExportRegionMeta(settings, regionPreset), [settings, regionPreset]);
  const quoteDrafts = useAppStore((s) => s.quoteDrafts ?? []);
  const pagedQuotes = useAppStore((s) => s.pagedQuotes);
  const loadQuoteDraftsPaged = useAppStore((s) => s.loadQuoteDraftsPaged);
  const policies = useAppStore((s) => s.policies ?? []);
  const setQuoteDrafts = useAppStore((s) => s.setQuoteDrafts);
  const saveQuoteDraft = useAppStore((s) => s.saveQuoteDraft);
  const deleteQuoteDraft = useAppStore((s) => s.deleteQuoteDraft);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const setActiveClientId = useAppStore((s) => s.setActiveClientId);
  const backfilledQuoteIdsRef = useRef(new Set());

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

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [activeTab, setActiveTab] = useState("All");
  const [sortBy, setSortBy] = useState("Newest First");
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    try {
      const saved = localStorage.getItem("pelsure_quotes_visible_cols");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return isWide ? WIDE_QUOTE_COLUMNS : COMPACT_QUOTE_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    setVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_quotes_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("quotes", nextCols);
    } catch {}
  };

  const [loading, setLoading] = useState(true);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [previewModalState, setPreviewModalState] = useState({
    isOpen: false,
    title: "",
    htmlContent: "",
    whatsappText: "",
    recipientPhone: "",
  });

  useEffect(() => {
    if (!isActive) return;
    let alive = true;

    async function loadSavedQuotes() {
      try {
        const currentDrafts = useAppStore.getState().quoteDrafts;
        const rows = await dbGetSavedQuotes(undefined, { limit: 100, offset: 0 });
        if (alive) {
          setQuoteDrafts(mergeQuoteDrafts(currentDrafts, rows));
        }
      } catch (error) {
        console.warn("[Quotes] Failed to load saved quotes", error);
      } finally {
        if (alive) setLoading(false);
      }
    }

    void loadSavedQuotes();

    return () => {
      alive = false;
    };
  }, [isActive, setQuoteDrafts]);

  const clientLookup = useMemo(() => {
    const map = new Map();
    for (const client of Array.isArray(clients) ? clients : []) {
      if (client?.id != null) {
        map.set(String(client.id), client);
      }
    }
    return map;
  }, [clients]);

  const policyIndex = useMemo(
    () => (!isActive ? { byId: new Map(), byQuoteId: new Map(), byQuoteRef: new Map(), raw: [] } : buildPolicyIndex(policies, quoteDrafts)),
    [isActive, policies, quoteDrafts]
  );

  const quotes = useMemo(() => {
    const raw = Array.isArray(quoteDrafts) ? quoteDrafts.filter(Boolean) : [];
    const byRef = new Map();
    for (const q of raw) {
      const ref = getQuoteReference(q) || String(q.id || "");
      if (!byRef.has(ref)) {
        byRef.set(ref, q);
      } else {
        const existing = byRef.get(ref);
        const existingStatus = resolveQuoteStatus(existing, policyIndex);
        const newStatus = resolveQuoteStatus(q, policyIndex);
        if (newStatus === "Bound" && existingStatus !== "Bound") {
          byRef.set(ref, q);
        } else if (new Date(q.updatedAt || q.savedAt || q.createdAt || 0) > new Date(existing.updatedAt || existing.savedAt || existing.createdAt || 0)) {
          if (existingStatus !== "Bound" || newStatus === "Bound") {
            byRef.set(ref, q);
          }
        }
      }
    }
    return Array.from(byRef.values()).map((q) => {
      const status = resolveQuoteStatus(q, policyIndex);
      const insurer = resolveQuoteInsurer(q, policyIndex);
      const premiumNum = resolveQuoteNumericPremium(q, policyIndex);
      return {
        ...q,
        _status: status,
        _insurer: insurer,
        _premiumNum: premiumNum,
        _createdTime: q.createdAt ? new Date(q.createdAt).getTime() || 0 : 0,
      };
    });
  }, [quoteDrafts, policyIndex]);

  const hasPagedItems = Boolean(pagedQuotes && Array.isArray(pagedQuotes.items) && pagedQuotes.items.length > 0);
  const isVirtualActive = hasPagedItems || Boolean(pagedQuotes && pagedQuotes.totalCount === 0 && (!quotes || quotes.length === 0));

  const filteredQuotes = useMemo(() => {
    if (isVirtualActive && hasPagedItems) return [];
    const normalizedSearch = (debouncedSearch || "").trim().toLowerCase();

    let list = quotes.filter((quote) => {
      const matchesTab = activeTab === "All" || quote._status === activeTab;
      if (!matchesTab) return false;

      if (!normalizedSearch) return true;
      return getQuoteSearchText(quote).includes(normalizedSearch);
    });

    const sorted = [...list].sort((left, right) => {
      if (sortBy === "Oldest First") return left._createdTime - right._createdTime;
      if (sortBy === "Premium: High to Low" || sortBy === "Premium High-Low") return (right._premiumNum || 0) - (left._premiumNum || 0);
      if (sortBy === "Premium: Low to High" || sortBy === "Premium Low-High") return (left._premiumNum || 0) - (right._premiumNum || 0);
      if (sortBy === "Client Name A-Z") return String(left.clientName || "").localeCompare(String(right.clientName || ""));
      if (sortBy === "Quote Ref A-Z") return String(getQuoteReference(left) || "").localeCompare(String(getQuoteReference(right) || ""));
      return right._createdTime - left._createdTime;
    });

    return sorted;
  }, [isVirtualActive, hasPagedItems, activeTab, quotes, debouncedSearch, sortBy]);

  const quoteKPIs = useAppStore((s) => s.quoteKPIs);
  const refreshQuoteKPIs = useAppStore((s) => s.refreshQuoteKPIs);

  useEffect(() => {
    refreshQuoteKPIs?.();
  }, [refreshQuoteKPIs]);

  const tabCount = (tab) => {
    if (quoteKPIs?.tabCounts?.[tab] != null) return quoteKPIs.tabCounts[tab];
    if (tab === "All") return quoteKPIs?.total ?? quotes.length;
    return quotes.filter((q) => q._status === tab).length;
  };

  useEffect(() => {
    if (loading || typeof saveQuoteDraft !== "function") return;

    const draftsToBackfill = quotes.filter((quote) => {
      if (!quote?.id) return false;
      const id = String(quote.id);
      if (backfilledQuoteIdsRef.current.has(id)) return false;
      const reference = getQuoteReference(quote);
      return !reference || looksLikeUuid(reference) || String(reference).trim() === id;
    });

    if (draftsToBackfill.length === 0) return;

    draftsToBackfill.forEach((quote) => {
      const id = String(quote.id);
      backfilledQuoteIdsRef.current.add(id);
      void saveQuoteDraft({ ...quote }).catch((error) => {
        backfilledQuoteIdsRef.current.delete(id);
        console.warn("[Quotes] Failed to backfill quote reference", error);
      });
    });
  }, [loading, quotes, saveQuoteDraft]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  useEffect(() => {
    if (!isActive) return;
    loadQuoteDraftsPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: activeTab,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, sortBy, loadQuoteDraftsPaged]);

  // Live real-time reactivity listener across quote mutations (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadQuoteDraftsPaged?.({
          page,
          pageSize: rowsPerPage,
          search: debouncedSearch,
          status: activeTab,
          sortBy,
        });
        refreshQuoteKPIs?.();
      }, 150);
    };
    window.addEventListener("pelsure:quote_mutated", handleMutation);
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:quote_mutated", handleMutation);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
    };
  }, [isActive, page, rowsPerPage, debouncedSearch, activeTab, sortBy, loadQuoteDraftsPaged, refreshQuoteKPIs]);

  const totalPages = hasPagedItems
    ? Math.max(1, pagedQuotes?.totalPages || 1)
    : Math.max(1, Math.ceil(filteredQuotes.length / rowsPerPage));

  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedQuotes = useMemo(() => {
    if (hasPagedItems) {
      return (pagedQuotes?.items || []).map((quote) => ({
        ...quote,
        _status: resolveQuoteStatus(quote, policyIndex),
        _insurer: resolveQuoteInsurer(quote, policyIndex),
        _premium: resolveQuoteDisplayPremium(quote, policyIndex, fmt),
        _reference: getQuoteReference(quote),
      }));
    }
    const start = (page - 1) * rowsPerPage;
    return filteredQuotes.slice(start, start + rowsPerPage);
  }, [hasPagedItems, pagedQuotes, filteredQuotes, page, rowsPerPage, policyIndex, fmt]);

  const totalQuoteCount = hasPagedItems
    ? (pagedQuotes?.totalCount ?? filteredQuotes.length)
    : filteredQuotes.length;

  const allSelected = paginatedQuotes.length > 0 && paginatedQuotes.every((q) => selectedQuoteIds.has(q.id));
  const someSelected = paginatedQuotes.some((q) => selectedQuoteIds.has(q.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectAllMatching(false);
      setSelectedQuoteIds(new Set());
    } else {
      setSelectedQuoteIds(new Set(paginatedQuotes.map((q) => q.id)));
    }
  };

  const toggleSelectQuote = (id) => {
    setSelectAllMatching(false);
    const next = new Set(selectedQuoteIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedQuoteIds(next);
  };

  const openQuote = (quote, options = {}) => {
    if (!quote) return;

    const client = quote.clientId != null ? clientLookup.get(String(quote.clientId)) : null;
    const clientName = getClientName(client) || quote.clientName || "Unknown";
    const policyType = quote.policyType || quote.lineType || quote.quoteData?.setup?.policyType || quote.quoteData?.policyType || null;
    const resolvedQuoteRef = getQuoteReference(quote);

    let rawQuoteData = quote.quoteData || quote.data || {};
    if (typeof rawQuoteData === "string") {
      try { rawQuoteData = JSON.parse(rawQuoteData); } catch { rawQuoteData = {}; }
    }
    if (rawQuoteData.quoteData && typeof rawQuoteData.quoteData === "object") {
      rawQuoteData = { ...rawQuoteData.quoteData, ...rawQuoteData };
    }
    if (quote.vehicles && (!rawQuoteData.vehicles || rawQuoteData.vehicles.length === 0)) {
      rawQuoteData.vehicles = quote.vehicles;
    }
    if (quote.drivers && (!rawQuoteData.drivers || (Array.isArray(rawQuoteData.drivers) && rawQuoteData.drivers.length === 0))) {
      rawQuoteData.drivers = quote.drivers;
    }
    if (quote.incidents && !rawQuoteData.incidents) {
      rawQuoteData.incidents = quote.incidents;
    }
    const seedData = normalizeQuoteSeed(rawQuoteData);
    const targetFormPage = getQuotePage(policyType, seedData, quote.sourcePage || seedData?.sourcePage);
    const resolvedSourcePage = quote.sourcePage || seedData?.sourcePage || targetFormPage;

    const targetClientId = quote.clientId || client?.id || null;
    setActiveClientId?.(targetClientId);
    setViewingClient?.(targetClientId);
    setSelectedClient?.(client);
    setClientBreadcrumbSource?.("Quotes");
    setPolicyDraft({
      clientId: targetClientId,
      clientName,
      policyType,
      sourcePage: resolvedSourcePage,
      quoteRef: resolvedQuoteRef,
      quoteData: {
        ...seedData,
        quoteRef: resolvedQuoteRef || seedData.quoteRef,
        refNum: resolvedQuoteRef || seedData.refNum,
        setup: {
          ...(seedData.setup || {}),
          refNum: resolvedQuoteRef || seedData.setup?.refNum,
          quoteRef: resolvedQuoteRef || seedData.setup?.quoteRef,
        },
      },
      editingPolicy: null,
      restoredDraftId: quote.id || null,
      needsTxTypePrompt: false,
    });

    const quoteStatus = resolveQuoteStatus(quote, policies);
    if (!options?.goToForm && (options?.goToResults || quoteStatus === "Quoted" || (Array.isArray(seedData?.results) && seedData.results.length > 0))) {
      setActivePage?.("QuoteResults");
    } else {
      setActivePage?.(targetFormPage);
    }
  };

  const openClient = (quote) => {
    if (!quote?.clientId) return;
    const client = clientLookup.get(String(quote.clientId)) || null;
    setClientBreadcrumbSource?.("Quotes");
    setSelectedClient?.(client);
    setViewingClient?.(quote.clientId);
    setActivePage?.("ClientView");
  };

  const openPolicy = (quote) => {
    const quoteReference = getQuoteReference(quote);
    const matched = policies.find(
      (p) =>
        p &&
        (p.quoteRef === quoteReference ||
          p.policyNumber === quoteReference ||
          p.policyNo === quoteReference ||
          p.id === quote.boundPolicyId ||
          String(p.clientId) === String(quote.clientId))
    );
    if (matched) {
      const store = useAppStore.getState();
      store.setPolicyDraft?.({
        ...(store.policyDraft || {}),
        editingPolicy: matched,
        clientId: matched.clientId,
        openTab: "policies",
      });
      setActivePage?.("Policies");
    } else {
      setActivePage?.("Policies");
    }
  };

  const handlePrintProposal = (quote) => {
    if (!quote) return;
    const quoteReference = getQuoteReference(quote) || quote.id || "Proposal";
    const client = quote.clientId != null ? clientLookup.get(String(quote.clientId)) : null;
    const clientName = quote.clientName || getClientName(client) || "Unknown";
    const clientPhone = quote.clientPhone || client?.phone || client?.alternatePhone || client?.whatsapp || "";
    const agencyConfig = {
      ...(settings || {}),
      ...(settings?.generalSettings || {}),
      ...(settings?.brandingSettings || {}),
      generalSettings: settings?.generalSettings || {},
      brandingSettings: settings?.brandingSettings || {},
      regionPreset: regionPreset || settings?.regionPreset || {},
      regionCode: regionPreset?.code || settings?.regionCode || "MY",
      currency: regionPreset?.currency || settings?.currency || "MYR",
      currencySymbol: symbol || regionPreset?.currencySymbol || settings?.currencySymbol || "RM",
      agencyName:
        settings?.docHeaderAgencyName ||
        settings?.agencyName ||
        settings?.generalSettings?.agencyName ||
        settings?.profile?.agency ||
        settings?.brandingSettings?.agencyName ||
        "PelSure Insurance Agency",
      brokerName:
        settings?.docSignatoryName ||
        settings?.signatoryName ||
        settings?.brokerName ||
        settings?.generalSettings?.brokerName ||
        settings?.profile?.name ||
        settings?.profile?.fullName ||
        settings?.brandingSettings?.brokerName ||
        "Authorized Insurance Broker",
      phone:
        settings?.docHeaderContact ||
        settings?.phone ||
        settings?.generalSettings?.phone ||
        settings?.profile?.phone ||
        settings?.brandingSettings?.phone ||
        (regionPreset?.phoneCode ? `${regionPreset.phoneCode} 12-345 6789` : "+60 12-345 6789"),
      email:
        settings?.docHeaderEmail ||
        settings?.email ||
        settings?.generalSettings?.email ||
        settings?.profile?.email ||
        settings?.brandingSettings?.email ||
        "support@pelsure.com",
      address:
        settings?.docHeaderAddress ||
        settings?.address ||
        settings?.generalSettings?.address ||
        settings?.profile?.address ||
        settings?.brandingSettings?.address ||
        "",
      website:
        settings?.website ||
        settings?.generalSettings?.website ||
        settings?.brandingSettings?.website ||
        "",
      docHeaderAgencyName: settings?.docHeaderAgencyName || settings?.agencyName,
      docSignatoryName: settings?.docSignatoryName || settings?.brokerName,
      docHeaderContact: settings?.docHeaderContact || settings?.phone,
      docHeaderEmail: settings?.docHeaderEmail || settings?.email,
      docHeaderAddress: settings?.docHeaderAddress || settings?.address,
      docHeaderRegulatorNotice: settings?.docHeaderRegulatorNotice || (settings?.regulator ? `Regulated by ${settings.regulator}` : "Regulated by BNM"),
      docDigitalSignature: settings?.docDigitalSignature || "",
      docAgencySeal: settings?.docAgencySeal || "",
      docSealScale: settings?.docSealScale ?? 90,
      docSealOpacity: settings?.docSealOpacity ?? 85,
      docFooterDisclaimer: settings?.docFooterDisclaimer || "",
      docHeaderStyle: settings?.docHeaderStyle || "dual",
    };

    const html = generateQuoteProposalHtml(quote, client || { displayName: clientName, phone: clientPhone }, agencyConfig);
    const waText = generateQuoteWhatsAppMessage(quote, client || { displayName: clientName, phone: clientPhone }, agencyConfig);

    setPreviewModalState({
      isOpen: true,
      title: [quoteReference, clientName, "Quotation Proposal"].filter(Boolean).join(" - "),
      policy: quote,
      client: client || { displayName: clientName, name: clientName, phone: clientPhone },
      agency: agencyConfig,
      htmlContent: html,
      whatsappText: waText,
      recipientPhone: clientPhone,
    });
  };

  const refreshQuotes = async () => {
    try {
      setLoading(true);
      const rows = await dbGetSavedQuotes();
      setQuoteDrafts(rows || []);
    } catch (error) {
      console.warn("[Quotes] Failed to refresh saved quotes", error);
    } finally {
      setLoading(false);
    }
  };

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

    const resolveDriver = (q) => {
      let raw = q.drivers || q.quoteData?.drivers || [];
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

      if (!list.length && q.quoteData?.drivers) {
        let qdDrivers = q.quoteData.drivers;
        if (typeof qdDrivers === "string") qdDrivers = parseSafe(qdDrivers) || qdDrivers;
        if (Array.isArray(qdDrivers)) list = qdDrivers;
        else if (Array.isArray(qdDrivers?.drivers)) list = qdDrivers.drivers;
      }

      const d = (Array.isArray(list) && list[0]) || (typeof list === "object" && !Array.isArray(list) ? list : {}) || {};

      const cl = clientLookup.get(String(q.clientId));
      const clientName = q.clientName || getClientName(cl) || q.quoteData?.policy?.insured_name || "";
      const clientIc = q.clientIc || cl?.idNumber || cl?.icNumber || q.quoteData?.policy?.insured_ic || "";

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

  const quoteExportColumns = useMemo(() => [
    { id: "quoteRef", label: "Quote Ref", category: "Core Identifiers", defaultSelected: true, get: (q) => getQuoteReference(q) || q.id || "" },
    { id: "broker", label: "Policy Handler / Broker", category: "Core Identifiers", defaultSelected: true, get: (q) => {
      return (
        q.policyHandler ||
        q.quoteData?.policy?.policyHandler ||
        q.quoteData?.setup?.policyHandler ||
        settings?.brokerName ||
        settings?.generalSettings?.brokerName ||
        settings?.profile?.name ||
        settings?.agencyName ||
        settings?.generalSettings?.agencyName ||
        "Licensed Broker"
      );
    }},
    { id: "status", label: "Status", category: "Core Identifiers", defaultSelected: true, get: (q) => normalizeQuoteStatus(q.status) },
    { id: "policyType", label: "Product / Policy Type", category: "Core Identifiers", defaultSelected: true, get: (q) => q.policyType || q.lineType || q.quoteData?.setup?.policyType || "" },
    { id: "insurer", label: "Preferred / Winning Insurer", category: "Core Identifiers", defaultSelected: true, get: (q) => q._insurer || resolveQuoteInsurer(q, policyIndex) },

    { id: "clientName", label: "Client Name", category: "Client & Contact", defaultSelected: true, get: (q) => q.clientName || getClientName(clientLookup.get(String(q.clientId))) || "Unknown" },
    { id: "clientPhone", label: "Client Phone", category: "Client & Contact", defaultSelected: true, get: (q) => q.clientPhone || clientLookup.get(String(q.clientId))?.phone || "" },
    { id: "clientEmail", label: "Client Email", category: "Client & Contact", defaultSelected: true, get: (q) => q.clientEmail || clientLookup.get(String(q.clientId))?.email || "" },

    { id: "effectiveDate", label: "Effective Date", category: "Schedule & Dates", defaultSelected: true, get: (q) => q.effectiveDate ? formatDate(q.effectiveDate) : "" },
    { id: "expiryDate", label: "Expiry Date", category: "Schedule & Dates", defaultSelected: true, get: (q) => q.expiryDate ? formatDate(q.expiryDate) : "" },

    { id: "sumInsured", label: "Sum Insured / IDV", category: "Financials & Premium", defaultSelected: true, get: (q) => Number(q.sumInsured || 0).toFixed(2) },
    { id: "grossPremium", label: "Gross Written Premium", category: "Financials & Premium", defaultSelected: true, get: (q) => resolveQuoteDisplayPremium(q, policies, (n) => n) },
    { id: "ncdPercent", label: "NCD %", category: "Financials & Premium", defaultSelected: true, get: (q) => q.ncdPercent != null ? `${q.ncdPercent}%` : "0%" },
    { id: "ncdAmount", label: "NCD Amount", category: "Financials & Premium", defaultSelected: true, get: (q) => Number(q.ncdAmount || 0).toFixed(2) },
    { id: "netPremium", label: "Net Premium", category: "Financials & Premium", defaultSelected: true, get: (q) => Number(q.netPremium || 0).toFixed(2) },
    { id: "totalDue", label: "Total Due", category: "Financials & Premium", defaultSelected: true, get: (q) => Number(q.totalDue || 0).toFixed(2) },
    { id: "commissionRate", label: "Commission Rate (%)", category: "Financials & Premium", defaultSelected: true, get: (q) => Number(q.commissionRate || 0).toFixed(2) },

    { id: "vehicleRegNo", label: "Vehicle Plate / Reg No", category: "Vehicle Particulars", defaultSelected: true, get: (q) => {
      const vList = parseSafe(q.vehicles) || (Array.isArray(q.vehicles) ? q.vehicles : null) || q.quoteData?.drivers?.vehicles || q.quoteData?.vehicles || [];
      const v = (Array.isArray(vList) && vList[0]) || (typeof vList === "object" ? vList : {}) || {};
      return v.plateNo || v.vehicleRegNo || v.regNo || "";
    }},
    { id: "vehicleMakeModel", label: "Vehicle Make & Model", category: "Vehicle Particulars", defaultSelected: true, get: (q) => {
      const vList = parseSafe(q.vehicles) || (Array.isArray(q.vehicles) ? q.vehicles : null) || q.quoteData?.drivers?.vehicles || q.quoteData?.vehicles || [];
      const v = (Array.isArray(vList) && vList[0]) || (typeof vList === "object" ? vList : {}) || {};
      return [v.year, v.make, v.model].filter(Boolean).join(" ") || v.makeModel || "";
    }},

    { id: "driverName", label: "Primary Driver Name", category: "Driver Particulars", defaultSelected: true, get: (q) => resolveDriver(q).name || "" },
    { id: "driverIc", label: `Driver ID / ${regionMeta.personalIdType}`, category: "Driver Particulars", defaultSelected: true, get: (q) => resolveDriver(q).icNumber || "" },
    { id: "driverLicense", label: "Driver License Number", category: "Driver Particulars", defaultSelected: true, get: (q) => resolveDriver(q).licenseNumber || "" },
    { id: "driverRelationship", label: "Driver Relationship", category: "Driver Particulars", defaultSelected: true, get: (q) => resolveDriver(q).relationship || "" },

    { id: "ownDamageExcess", label: "Own Damage Excess / Deductible", category: "Coverage & Terms", defaultSelected: true, get: (q) => {
      const cov = parseSafe(q.coverage) || q.quoteData?.coverage || {};
      const exc = cov.ownDamageExcess ?? cov.collision ?? cov.collisionDeductible ?? (typeof cov.deductible === "number" ? cov.deductible : 0);
      return Number(exc || 0).toFixed(2);
    }},
    { id: "workshopType", label: "Workshop Classification", category: "Coverage & Terms", defaultSelected: true, get: (q) => {
      const cov = parseSafe(q.coverage) || q.quoteData?.coverage || {};
      return q.workshopType || cov.quoteWorkshop || cov.workshopType || "";
    }},
    { id: "createdAt", label: "Created Date", category: "Audit & Metadata", defaultSelected: true, get: (q) => formatDate(q.createdAt) },
    { id: "updatedAt", label: "Updated Date", category: "Audit & Metadata", defaultSelected: true, get: (q) => formatDate(q.updatedAt) },
  ], [settings, policyIndex, clientLookup, policies, regionMeta]);

  const handlePerformExport = async (chosenColumns, targetFilename, progressCb) => {
    let rowsToExport = [];
    if (selectedQuoteIds.size > 0 && !selectAllMatching) {
      rowsToExport = filteredQuotes.filter((q) => selectedQuoteIds.has(q.id));
    } else {
      if (isVirtualActive && loadQuoteDraftsPaged) {
        const fullPaged = await loadQuoteDraftsPaged({
          page: 1,
          pageSize: 100000,
          search: debouncedSearch,
          status: activeTab,
          sortBy,
          skipStateUpdate: true, // Prevents UI freeze & avoids table re-rendering!
        });
        rowsToExport = fullPaged?.items && fullPaged.items.length > 0 ? fullPaged.items : filteredQuotes;
      } else {
        rowsToExport = filteredQuotes;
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

  // ── KPI Stats (Total Database Values) ──
  const totalQuotes = quoteKPIs?.total ?? quotes.length;
  const boundQuotes = quoteKPIs?.bound ?? quotes.filter((q) => q._status === "Bound").length;
  const draftQuotes = quoteKPIs?.draft ?? quotes.filter((q) => q._status === "Draft").length;
  const quotedQuotes = quotes.filter((q) => q._status === "Quoted").length;
  const pipelinePremium = quotes.reduce((sum, q) => sum + (q._premiumNum || 0), 0);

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

    const prevQuotes = quotes.filter((q) => {
      const d = q.createdAt ? new Date(q.createdAt) : null;
      return d && d > compStart && d <= comparisonDate;
    });

    const prevBound = prevQuotes.filter((q) => q._status === "Bound").length;
    const prevDraft = prevQuotes.filter((q) => q._status === "Draft").length;
    const prevQuoted = prevQuotes.filter((q) => q._status === "Quoted").length;
    const prevPremium = prevQuotes.reduce((sum, q) => sum + (q._premiumNum || 0), 0);

    return {
      total: toTrend(totalQuotes, prevQuotes.length),
      drafts: toTrend(draftQuotes, prevDraft),
      quoted: toTrend(quotedQuotes, prevQuoted),
      bound: toTrend(boundQuotes, prevBound),
      premium: toTrend(pipelinePremium, prevPremium),
    };
  }, [quotes, totalQuotes, draftQuotes, quotedQuotes, boundQuotes, pipelinePremium]);

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col overflow-hidden px-6 py-5 gap-4">
      {/* ── Fixed KPI Cards Header ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 w-full shrink-0">
        <KPICard label="All Quotes" value={totalQuotes} sub="Pipeline drafts & quotes" trend={trendStats.total.label} trendTone={trendStats.total.tone} trendNote="vs last 30d" valueColor="text-foreground" />
        <KPICard label="Drafts" value={draftQuotes} sub="Work-in-progress" trend={trendStats.drafts.label} trendTone={trendStats.drafts.tone} trendNote="vs last 30d" valueColor="text-primary" />
        <KPICard label="Quoted" value={quotedQuotes} sub="Carrier rates received" trend={trendStats.quoted.label} trendTone={trendStats.quoted.tone} trendNote="vs last 30d" valueColor="text-amber-400" />
        <KPICard label="Bound" value={boundQuotes} sub="Issued policies" trend={trendStats.bound.label} trendTone={trendStats.bound.tone} trendNote="vs last 30d" valueColor="text-emerald-400" />
        <KPICard label="Pipeline Premium" value={fmt(pipelinePremium)} sub="Total quoted volume" trend={trendStats.premium.label} trendTone={trendStats.premium.tone} trendNote="vs last 30d" valueColor="text-primary" dataPrivacy="amount" />
      </div>

        {/* ── Table via TableShell ── */}
        <TableShell
          search={search}
          onSearch={(v) => { setSearch(v); setPage(1); setSelectAllMatching(false); }}
          searchPlaceholder="Search quote ref, client, phone, insurer"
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
          resultCount={totalQuoteCount}
          entityLabel="quote(s)"
          headers={QUOTE_COLUMNS.filter((c) => visibleColumns.includes(c.id)).map((c) => c.label)}
          selectedCount={selectedQuoteIds.size}
          totalCount={tabCount(activeTab)}
          allChecked={allSelected}
          someChecked={someSelected}
          onSelectAll={toggleSelectAll}
          selectAllMatching={selectAllMatching}
          onSelectAllMatching={(v) => {
            setSelectAllMatching(v);
            if (!v) setSelectedQuoteIds(new Set());
          }}
          extraActions={
            <>
              {selectedQuoteIds.size > 0 ? (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/30 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer"
                >
                  <Export size={14} /> Export selected ({selectAllMatching ? totalQuoteCount.toLocaleString() : selectedQuoteIds.size})
                </button>
              ) : null}

              <ColumnPicker
                columns={QUOTE_COLUMNS}
                visibleColumns={visibleColumns}
                onChange={setVisibleColumns}
                onReset={() => setVisibleColumns(typeof window !== "undefined" && window.innerWidth >= 1600 ? WIDE_QUOTE_COLUMNS : COMPACT_QUOTE_COLUMNS)}
              />
              <button
                type="button"
                onClick={refreshQuotes}
                className="flex items-center justify-center h-8 w-8 bg-background border border-border rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                title="Refresh Quotes from database"
                aria-label="Refresh quotes"
              >
                <ArrowClockwise size={15} className={loading ? "animate-spin text-primary" : ""} />
              </button>
            </>
          }
          onExportCsv={handleExportCsv}
        >
          {loading && quotes.length === 0 ? (
            <EmptyState
              icon={<Hourglass size={24} weight="duotone" className="animate-pulse" />}
              title="Loading saved quotes"
              subtitle="Loading quote drafts from your secure local database."
            />
          ) : paginatedQuotes.length === 0 ? (
            <EmptyState
              icon={<FileText size={24} weight="duotone" />}
              title="No saved quotes found"
              subtitle={search ? "Try a different search term or clear the filter." : "Saved quote drafts will appear here once they are persisted."}
            />
          ) : (
            paginatedQuotes.map((quote, idx) => {
              const client = quote.clientId != null ? clientLookup.get(String(quote.clientId)) : null;
              const clientName = getClientName(client) || quote.clientName || "Unknown";
              const clientPhone = client?.phone || client?.alternatePhone || client?.whatsapp || quote.clientPhone || null;
              const policyType = quote.policyType || quote.lineType || quote.quoteData?.setup?.policyType || quote.quoteData?.policyType || "—";
              const insurer = quote._insurer || resolveQuoteInsurer(quote, policyIndex);
              const premium = quote._premiumNum > 0 ? fmt(quote._premiumNum) : resolveQuoteDisplayPremium(quote, policyIndex, fmt);
              const status = quote._status || resolveQuoteStatus(quote, policyIndex);
              const quoteReference = getQuoteReference(quote);

              return (
                <tr key={quote.id} className="border-b border-border/60 last:border-0 hover:bg-muted/20">
                  <td className="w-9 2xl:w-10 px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle" onClick={(e) => e.stopPropagation()}>
                    <TableCheckbox
                      checked={selectedQuoteIds.has(quote.id)}
                      onChange={() => toggleSelectQuote(quote.id)}
                    />
                  </td>
                  {visibleColumns.includes("rowNum") && (
                    <td className="w-12 px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground tabular-nums">
                      {(page - 1) * rowsPerPage + idx + 1}
                    </td>
                  )}
                  {visibleColumns.includes("quoteRef") && (
                    <td className="max-w-[170px] 2xl:max-w-[220px] px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                      <button
                        type="button"
                        onClick={() => (status === "Bound" ? openPolicy(quote) : openQuote(quote))}
                        className="group inline-flex items-center gap-1.5 text-left font-semibold text-primary transition-colors hover:underline cursor-pointer"
                        title={status === "Bound" ? `View Policy (${quoteReference || "Quote"})` : `Open ${quoteReference || "Quote"}`}
                      >
                        <span className="truncate text-sm font-mono">{quoteReference || "—"}</span>
                      </button>
                    </td>
                  )}
                  {visibleColumns.includes("client") && (
                    <td className="max-w-[160px] 2xl:max-w-[200px] px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-medium text-xs">
                          {(clientName || "U").slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex flex-col justify-center">
                          {quote.clientId ? (
                            <button
                              type="button"
                              onClick={() => openClient(quote)}
                              className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline text-left cursor-pointer block"
                              title={`View Client: ${clientName}`}
                            >
                              {clientName}
                            </button>
                          ) : (
                            <div className="truncate text-sm font-medium text-foreground" title={clientName}>
                              {clientName}
                            </div>
                          )}
                          <div className="flex items-center gap-1 truncate text-[11px] text-muted-foreground" title={clientPhone || ""}>
                            <Phone size={10} />
                            <span>{clientPhone || "—"}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                  )}
                  {visibleColumns.includes("policyType") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-foreground overflow-hidden min-w-0" data-privacy="policy">
                      <div className="flex flex-col min-w-0">
                        <span className="font-medium text-foreground truncate block" title={policyType}>{policyType}</span>
                        {(() => {
                          const catMeta = getCommercialCategoryForPolicyType(policyType);
                          if (!catMeta) return null;
                          const IconComp = CATEGORY_ICONS[catMeta.iconName] || Buildings;
                          return (
                            <div className="flex items-center gap-1 mt-0.5 text-[11px] text-muted-foreground min-w-0">
                              <IconComp size={11} className="text-primary/80 shrink-0" />
                              <span className="truncate max-w-[170px]" title={catMeta.label}>{catMeta.label}</span>
                            </div>
                          );
                        })()}
                      </div>
                    </td>
                  )}
                  {visibleColumns.includes("insurer") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-foreground overflow-hidden min-w-0" data-privacy="insurer">
                      {typeof insurer === "string" && insurer.includes("Carriers Quoting") ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 truncate">
                          {insurer}
                        </span>
                      ) : (
                        <span className="truncate block" title={typeof insurer === "string" ? insurer : ""}>{insurer}</span>
                      )}
                    </td>
                  )}
                  {visibleColumns.includes("premium") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm font-medium text-foreground whitespace-nowrap tabular-nums" data-privacy="amount">
                      <span className="tabular-nums">{premium}</span>
                    </td>
                  )}
                  {visibleColumns.includes("status") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle">
                      <StatusBadge status={status} map={STATUS_MAP} />
                    </td>
                  )}
                  {visibleColumns.includes("createdAt") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground whitespace-nowrap tabular-nums" data-privacy="date">
                      <span className="tabular-nums">{formatDate(quote.createdAt)}</span>
                    </td>
                  )}
                  {visibleColumns.includes("updatedAt") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-sm text-muted-foreground whitespace-nowrap tabular-nums" data-privacy="date">
                      <span className="tabular-nums">{formatDate(quote.updatedAt)}</span>
                    </td>
                  )}
                  {visibleColumns.includes("actions") && (
                    <td className="px-2.5 2xl:px-4 py-2 2xl:py-2.5 align-middle text-right whitespace-nowrap">
                      <div className="relative inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                        {status === "Bound" ? (
                          <button
                            type="button"
                            onClick={() => openPolicy(quote)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 text-xs font-semibold text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors cursor-pointer"
                            title="View Bound Policy"
                          >
                            <ShieldCheck size={14} weight="bold" />
                            <span>View Policy</span>
                          </button>
                        ) : (status === "Draft" || status === "Quoted") ? (
                          <button
                            type="button"
                            onClick={() => openQuote(quote)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 text-xs font-medium text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                            title={status === "Quoted" ? "Review carrier rates & bind" : "Resume editing draft"}
                          >
                            <PencilSimple size={14} weight="bold" />
                            <span>Resume</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePrintProposal(quote)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                            title="Print Proposal / PDF"
                          >
                            <Printer size={14} />
                            <span>Proposal</span>
                          </button>
                        )}

                        {/* Unclipped Portal-based Overflow Kebab Menu */}
                        <QuoteActionMenu
                          quote={quote}
                          status={status}
                          openQuote={openQuote}
                          handlePrintProposal={handlePrintProposal}
                          openClient={openClient}
                          deleteQuoteDraft={deleteQuoteDraft}
                          openPolicy={openPolicy}
                        />
                      </div>
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </TableShell>

      {previewModalState.isOpen && (
        <DocumentPreviewModal
          isOpen={previewModalState.isOpen}
          onClose={() => setPreviewModalState((p) => ({ ...p, isOpen: false }))}
          mode="quote"
          title={previewModalState.title}
          quote={previewModalState.policy}
          client={previewModalState.client}
          agency={previewModalState.agency}
          htmlContent={previewModalState.htmlContent}
          whatsappText={previewModalState.whatsappText}
          recipientPhone={previewModalState.recipientPhone}
        />
      )}

      {/* ── Enterprise Export Customizer Modal ── */}
      <ExportCustomizerModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Quotes to CSV"
        entityKey="quotes"
        recordCount={selectedQuoteIds.size > 0 && !selectAllMatching ? selectedQuoteIds.size : (pagedQuotes?.totalCount || quotes.length)}
        isAllMatching={selectAllMatching || selectedQuoteIds.size === 0}
        defaultFilename={"quotes-master-list-" + new Date().toISOString().split("T")[0] + ".csv"}
        columns={quoteExportColumns}
        sampleRows={filteredQuotes.slice(0, 50)}
        onExport={handlePerformExport}
      />
    </div>
  );
}