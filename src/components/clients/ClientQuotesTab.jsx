import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  PencilSimple,
  Printer,
  DotsThreeVertical,
  ShieldCheck,
  Trash,
  Copy,
  Check,
  FileText,
  CopySimple,
  WarningCircle,
  Sparkle,
  Car,
  Buildings,
  House,
  FirstAid,
  Shield,
  Airplane,
  Heart,
  Motorcycle,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { useSettings } from "../../SettingsContext";
import { useCurrency } from "../../hooks/useCurrency";
import { normalizeQuoteSeed } from "../../lib/quoteSeed.js";
import { formatDateHuman } from "../../utils/formatDate.js";
import { showToast } from "../../utils/showToast";
import {
  generateQuoteProposalHtml,
  generateQuoteWhatsAppMessage,
} from "../../utils/documentStudio.js";
import DocumentPreviewModal from "../documents/DocumentPreviewModal.jsx";
import { resolveQuoteTargetPage, isCommercialPolicyType } from "../../config/quoteFieldHelper.js";
import useDebounce from "../../hooks/useDebounce";
import { FilterTabs } from "../ui/TableUI";

const PRIMARY_TABS = ["All", "Draft", "Quoted"];
const MORE_TABS = ["Bound", "Lost"];

// ── Helpers & Resolvers ───────────────────────────────────────────────

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeQuoteStatus(value) {
  const normalized = normalizeText(value);
  if (!normalized) return "Draft";
  if (
    ["draft", "saved", "pending", "in progress", "open"].includes(normalized) ||
    normalized.includes("draft")
  )
    return "Draft";
  if (
    ["quoted", "quote", "sent", "issued", "submitted"].includes(normalized) ||
    normalized.includes("quoted")
  )
    return "Quoted";
  if (
    ["bound", "active", "won", "completed"].includes(normalized) ||
    normalized.includes("bound")
  )
    return "Bound";
  if (
    ["lost", "declined", "rejected", "cancelled", "canceled", "expired", "lapsed"].includes(
      normalized
    ) ||
    normalized.includes("lost")
  )
    return "Lost";
  return String(value || "");
}

function looksLikeUuid(value) {
  const text = String(value || "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    text
  );
}

function getQuoteReference(quote) {
  const reference =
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
    null;

  return reference && !looksLikeUuid(reference) ? String(reference).trim() : null;
}

function findMatchedPolicyForQuote(quote, policies = []) {
  if (!quote || !Array.isArray(policies) || policies.length === 0) return null;
  const quoteRef = getQuoteReference(quote);
  const quoteId = quote?.id ? String(quote.id) : null;
  const clientId = quote?.clientId ? String(quote.clientId) : null;
  const boundPolicyId =
    quote?.boundPolicyId || quote?.policyId || quote?.quoteData?.boundPolicyId;

  for (const p of policies) {
    if (!p) continue;
    if (boundPolicyId && String(p.id) === String(boundPolicyId)) return p;
    if (
      quoteId &&
      (String(p.quoteDraftId) === quoteId ||
        String(p.quoteId) === quoteId ||
        String(p.id) === quoteId ||
        String(p.data?.quoteDraftId) === quoteId ||
        String(p.data?.quoteId) === quoteId)
    ) {
      return p;
    }
    if (
      quoteRef &&
      (p.quoteRef === quoteRef ||
        p.quoteNumber === quoteRef ||
        p.data?.quoteRef === quoteRef ||
        p.data?.quoteNumber === quoteRef)
    ) {
      if (clientId && p.clientId && String(p.clientId) !== clientId) continue;
      return p;
    }
  }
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

function resolveQuoteInsurer(quote, policies = []) {
  if (!quote) return "—";
  const matched = findMatchedPolicyForQuote(quote, policies);
  if (matched?.carrier || matched?.insurer || matched?.insurerName) {
    return matched.carrier || matched.insurer || matched.insurerName;
  }

  const status = resolveQuoteStatus(quote, policies);
  if (status === "Bound") {
    if (quote.winningCarrier && quote.winningCarrier.trim() !== "")
      return quote.winningCarrier;
    if (
      quote.insurer &&
      quote.insurer !== "—" &&
      quote.insurer.trim() !== "" &&
      !quote.insurer.includes("Carriers Quoting")
    )
      return quote.insurer;
    if (quote.carrier && quote.carrier !== "—" && quote.carrier.trim() !== "")
      return quote.carrier;
  }

  let rawData = quote.quoteData;
  if (typeof rawData === "string") {
    try {
      rawData = JSON.parse(rawData);
    } catch {
      rawData = {};
    }
  }
  if (!rawData && typeof quote.data === "string") {
    try {
      rawData = JSON.parse(quote.data);
    } catch {
      rawData = {};
    }
  }
  rawData = rawData || {};

  const explicit =
    rawData.selectedCarrier?.name ||
    rawData.selectedCarrier?.carrier ||
    rawData.winningQuote?.name ||
    rawData.winningQuote?.carrier ||
    null;
  if (explicit) return explicit;

  const setupCarriers = rawData.setup?.carriers || rawData.carriers || [];
  if (Array.isArray(setupCarriers)) {
    const enabled = setupCarriers.filter((c) => c && c.enabled !== false);
    if (enabled.length > 1) return `${enabled.length} Carriers Quoting`;
    if (enabled.length === 1 && enabled[0]?.name) return enabled[0].name;
  }

  if (quote.insurer && quote.insurer !== "—" && !quote.insurer.includes("Carriers Quoting")) {
    return quote.insurer;
  }

  return "—";
}

function resolveQuoteNumericPremium(quote, policies = []) {
  if (!quote) return 0;
  const matched = findMatchedPolicyForQuote(quote, policies);
  if (matched) {
    const num = Number(matched.premium ?? matched.annualPremium ?? matched.grossPremium ?? 0);
    if (Number.isFinite(num) && num > 0) return num;
  }

  let rawData = quote.quoteData;
  if (typeof rawData === "string") {
    try {
      rawData = JSON.parse(rawData);
    } catch {
      rawData = {};
    }
  }
  if (!rawData && typeof quote.data === "string") {
    try {
      rawData = JSON.parse(quote.data);
    } catch {
      rawData = {};
    }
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
    rawData.winningQuote?.annual,
    rawData.winningQuote?.premium,
    rawData.results?.[0]?.annual,
    rawData.results?.[0]?.premium,
    rawData.results?.[0]?.totalPayable,
    rawData.manualResults?.[0]?.annual,
    rawData.manualResults?.[0]?.premium,
  ];

  for (const c of candidates) {
    const num = Number(c);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
}

function getQuotePage(policyType, quoteData, explicitSourcePage = null) {
  return resolveQuoteTargetPage(policyType, quoteData, explicitSourcePage);
}

function getPolicyLineMeta(policyType, quoteData) {
  const norm = String(
    policyType || quoteData?.setup?.policyType || quoteData?.policy?.policyType || ""
  ).toLowerCase();

  if (isCommercialPolicyType(norm, quoteData)) {
    return { icon: Buildings, label: policyType || "Commercial Lines", category: "Commercial" };
  }

  if (norm.includes("motorcycle") || norm.includes("bike")) {
    return { icon: Motorcycle, label: "Motorcycle", category: "Personal Motor" };
  }
  if (
    norm.includes("motor") ||
    norm.includes("auto") ||
    norm.includes("vehicle") ||
    norm.includes("private car") ||
    (/\bcar\b/i.test(norm) && !norm.includes("contractor") && !norm.includes("all risk") && !norm.includes("erection"))
  ) {
    return { icon: Car, label: "Motor Vehicle", category: "Comprehensive Auto" };
  }
  if (
    norm.includes("commercial") ||
    norm.includes("business") ||
    norm.includes("package") ||
    norm.includes("liability")
  ) {
    return { icon: Buildings, label: "Commercial Lines", category: "Business" };
  }
  if (
    norm.includes("house") ||
    norm.includes("fire") ||
    norm.includes("dwelling") ||
    norm.includes("property")
  ) {
    return { icon: House, label: "Dwelling / Fire", category: "Property" };
  }
  if (norm.includes("health") || norm.includes("medic")) {
    return { icon: FirstAid, label: "Medical / Health", category: "Health" };
  }
  if (norm.includes("accident") || norm.includes("pa")) {
    return { icon: Shield, label: "Personal Accident", category: "Personal" };
  }
  if (norm.includes("travel")) {
    return { icon: Airplane, label: "Travel", category: "Transit" };
  }
  if (norm.includes("life") || norm.includes("term")) {
    return { icon: Heart, label: "Life / Term", category: "Life" };
  }
  return { icon: Buildings, label: policyType || "General Business", category: "Commercial" };
}

function getDisplayName(client) {
  if (!client) return "Unknown";
  return client.displayName || client.name || client.fullName || "Valued Client";
}

function cleanDigits(val) {
  return String(val || "").replace(/\D/g, "");
}

// ── Kebab Overflow Portal Menu ────────────────────────────────────────

function ClientQuoteActionMenu({
  quote,
  status,
  onResume,
  onPrintProposal,
  onDuplicate,
  onDiscard,
  onViewPolicy,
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
      const menuHeight = 220;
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
        btnRef.current &&
        !btnRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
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
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-all hover:bg-muted hover:text-foreground cursor-pointer focus:outline-none"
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
              backgroundColor: "hsl(var(--card))",
              boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
            }}
            onClick={(e) => e.stopPropagation()}
            className="rounded-xl border border-border p-1.5 shadow-2xl text-xs text-left select-none animate-in fade-in duration-100"
          >
            {status === "Bound" ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onViewPolicy(quote);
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
                    onResume(quote, { goToResults: true });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer font-medium"
                >
                  <Sparkle size={14} className="text-primary" weight="bold" />
                  <span>Review Rates & Bind</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onResume(quote, { goToForm: true });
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
                  onResume(quote);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer font-medium"
              >
                <PencilSimple size={14} />
                <span>Resume Draft</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onPrintProposal(quote);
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
                onDuplicate(quote);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <CopySimple size={14} />
              <span>Duplicate Quote</span>
            </button>

            <div className="my-1 border-t border-border/60" />

            {status !== "Bound" ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onDiscard(quote);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer font-medium"
              >
                <Trash size={14} />
                <span>Discard Draft</span>
              </button>
            ) : (
              <div
                title="Bound policies are permanent records and cannot be deleted"
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-muted-foreground/50 cursor-not-allowed"
              >
                <Trash size={14} />
                <span>Cannot Delete (Bound)</span>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

// ── Main Client Quotes Tab Component ──────────────────────────────────

export default function ClientQuotesTab({
  client,
  policies = [],
  settings = {},
  fmt,
  onStartNewQuote,
  setActivePage,
  setActivePageProp,
  setPolicyDraft,
  clientBreadcrumbSource,
  setClientBreadcrumbSource,
  setSelectedClient,
  setViewingClient,
  onSelectPolicy,
}) {
  const quoteDraftsStore = useAppStore((s) => s.quoteDrafts ?? []);
  const saveQuoteDraft = useAppStore((s) => s.saveQuoteDraft);
  const deleteQuoteDraft = useAppStore((s) => s.deleteQuoteDraft);
  const { regionPreset } = useSettings?.() || {};
  const { fmt: currencyFmt, symbol } = useCurrency();
  const formatMoney = fmt || currencyFmt;

  const [activeTab, setActiveTab] = useState("All");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [copiedRef, setCopiedRef] = useState(null);
  const [discardTarget, setDiscardTarget] = useState(null);

  // Document preview modal state
  const [previewModalState, setPreviewModalState] = useState({
    isOpen: false,
    title: "",
    quote: null,
    client: null,
    agency: null,
    htmlContent: "",
    whatsappText: "",
    recipientPhone: "",
  });

  // 1. Gather & match all quotes for this client
  const clientQuotes = useMemo(() => {
    if (!client) return [];
    const clientIdStr = String(client.id || "");
    const clientPhoneClean = cleanDigits(client.phone || client.mobile);
    const clientEmailNorm = normalizeText(client.email);
    const clientNameNorm = normalizeText(client.name || client.displayName);

    const matches = (quoteDraftsStore || []).filter((q) => {
      if (!q) return false;
      // Direct clientId matching
      if (q.clientId != null && String(q.clientId) === clientIdStr) return true;

      // Contact matching
      if (clientPhoneClean && q.clientPhone && cleanDigits(q.clientPhone) === clientPhoneClean) {
        return true;
      }
      if (clientEmailNorm && q.clientEmail && normalizeText(q.clientEmail) === clientEmailNorm) {
        return true;
      }
      if (clientNameNorm && q.clientName && normalizeText(q.clientName) === clientNameNorm) {
        return true;
      }
      if (
        clientNameNorm &&
        q.quoteData?.client?.name &&
        normalizeText(q.quoteData.client.name) === clientNameNorm
      ) {
        return true;
      }

      return false;
    });

    // Deduplicate by Quote Reference or ID
    const byRef = new Map();
    for (const q of matches) {
      const refKey = getQuoteReference(q) || String(q.id || "");
      if (!byRef.has(refKey)) {
        byRef.set(refKey, q);
      } else {
        const existing = byRef.get(refKey);
        const existingStatus = resolveQuoteStatus(existing, policies);
        const newStatus = resolveQuoteStatus(q, policies);
        if (newStatus === "Bound" && existingStatus !== "Bound") {
          byRef.set(refKey, q);
        } else if (
          new Date(q.updatedAt || q.savedAt || q.createdAt || 0) >
          new Date(existing.updatedAt || existing.savedAt || existing.createdAt || 0)
        ) {
          if (existingStatus !== "Bound" || newStatus === "Bound") {
            byRef.set(refKey, q);
          }
        }
      }
    }

    // Decorate each quote with resolved properties
    return Array.from(byRef.values())
      .map((q) => {
        const status = resolveQuoteStatus(q, policies);
        const insurer = resolveQuoteInsurer(q, policies);
        const premiumNum = resolveQuoteNumericPremium(q, policies);
        const lineMeta = getPolicyLineMeta(q.policyType, q.quoteData);
        const quoteRef = getQuoteReference(q) || `QUO-${String(q.id).slice(0, 6).toUpperCase()}`;
        return {
          ...q,
          _ref: quoteRef,
          _status: status,
          _insurer: insurer,
          _premiumNum: premiumNum,
          _lineMeta: lineMeta,
          _updatedTime: new Date(q.updatedAt || q.savedAt || q.createdAt || 0).getTime(),
        };
      })
      .sort((a, b) => b._updatedTime - a._updatedTime);
  }, [client, quoteDraftsStore, policies]);

  // Tab counts
  const tabCounts = useMemo(() => {
    let all = clientQuotes.length;
    let draft = 0;
    let quoted = 0;
    let bound = 0;
    let lost = 0;
    for (const q of clientQuotes) {
      if (q._status === "Draft") draft++;
      else if (q._status === "Quoted") quoted++;
      else if (q._status === "Bound") bound++;
      else if (q._status === "Lost") lost++;
    }
    return { All: all, Draft: draft, Quoted: quoted, Bound: bound, Lost: lost };
  }, [clientQuotes]);

  // Filtered list
  const filteredQuotes = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return clientQuotes.filter((item) => {
      if (activeTab !== "All" && item._status !== activeTab) return false;
      if (!q) return true;
      return (
        item._ref.toLowerCase().includes(q) ||
        item._insurer.toLowerCase().includes(q) ||
        item._lineMeta.label.toLowerCase().includes(q)
      );
    });
  }, [clientQuotes, activeTab, debouncedSearch]);

  // ── Actions ──────────────────────────────────────────────────────────

  const copyToClipboard = (text, id) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedRef(id);
    showToast(`Copied ${text}`, "info");
    setTimeout(() => setCopiedRef(null), 2000);
  };

  const handleResumeQuote = (quote, options = {}) => {
    if (!quote || !client?.id) return;
    const resolvedQuoteRef = quote._ref || getQuoteReference(quote);
    const policyType =
      quote.policyType ||
      quote.lineType ||
      quote.quoteData?.setup?.policyType ||
      quote.quoteData?.policyType ||
      null;

    let rawQuoteData = quote.quoteData || quote.data || {};
    if (typeof rawQuoteData === "string") {
      try {
        rawQuoteData = JSON.parse(rawQuoteData);
      } catch {
        rawQuoteData = {};
      }
    }
    if (rawQuoteData.quoteData && typeof rawQuoteData.quoteData === "object") {
      rawQuoteData = { ...rawQuoteData.quoteData, ...rawQuoteData };
    }
    if (quote.vehicles && (!rawQuoteData.vehicles || rawQuoteData.vehicles.length === 0)) {
      rawQuoteData.vehicles = quote.vehicles;
    }
    if (
      quote.drivers &&
      (!rawQuoteData.drivers ||
        (Array.isArray(rawQuoteData.drivers) && rawQuoteData.drivers.length === 0))
    ) {
      rawQuoteData.drivers = quote.drivers;
    }
    if (quote.incidents && !rawQuoteData.incidents) {
      rawQuoteData.incidents = quote.incidents;
    }

    const seedData = normalizeQuoteSeed(rawQuoteData);
    const targetFormPage = getQuotePage(policyType, seedData, quote.sourcePage || seedData?.sourcePage);

    useAppStore.getState().setActiveClientId(client.id);
    if (typeof setViewingClient === "function") setViewingClient(client.id);
    if (typeof setSelectedClient === "function") setSelectedClient(client);
    if (typeof setClientBreadcrumbSource === "function")
      setClientBreadcrumbSource("ClientView");

    setPolicyDraft({
      clientId: client.id,
      clientName: getDisplayName(client),
      clientPhone: client.phone || "",
      clientEmail: client.email || "",
      clientIdNo: client.idNumber || client.registrationNumber || client.nric || "",
      policyType: quote.policyType || targetFormPage,
      targetPage: targetFormPage,
      sourcePage: quote.sourcePage || seedData?.sourcePage || targetFormPage,
      origin: "ClientView",
      returnPage: "ClientView",
      returnTab: "quotes",
      returnClientId: client.id,
      returnBreadcrumbSource: clientBreadcrumbSource || "Clients",
      editingPolicy: null,
      needsTxTypePrompt: false,
      quoteData: seedData,
      vehicles: seedData.vehicles || seedData.drivers?.vehicles || quote.vehicles || [],
      restoredDraftId: quote.id || null,
      quoteReference: resolvedQuoteRef,
      quoteNumber: resolvedQuoteRef,
      currentStep: quote.currentStep ?? 0,
    });

    const destination =
      !options?.goToForm &&
      (options?.goToResults ||
        quote._status === "Quoted" ||
        (Array.isArray(seedData?.results) && seedData.results.length > 0))
        ? "QuoteResults"
        : targetFormPage;

    if (typeof setActivePageProp === "function") setActivePageProp(destination);
    else if (typeof setActivePage === "function") setActivePage(destination);
  };

  const handlePrintProposal = (quote) => {
    if (!quote) return;
    const quoteReference = quote._ref || getQuoteReference(quote) || "Proposal";
    const clientName = getDisplayName(client);
    const clientPhone =
      client?.phone || client?.alternatePhone || client?.whatsapp || quote.clientPhone || "";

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
        settings?.generalSettings?.brokerName ||
        settings?.profile?.name ||
        "Authorized Broker",
      licenseNumber:
        settings?.generalSettings?.licenseNo ||
        settings?.generalSettings?.licenseNumber ||
        settings?.licenseNumber ||
        "N/A",
      phone: settings?.generalSettings?.phone || settings?.phone || "",
      email: settings?.generalSettings?.email || settings?.email || "",
      address: settings?.generalSettings?.address || settings?.address || "",
    };

    const html = generateQuoteProposalHtml(
      quote,
      client || { name: clientName, phone: clientPhone },
      agencyConfig
    );
    const whatsapp = generateQuoteWhatsAppMessage(
      quote,
      client || { name: clientName, phone: clientPhone },
      agencyConfig
    );

    setPreviewModalState({
      isOpen: true,
      title: `Quotation Proposal — ${quoteReference} (${clientName})`,
      quote: quote,
      client: client || { name: clientName, phone: clientPhone },
      agency: agencyConfig,
      htmlContent: html,
      whatsappText: whatsapp,
      recipientPhone: clientPhone,
    });
  };

  const handleDuplicateQuote = async (quote) => {
    if (!quote) return;
    try {
      const now = new Date().toISOString();
      const newId = `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const oldRef = quote._ref || getQuoteReference(quote) || "QUO";
      const newRef = `${oldRef}-COPY`;

      let rawData = quote.quoteData || quote.data || {};
      if (typeof rawData === "string") {
        try {
          rawData = JSON.parse(rawData);
        } catch {
          rawData = {};
        }
      }
      const clonedData = {
        ...rawData,
        quoteNumber: newRef,
        quoteRef: newRef,
        refNum: newRef,
      };

      const duplicatedDraft = {
        ...quote,
        id: newId,
        clientId: client.id,
        quoteNumber: newRef,
        quoteRef: newRef,
        refNum: newRef,
        status: "Draft",
        data: clonedData,
        quoteData: clonedData,
        createdAt: now,
        updatedAt: now,
        savedAt: now,
      };

      await saveQuoteDraft?.(duplicatedDraft);
      showToast(`Duplicated ${oldRef} as draft ${newRef}`, "success");
    } catch (err) {
      console.error("[ClientQuotesTab] Failed to duplicate quote", err);
      showToast("Failed to duplicate quotation", "error");
    }
  };

  const handleConfirmDiscard = async () => {
    if (!discardTarget?.id) return;
    try {
      await deleteQuoteDraft?.(discardTarget.id);
      showToast(`Discarded quote draft ${discardTarget._ref}`, "info");
      setDiscardTarget(null);
    } catch (err) {
      console.error("[ClientQuotesTab] Failed to delete draft", err);
      showToast("Failed to discard quote draft", "error");
    }
  };

  const handleViewBoundPolicy = (quote) => {
    const matched = findMatchedPolicyForQuote(quote, policies);
    if (matched && typeof onSelectPolicy === "function") {
      onSelectPolicy(matched);
    } else {
      showToast("Navigating to policy records...", "info");
    }
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-background p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5">
      {/* ── Top Header Bar ── */}
      <div className="flex items-center justify-between border-b border-border pb-4 gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-foreground tracking-tight">Quotations & Drafts</h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              <FileText size={13} weight="bold" /> {clientQuotes.length}{" "}
              {clientQuotes.length === 1 ? "Quote" : "Quotes"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Client insurance quotations, multi-carrier rate comparisons, and policy draft proposals.
          </p>
        </div>

        {/* Right Header Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Status Filter Tabs (Unified PelSure FilterTabs Standard) */}
          {clientQuotes.length > 0 && (
            <FilterTabs
              tabs={PRIMARY_TABS}
              moreTabs={MORE_TABS}
              activeTab={activeTab}
              onChange={setActiveTab}
              getCount={(tab) => tabCounts[tab] ?? 0}
            />
          )}

          {/* Quick search input (only shown if > 5 quotes) */}
          {clientQuotes.length > 5 && (
            <div className="relative w-44">
              <MagnifyingGlass
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="w-full h-8 pl-7 pr-6 rounded-lg border border-border bg-card text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground border-none bg-transparent cursor-pointer p-0.5"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          )}

          {/* Primary Action Button */}
          <button
            type="button"
            onClick={onStartNewQuote}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer border-none bg-primary text-primary-foreground hover:opacity-90 shadow-xs transition-all whitespace-nowrap"
          >
            <Plus size={14} weight="bold" />
            <span>New Quote</span>
          </button>
        </div>
      </div>

      {/* ── Focused Dossier Table or Clean Empty State ── */}
      {filteredQuotes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 rounded-2xl border border-dashed border-border bg-card/40 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-muted/40 border border-border flex items-center justify-center text-muted-foreground">
            <FileText size={24} weight="duotone" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">
              {clientQuotes.length === 0
                ? `No Quotes on Record for ${getDisplayName(client)}`
                : "No Matching Quotations"}
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mt-1">
              {clientQuotes.length === 0
                ? "Start a quotation to compare multi-carrier underwriting rates across Motor, Commercial, Property, Health, or Liability."
                : "Try switching your status filter or clearing your search query."}
            </p>
          </div>
          <div className="pt-2">
            {clientQuotes.length === 0 ? (
              <button
                type="button"
                onClick={onStartNewQuote}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:opacity-90 cursor-pointer shadow-xs transition-opacity"
              >
                <Plus size={14} weight="bold" />
                <span>Start First Quote</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setActiveTab("All");
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-border bg-card text-foreground hover:bg-muted cursor-pointer transition-colors"
              >
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs w-full">
          <div className="overflow-x-auto w-full">
            <table className="w-full min-w-[760px] text-xs text-left border-collapse table-auto">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-3 px-4 text-xs font-semibold whitespace-nowrap min-w-[210px]">
                    Quote Reference & Coverage
                  </th>
                  <th className="py-3 px-4 text-xs font-semibold whitespace-nowrap min-w-[140px]">
                    Underwriter / Carrier
                  </th>
                  <th className="py-3 px-4 text-xs font-semibold whitespace-nowrap min-w-[110px] text-right">
                    Quoted Premium
                  </th>
                  <th className="py-3 px-4 text-xs font-semibold whitespace-nowrap min-w-[95px] text-center">
                    Status
                  </th>
                  <th className="py-3 px-4 text-xs font-semibold whitespace-nowrap min-w-[100px]">
                    Last Updated
                  </th>
                  <th className="py-3 px-4 text-xs font-semibold whitespace-nowrap min-w-[140px] text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredQuotes.map((quote, idx) => {
                  const LineIcon = quote._lineMeta.icon;
                  const isBound = quote._status === "Bound";
                  const isQuoted = quote._status === "Quoted";
                  const premiumDisplay =
                    quote._premiumNum > 0 ? formatMoney(quote._premiumNum) : "—";

                  return (
                    <tr
                      key={quote.id || idx}
                      onClick={() =>
                        isBound ? handleViewBoundPolicy(quote) : handleResumeQuote(quote)
                      }
                      className="hover:bg-muted/20 transition-colors cursor-pointer group"
                    >
                      {/* 1. Combined Quote Reference & Coverage Line */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-primary text-sm tracking-tight">
                              {quote._ref}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyToClipboard(quote._ref, quote._ref);
                              }}
                              className="text-muted-foreground/60 hover:text-foreground transition-colors p-1 rounded hover:bg-muted border-none bg-transparent cursor-pointer"
                              title="Copy Quote Reference"
                            >
                              {copiedRef === quote._ref ? (
                                <Check size={13} className="text-emerald-500 font-bold" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <LineIcon size={13} weight="duotone" className="text-foreground shrink-0" />
                            <span className="font-medium text-foreground">{quote._lineMeta.label}</span>
                            <span>•</span>
                            <span className="text-[11px] text-muted-foreground/80">{quote._lineMeta.category}</span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Underwriter / Carrier */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-foreground text-xs">
                          {quote._insurer}
                        </div>
                      </td>

                      {/* 3. Quoted Premium */}
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        {quote._premiumNum > 0 ? (
                          <span className="font-bold font-mono text-foreground text-xs">
                            {premiumDisplay}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs font-mono">—</span>
                        )}
                      </td>

                      {/* 4. Status Badge */}
                      <td className="py-3 px-4 whitespace-nowrap text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                            isBound
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : isQuoted
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                              : quote._status === "Lost"
                              ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                              : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
                          {quote._status}
                        </span>
                      </td>

                      {/* 5. Last Updated */}
                      <td className="py-3 px-4 whitespace-nowrap text-muted-foreground text-xs font-mono">
                        {formatDateHuman(quote.updatedAt || quote.savedAt || quote.createdAt)}
                      </td>

                      {/* 6. Actions */}
                      <td
                        className="py-3 px-4 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          {isBound ? (
                            <button
                              type="button"
                              onClick={() => handleViewBoundPolicy(quote)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors cursor-pointer"
                              title="View bound policy"
                            >
                              <ShieldCheck size={14} weight="bold" />
                              <span>View Policy</span>
                            </button>
                          ) : isQuoted ? (
                            <button
                              type="button"
                              onClick={() => handleResumeQuote(quote, { goToResults: true })}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                              title="Review carrier rates & bind"
                            >
                              <Sparkle size={14} weight="bold" />
                              <span>Rates</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleResumeQuote(quote)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                              title="Resume quote wizard"
                            >
                              <PencilSimple size={14} weight="bold" />
                              <span>Resume</span>
                            </button>
                          )}

                          {/* Proposal Button */}
                          <button
                            type="button"
                            onClick={() => handlePrintProposal(quote)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                            title="Print / View Proposal PDF"
                          >
                            <Printer size={14} />
                            <span>Proposal</span>
                          </button>

                          {/* Kebab Action Menu */}
                          <ClientQuoteActionMenu
                            quote={quote}
                            status={quote._status}
                            onResume={handleResumeQuote}
                            onPrintProposal={handlePrintProposal}
                            onDuplicate={handleDuplicateQuote}
                            onDiscard={(q) => setDiscardTarget(q)}
                            onViewPolicy={handleViewBoundPolicy}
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

      {/* ── Safe In-App Discard Confirmation Modal ── */}
      {discardTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-150">
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-rose-500">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center">
                <WarningCircle size={22} weight="bold" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-foreground">Discard Quotation Draft?</h4>
                <p className="text-xs text-muted-foreground font-mono">
                  {discardTarget._ref}
                </p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Are you sure you want to discard this quotation draft? This draft will be
              permanently deleted from local records.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setDiscardTarget(null)}
                className="h-8 px-3 rounded-lg text-xs font-medium border border-border bg-card text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 transition-colors cursor-pointer shadow-xs"
              >
                Discard Draft
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Document Preview Modal ── */}
      {previewModalState.isOpen && (
        <DocumentPreviewModal
          isOpen={previewModalState.isOpen}
          onClose={() => setPreviewModalState((p) => ({ ...p, isOpen: false }))}
          mode="quote"
          title={previewModalState.title}
          quote={previewModalState.quote}
          client={previewModalState.client}
          agency={previewModalState.agency}
          htmlContent={previewModalState.htmlContent}
          whatsappText={previewModalState.whatsappText}
          recipientPhone={previewModalState.recipientPhone}
        />
      )}
    </div>
  );
}
