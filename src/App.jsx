import React, { useState, useEffect, useRef, useCallback, memo } from "react";
import "./App.css";
import useAppStore from "./store/useAppStore";
import useAuthStore from "./store/useAuthStore";
import { useSettings } from "./SettingsContext";
import useNotifications from "./hooks/useNotifications";

// Pages
import Login              from "./pages/Login";
import Dashboard          from "./pages/Dashboard";
import Clients            from "./pages/Clients";
import Policies           from "./pages/Policies";
import Quotes             from "./pages/Quotes";
import NewClient          from "./pages/NewClient";
import ImportClients      from "./pages/ImportClients";
import PolicyTransactions from "./pages/PolicyTransactions";
import ClaimTransactions  from "./pages/ClaimTransactions";
import Renewals           from "./pages/Renewals";
import Commission         from "./pages/Commission";
import Followups          from "./pages/Followups";
import Reports            from "./pages/Reports";
import TaxInvoices        from "./pages/TaxInvoices";
import StatutoryDocs      from "./pages/StatutoryDocs";
import Settings           from "./pages/Settings";
import AgencyStudio       from "./pages/AgencyStudio";
import Help               from "./pages/Help";
import AccountSettings    from "./pages/AccountSettings";
import { getAiPanelComponent } from "./plugins/aiPluginBridge";
import ClientView         from "./pages/ClientView";
import AutoQuote          from "./pages/AutoQuote";
import GenericQuote       from "./pages/GenericQuote";
import CommercialLines    from "./pages/CommercialLines";
import QuoteResults       from "./pages/QuoteResults";
import AddClaim from "./pages/AddClaim";
import AddPolicy from "./pages/AddPolicy";
import ReviewQuoteDraft from "./pages/ReviewQuoteDraft";
import MigrationCenter from "./pages/MigrationCenter";
import AIInbox from "./pages/AIInbox";
import FirstRunWizard from "./pages/FirstRunWizard";
import Leads from "./pages/Leads";
import { resolveQuoteTargetPage } from "./config/quoteFieldHelper.js";

// Initialize Inbox Watcher (it automatically handles auth states)
import "./lib/inboxWatcher";
import { startLeadSyncScheduler } from "./lib/leadAutomationEngine";
// Layout Components
import Sidebar     from "./components/ui/Sidebar";
import TopBar      from "./components/ui/TopBar";
import SearchModal from "./components/ui/SearchModal";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import BrokerChecklistDrawer from "./components/onboarding/BrokerChecklistDrawer";
import SpotlightTour from "./components/onboarding/SpotlightTour";
import WelcomeSetupModal, { isWelcomeModalSeen, setWelcomeModalSeen } from "./components/onboarding/WelcomeSetupModal";
import VaultRestorePromptModal, { isVaultPromptDismissed } from "./components/onboarding/VaultRestorePromptModal";
import ToastNotification from "./components/ui/ToastNotification";
import LockScreenModal from "./components/auth/LockScreenModal";
import { WarningCircle, ArrowCounterClockwise, House } from "@phosphor-icons/react";

// ─── Hub Error Fallback (Per-Tab Graceful Degradation) ───────────────────────
function HubErrorFallback({ hubKey, error, onReset, onGoDashboard }) {
  const hubName = hubKey || "Workspace View";
  return (
    <div className="flex h-full w-full items-center justify-center p-6 bg-background">
      <div className="w-full max-w-lg rounded-2xl border border-destructive/30 bg-card p-6 shadow-2xl backdrop-blur-md">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive border border-destructive/20">
            <WarningCircle size={28} weight="duotone" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-bold text-foreground">
              {hubName} View Protected
            </h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              An unexpected display issue occurred in the {hubName} section. All your underlying policy records, client files, and local SQLite data remain <strong className="text-emerald-500 font-semibold">100% safe & intact</strong>.
            </p>

            <div className="mt-3 rounded-lg border border-border/80 bg-muted/40 p-3 font-mono text-[11px] text-foreground break-words select-all">
              <div className="font-bold text-destructive">
                {error?.name || "Render Alert"}: {error?.message || (typeof error === "string" ? error : "Component encountered an unhandled state")}
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 transition-all cursor-pointer"
              >
                <ArrowCounterClockwise size={14} weight="bold" />
                Reload Tab
              </button>

              <button
                type="button"
                onClick={onGoDashboard}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-all cursor-pointer"
              >
                <House size={14} />
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Standalone Ghost Driver Highlight Overlay ───────────────────────────────
function HighlightOverlay({ highlightedElement }) {
  if (!highlightedElement) return null;
  let el = null;
  try {
    el =
      document.getElementById(highlightedElement) ||
      (typeof CSS !== "undefined" && CSS.escape
        ? document.querySelector(`[data-tour-id="${CSS.escape(highlightedElement)}"]`)
        : null);
  } catch {
    el = null;
  }
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return (
    <div
      style={{
        position: "fixed",
        top: rect.top - 5,
        left: rect.left - 5,
        width: rect.width + 10,
        height: rect.height + 10,
        border: "3px solid hsl(var(--primary))",
        borderRadius: "8px",
        boxShadow: "0 0 16px hsl(var(--primary) / 0.5), 0 0 45px hsl(var(--primary) / 0.25)",
        pointerEvents: "none",
        zIndex: 9999,
        animation: "pulse 1.5s infinite",
      }}
    />
  );
}

// ─── Keep-Alive Hub Resolver ──────────────────────────────────────────────────
export function resolveActiveHubKey(active) {
  const norm = String(active || "").trim().toLowerCase();
  if (norm === "dashboard") return "Dashboard";
  if (norm === "clients" || norm === "allclients") return "Clients";
  if (norm === "policies") return "Policies";
  if (norm === "quotes") return "Quotes";
  if (norm === "leads") return "Leads";
  if (norm === "claimtransactions" || norm === "claims") return "ClaimTransactions";
  if (norm === "policylifecycle" || norm === "policytransactions") return "PolicyLifecycle";
  if (norm === "cashreceipts" || norm === "accountingcash") return "CashReceipts";
  if (norm === "taxinvoices" || norm === "reporttaxinvoices") return "TaxInvoices";
  if (norm === "generalledger" || norm === "accountingledger") return "GeneralLedger";
  if (norm === "statutorydocs" || norm === "reportstatutorydocs") return "StatutoryDocs";
  if (norm.startsWith("renewal")) return "Renewals";
  if (norm.startsWith("commission") || norm.includes("trust") || norm.includes("remittance")) return "Commission";
  if (norm.startsWith("followup") || norm.startsWith("follow-up")) return "Followups";
  if (norm === "reports" || norm === "reportbusiness" || norm === "reportclients" || norm === "reportcommission") return "Reports";
  if (norm === "aiinbox" || norm === "inbox") return "AIInbox";
  if (norm === "agencystudio") return "AgencyStudio";
  if (norm === "settings") return "Settings";
  if (norm === "help") return "Help";
  if (norm === "accountsettings") return "AccountSettings";
  return null;
}

// ─── Primary Hub Component (Kept Alive in DOM) ───────────────────────────────
const KeepAliveHub = React.memo(
function KeepAliveHub({
  hubKey,
  isActive = false,
  activePage,
  setActivePage,
  editingClient,
  setEditingClient,
  viewingClient,
  setViewingClient,
  selectedClient,
  setSelectedClient,
  viewingPolicy,
  setViewingPolicy,
  policyDraft,
  clientBreadcrumbSource,
  setClientBreadcrumbSource,
  clientViewTab,
  setClientViewTab,
  contextData,
  handleClientViewBack,
  handleQuoteWizardBack,
}) {
  switch (hubKey) {
    case "Dashboard":
      return (
        <Dashboard
          isActive={isActive}
          setActivePage={setActivePage}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
        />
      );

    case "Leads":
      return (
        <Leads
          isActive={isActive}
          setActivePage={setActivePage}
          setEditingClient={setEditingClient}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
        />
      );

    case "Clients":
      return (
        <Clients
          isActive={isActive}
          setActivePage={setActivePage}
          setEditingClient={setEditingClient}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
          onEditClient={(c) => {
            setEditingClient(c);
            setActivePage("EditClient");
          }}
          onClientClick={(c) => {
            setViewingClient(c.id);
            setSelectedClient(c);
            setClientBreadcrumbSource("Clients");
            setActivePage("ClientView");
          }}
        />
      );

    case "Policies":
      return (
        <Policies
          isActive={isActive}
          setActivePage={setActivePage}
          setViewingPolicy={setViewingPolicy}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
        />
      );

    case "Quotes":
      return (
        <Quotes
          isActive={isActive}
          setActivePage={setActivePage}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
        />
      );

    case "ClaimTransactions":
      return (
        <ClaimTransactions
          isActive={isActive}
          setActivePage={setActivePage}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
          setClientViewTab={setClientViewTab}
        />
      );

    case "PolicyLifecycle":
      return (
        <PolicyTransactions
          key="lifecycle"
          isActive={isActive}
          initialViewMode="lifecycle"
          setActivePage={setActivePage}
          setViewingPolicy={setViewingPolicy}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
          setClientViewTab={setClientViewTab}
        />
      );

    case "CashReceipts":
      return (
        <PolicyTransactions
          key="banking"
          isActive={isActive}
          initialViewMode="banking"
          setActivePage={setActivePage}
          setViewingPolicy={setViewingPolicy}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
          setClientViewTab={setClientViewTab}
        />
      );

    case "GeneralLedger":
      return (
        <PolicyTransactions
          key="ledger"
          isActive={isActive}
          initialViewMode="ledger"
          setActivePage={setActivePage}
          setViewingPolicy={setViewingPolicy}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
          setClientViewTab={setClientViewTab}
        />
      );

    case "TaxInvoices":
      return (
        <TaxInvoices
          isActive={isActive}
          setActivePage={setActivePage}
        />
      );

    case "StatutoryDocs":
      return (
        <StatutoryDocs
          isActive={isActive}
          setActivePage={setActivePage}
        />
      );

    case "Renewals": {
      const p = String(activePage || "").toLowerCase();
      let subPage = "All";
      if (p === "renewalsthismonth") subPage = "Due This Month";
      else if (p === "renewalsnextmonth") subPage = "Due Next Month";
      else if (p === "renewalsoverdue") subPage = "Overdue";
      return (
        <Renewals
          isActive={isActive}
          subPage={subPage}
          setActivePage={setActivePage}
          setViewingPolicy={setViewingPolicy}
          setViewingClient={setViewingClient}
          initialSearch={contextData?.search}
        />
      );
    }

    case "Commission": {
      const p = String(activePage || "").toLowerCase();
      let view = "overview";
      if (p === "commissionreceived") view = "received";
      else if (p === "commissionpending") view = "pending";
      else if (p.includes("trust") || p.includes("remit")) view = "trust";
      return (
        <Commission
          isActive={isActive}
          view={view}
          setActivePage={setActivePage}
          initialSearch={contextData?.search}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setViewingPolicy={setViewingPolicy}
          setClientViewTab={setClientViewTab}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
        />
      );
    }

    case "Followups": {
      const p = String(activePage || "").toLowerCase();
      let view = "all";
      if (p === "followupstoday") view = "today";
      else if (p === "followupsoverdue") view = "overdue";
      else if (p === "followupsdone") view = "done";
      return (
        <Followups
          isActive={isActive}
          view={view}
          setActivePage={setActivePage}
          initialSearch={contextData?.search}
        />
      );
    }

    case "Reports": {
      const p = String(activePage || "").toLowerCase();
      let defaultTab = "Business Summary";
      if (p === "reportclients") defaultTab = "Client Report";
      else if (p === "reportcommission") defaultTab = "Commission Report";
      return (
        <Reports
          isActive={isActive}
          defaultTab={defaultTab}
          setActivePage={setActivePage}
        />
      );
    }

    case "AIInbox":
      return <AIInbox setActivePage={setActivePage} />;

    case "AgencyStudio":
      return <AgencyStudio />;

    case "Settings":
      return <Settings />;

    case "Help":
      return <Help />;

    case "AccountSettings":
      return <AccountSettings />;

    default:
      return null;
  }
},
(prevProps, nextProps) => {
  // 1. If this hub was inactive and is STILL inactive -> ZERO work, skip re-render completely!
  if (!prevProps.isActive && !nextProps.isActive) {
    return true;
  }
  // 2. If active status toggled (active <-> inactive) -> MUST re-render so child hub receives new isActive!
  if (prevProps.isActive !== nextProps.isActive) {
    return false;
  }
  // 3. For an active hub that remains active: only re-render if sub-route or contextual props changed!
  if (
    nextProps.hubKey === "Renewals" ||
    nextProps.hubKey === "Commission" ||
    nextProps.hubKey === "Reports" ||
    nextProps.hubKey === "Followups"
  ) {
    if (prevProps.activePage !== nextProps.activePage) return false;
  }

  return (
    prevProps.policyDraft === nextProps.policyDraft &&
    prevProps.editingClient === nextProps.editingClient &&
    prevProps.viewingClient === nextProps.viewingClient &&
    prevProps.selectedClient === nextProps.selectedClient &&
    prevProps.viewingPolicy === nextProps.viewingPolicy &&
    prevProps.clientViewTab === nextProps.clientViewTab &&
    prevProps.contextData === nextProps.contextData
  );
}
);

// ─── Transient Wizards & Dynamic Detail Pages (Mounted on demand) ─────────────
function TransientPage({
  active,
  setActivePage,
  editingClient,
  setEditingClient,
  viewingClient,
  setViewingClient,
  selectedClient,
  setSelectedClient,
  viewingPolicy,
  setViewingPolicy,
  clients,
  policies,
  policyDraft,
  clientBreadcrumbSource,
  setClientBreadcrumbSource,
  clientViewTab,
  setClientViewTab,
  contextData,
  handleClientViewBack,
  handleQuoteWizardBack,
}) {
  const norm = String(active || "").trim().toLowerCase();

  switch (norm) {
    case "clientview":
      return (
        <ClientView
          clientId={(typeof viewingClient === "object" ? viewingClient?.id : viewingClient) || useAppStore.getState().activeClientId}
          initialTab={clientViewTab}
          onTabChange={setClientViewTab}
          onBack={handleClientViewBack}
          setActivePage={setActivePage}
          selectedClient={selectedClient}
          setSelectedClient={setSelectedClient}
          setViewingClient={setViewingClient}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
          clientBreadcrumbSource={clientBreadcrumbSource}
        />
      );

    case "newclient":
    case "addclient":
      return (
        <NewClient
          onBack={() => setActivePage("Clients")}
          setActivePage={setActivePage}
          setSelectedClient={setSelectedClient}
          onClientCreated={(clientId) => {
            const createdClient =
              clients.find((c) => String(c.id) === String(clientId)) || null;

            setViewingClient(clientId);
            setSelectedClient(createdClient);
            setClientBreadcrumbSource("Clients");
            setActivePage("ClientView");
          }}
        />
      );

    case "editclient": {
      const fallbackEditTarget = editingClient || selectedClient || viewingClient;
      const editId =
        fallbackEditTarget?.id ||
        (typeof fallbackEditTarget === "string" ? fallbackEditTarget : null) ||
        useAppStore.getState().activeClientId ||
        null;
      const latestClient = editId
        ? (clients || []).find((c) => String(c.id) === String(editId)) ||
          (typeof fallbackEditTarget === "object" && fallbackEditTarget?.id ? fallbackEditTarget : null)
        : (typeof fallbackEditTarget === "object" && fallbackEditTarget?.id ? fallbackEditTarget : null);
      if (editId && !latestClient && (!clients || clients.length === 0)) {
        return (
          <div className="flex h-full w-full items-center justify-center bg-background text-muted-foreground text-sm">
            Loading client record...
          </div>
        );
      }
      return (
        <NewClient
          key={editId ? `edit-${editId}` : "new-client"}
          onBack={() => setActivePage("Clients")}
          editData={latestClient}
          setActivePage={setActivePage}
          setSelectedClient={setSelectedClient}
        />
      );
    }

    case "importclients":
      return <ImportClients setActivePage={setActivePage} />;

    case "autoquote":
      return (
        <AutoQuote
          onBack={handleQuoteWizardBack}
          setActivePage={setActivePage}
          initialPolicyType={policyDraft?.policyType}
          clientBreadcrumbSource={clientBreadcrumbSource}
        />
      );

    case "genericquote":
      return (
        <GenericQuote
          policyType={policyDraft?.policyType}
          clientId={policyDraft?.clientId}
          onBack={handleQuoteWizardBack}
          setActivePage={setActivePage}
          clientBreadcrumbSource={clientBreadcrumbSource}
        />
      );

    case "commerciallines":
      return (
        <CommercialLines
          onBack={handleQuoteWizardBack}
          setActivePage={setActivePage}
          clientBreadcrumbSource={clientBreadcrumbSource}
        />
      );

    case "quoteresults":
      return (
        <QuoteResults
          onBack={() => {
            if (policyDraft?.sourcePage && policyDraft.sourcePage !== "ClientView" && policyDraft.sourcePage !== "Quotes") {
              setActivePage(policyDraft.sourcePage);
              return;
            }
            const target = resolveQuoteTargetPage(policyDraft?.policyType, policyDraft?.quoteData, policyDraft?.sourcePage);
            setActivePage(target);
          }}
          setActivePage={setActivePage}
        />
      );

    case "reviewquotedraft":
      return <ReviewQuoteDraft setActivePage={setActivePage} />;

    case "addclaim":
      return (
        <AddClaim
          onBack={() => setActivePage("ClaimTransactions")}
          setActivePage={setActivePage}
        />
      );

    case "addpolicy":
      return (
        <AddPolicy
          setActivePage={setActivePage}
          onBack={() => setActivePage("Policies")}
        />
      );

    case "migrationcenter":
      return <MigrationCenter />;

    case "taxinvoices":
    case "reporttaxinvoices":
      return (
        <TaxInvoices
          clients={clients}
          policies={policies}
          setActivePage={setActivePage}
        />
      );

    case "statutorydocs":
    case "reportstatutorydocs":
      return (
        <StatutoryDocs
          clients={clients}
          policies={policies}
          setActivePage={setActivePage}
        />
      );

    default:
      return (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="text-base font-semibold text-foreground mb-2">
            {active} — Coming Soon
          </div>
          <div className="text-sm text-muted-foreground mb-4">
            This screen is on the roadmap.
          </div>
          <button
            type="button"
            onClick={() => setActivePage("Dashboard")}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Return to Dashboard
          </button>
        </div>
      );
  }
}

// ─── App ──────────────────────────────────────────────────────────────────────
function App() {
  const { settings }  = useSettings();
  const notifications = useNotifications();
  const notifCount    = notifications.length;

  const clients     = useAppStore((s) => s.clients);
  const policies    = useAppStore((s) => s.policies);
  const policyDraft = useAppStore((s) => s.policyDraft);

  const activePage = useAppStore((s) => s.activePage);
  const setActivePage = useAppStore((s) => s.setActivePage);
  const hasCompletedOnboarding = useAppStore((s) => s.hasCompletedOnboarding);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const showFlightChecklist = useAppStore((s) => s.showFlightChecklist);
  const setShowFlightChecklist = useAppStore((s) => s.setShowFlightChecklist);
  const showProductTour = useAppStore((s) => s.showProductTour);
  const setShowProductTour = useAppStore((s) => s.setShowProductTour);
  const showWelcomeModal = useAppStore((s) => s.showWelcomeModal);
  const setShowWelcomeModal = useAppStore((s) => s.setShowWelcomeModal);
  const [showVaultPrompt, setShowVaultPrompt] = useState(false);

  // ── Active Hub Resolver & Keep-Alive Hub Registry ──
  const activeHubKey = resolveActiveHubKey(activePage);
  const [visitedHubs, setVisitedHubs] = useState(() => {
    const initial = resolveActiveHubKey(activePage) || "Dashboard";
    return [initial];
  });

  useEffect(() => {
    if (activeHubKey) {
      setVisitedHubs((prev) => (prev.includes(activeHubKey) ? prev : [...prev, activeHubKey]));
    }
  }, [activeHubKey]);

  const showSearch = useAppStore(state => state.showSearch);
  const setShowSearch = useAppStore(state => state.setShowSearch);
  const [sidebarOpen,   setSidebarOpen]   = useState(true);
  const showAI = useAppStore(state => state.showAI);
  const setShowAI = useAppStore(state => state.setShowAI);
  const highlightedElement = useAppStore(state => state.highlightedElement);
  const readSessionState = (key, fallback = null) => {
    try {
      if (typeof window === "undefined" || !window.sessionStorage) return fallback;
      const raw = window.sessionStorage.getItem(key);
      if (!raw || raw === "undefined" || raw === "null" || raw.trim() === "") return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  };

  const [openMenu,      setOpenMenu]      = useState(null);
  const [editingClient, setEditingClient] = useState(() => readSessionState("pelsure_editing_client", null));
  const [viewingClient, setViewingClient] = useState(() => readSessionState("pelsure_viewing_client", null));
  const [selectedClient, setSelectedClient] = useState(() => readSessionState("pelsure_selected_client", null));

  useEffect(() => {
    try {
      if (editingClient) window.sessionStorage?.setItem("pelsure_editing_client", JSON.stringify(editingClient));
      else window.sessionStorage?.removeItem("pelsure_editing_client");
    } catch {}
  }, [editingClient]);

  useEffect(() => {
    try {
      if (viewingClient) window.sessionStorage?.setItem("pelsure_viewing_client", JSON.stringify(viewingClient));
      else window.sessionStorage?.removeItem("pelsure_viewing_client");
    } catch {}
  }, [viewingClient]);

  useEffect(() => {
    try {
      if (selectedClient) window.sessionStorage?.setItem("pelsure_selected_client", JSON.stringify(selectedClient));
      else window.sessionStorage?.removeItem("pelsure_selected_client");
    } catch {}
  }, [selectedClient]);

  // Native HWND Guard: Whenever the AI Panel is closed, hide any native child webviews (WhatsApp)
  useEffect(() => {
    if (!showAI) {
      import("@tauri-apps/api/core")
        .then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {}))
        .catch(() => {});
    }
  }, [showAI]);

  // AI Agentic Sync & Client Navigation Sync
  const activeClientId = useAppStore((s) => s.activeClientId);
  useEffect(() => {
    if (!activeClientId) return;
    const rawViewingId = typeof viewingClient === "object" ? viewingClient?.id : viewingClient;
    if (String(activeClientId) !== String(rawViewingId || "")) {
      setViewingClient(activeClientId);
      const curPage = useAppStore.getState().activePage;
      const protectedPages = [
        "ClientView",
        "AutoQuote",
        "CommercialLines",
        "GenericQuote",
        "QuoteResults",
        "Quotes",
        "Policies",
        "PolicyLifecycle",
        "PolicyTransactions",
        "CashReceipts",
        "TaxInvoices",
        "GeneralLedger",
        "StatutoryDocs",
        "ClaimTransactions",
        "Commission",
        "NewClient",
        "EditClient",
        "MigrationCenter",
      ];
      if (!protectedPages.includes(curPage)) {
        useAppStore.getState().setActivePage("ClientView");
      }
    }
  }, [activeClientId, viewingClient]);

  // Handle immediate AI & External Client Navigation Dispatches
  useEffect(() => {
    const handleNavClient = (e) => {
      const cId = e.detail?.clientId;
      const cObj = e.detail?.client;
      const targetTab = e.detail?.tab || "overview";
      setClientViewTab(targetTab);
      try { window.sessionStorage?.setItem("pelsure_client_view_tab", targetTab); } catch {}
      if (cId) {
        setViewingClient(cId);
        if (cObj) setSelectedClient(cObj);
        setActivePage("ClientView");
      }
    };
    const handleNavTab = (e) => {
      const targetTab = e.detail?.tab || e.detail?.tabId;
      if (targetTab) {
        setClientViewTab(targetTab);
        try { window.sessionStorage?.setItem("pelsure_client_view_tab", targetTab); } catch {}
      }
    };
    window.addEventListener("pelsure-navigate-client", handleNavClient);
    window.addEventListener("pelsure-navigate-tab", handleNavTab);
    return () => {
      window.removeEventListener("pelsure-navigate-client", handleNavClient);
      window.removeEventListener("pelsure-navigate-tab", handleNavTab);
    };
  }, [setActivePage]);

  const [viewingPolicy, setViewingPolicy] = useState(null);
  const [clientViewTab, setClientViewTab] = useState(() => readSessionState("pelsure_client_view_tab", "overview"));
  const [showNotif,     setShowNotif]     = useState(false);
  const [clientBreadcrumbSource, setClientBreadcrumbSource] = useState(() => readSessionState("pelsure_client_breadcrumb_source", "Clients"));
  const [contextData, setContextData] = useState(null);

  useEffect(() => {
    try {
      if (clientViewTab) window.sessionStorage?.setItem("pelsure_client_view_tab", JSON.stringify(clientViewTab));
    } catch {}
  }, [clientViewTab]);

  useEffect(() => {
    try {
      if (clientBreadcrumbSource) window.sessionStorage?.setItem("pelsure_client_breadcrumb_source", JSON.stringify(clientBreadcrumbSource));
    } catch {}
  }, [clientBreadcrumbSource]);

  const { isAuthenticated, isLoading, initAuth, logout, isLocked, lockSession, togglePrivacyMode, privacyMode } = useAuthStore();

  useEffect(() => {
    initAuth();
    useAppStore.getState().setActivePage("Dashboard");
  }, [initAuth]);

  // Eager automatic database hydration for all business slices (when workspace is unlocked)
  useEffect(() => {
    if (!isAuthenticated || isLocked) return;
    import("./db/useAppStore.db").then(({ initDbStore }) => {
      initDbStore(true);
    }).catch((err) => console.warn("[App] Eager hydration failed:", err));
  }, [isAuthenticated, isLocked]);

  // Auto-skip wizard if they have data but onboarding flag is false
  useEffect(() => {
    if (isAuthenticated && !hasCompletedOnboarding) {
      if (clients.length > 0 || policies.length > 0) {
        completeOnboarding();
      }
    }
  }, [isAuthenticated, hasCompletedOnboarding, clients.length, policies.length, completeOnboarding]);

  useEffect(() => {
    if (!viewingClient) return; // don't wipe selectedClient

    const targetId = typeof viewingClient === "object" ? viewingClient?.id : viewingClient;
    const strTarget = String(targetId || "").trim().toLowerCase();
    const found =
      (strTarget
        ? clients.find(
            (c) =>
              String(c.id || "").toLowerCase() === strTarget ||
              String(c.clientNumber || "").toLowerCase() === strTarget ||
              String(c.sourceRecordId || "").toLowerCase() === strTarget
          )
        : null) || null;

    if (found) {
      setSelectedClient((prev) => (prev === found ? prev : found));
    } else if (typeof viewingClient === "object" && viewingClient.id) {
      setSelectedClient((prev) => (prev === viewingClient ? prev : viewingClient));
    } else if (targetId) {
      useAppStore.getState().getClientById?.(targetId).then((dbFound) => {
        if (dbFound) {
          setSelectedClient((prev) => (prev === dbFound ? prev : dbFound));
        }
      });
    }
  }, [viewingClient, clients]);

  // Wrap navigation from sidebar/topbar to clear lingering search context
  const handleMenuNav = useCallback((page) => {
    setContextData(null);
    React.startTransition(() => {
      setActivePage(page);
    });
  }, [setActivePage]);

  const handleClientViewBack = useCallback(() => {
    if (clientBreadcrumbSource === "Policies") {
      setActivePage("Policies");
    } else if (clientBreadcrumbSource === "Claims") {
      setActivePage("ClaimTransactions");
    } else if (clientBreadcrumbSource === "Commission") {
      setActivePage("Commission");
    } else if (clientBreadcrumbSource === "CashReceipts") {
      setActivePage("CashReceipts");
    } else if (clientBreadcrumbSource === "GeneralLedger") {
      setActivePage("GeneralLedger");
    } else if (clientBreadcrumbSource === "PolicyTransactions" || clientBreadcrumbSource === "PolicyLifecycle") {
      setActivePage("PolicyLifecycle");
    } else {
      setActivePage("Clients");
    }
    setSelectedClient(null);
  }, [clientBreadcrumbSource, setActivePage, setSelectedClient]);

  const handleQuoteWizardBack = useCallback(() => {
    const isFromClient =
      policyDraft?.sourcePage === "ClientView" ||
      policyDraft?.origin === "ClientView" ||
      policyDraft?.returnPage === "ClientView" ||
      clientBreadcrumbSource === "ClientView";

    const targetClientId =
      policyDraft?.returnClientId ||
      policyDraft?.clientId ||
      (typeof viewingClient === "object" ? viewingClient?.id : viewingClient);

    if (isFromClient || (targetClientId && clientBreadcrumbSource !== "Quotes")) {
      if (targetClientId) {
        setViewingClient(targetClientId);
        const clientObj = (clients || []).find((c) => String(c.id) === String(targetClientId));
        if (clientObj) setSelectedClient(clientObj);
        useAppStore.getState().setActiveClientId?.(targetClientId);
      }
      setClientViewTab(policyDraft?.returnTab || "quotes");
      if (policyDraft?.returnBreadcrumbSource) {
        setClientBreadcrumbSource(policyDraft.returnBreadcrumbSource);
      }
      setActivePage("ClientView");
      return;
    }

    if (clientBreadcrumbSource === "Quotes") {
      setActivePage("Quotes");
    } else if (clientBreadcrumbSource === "Policies") {
      setActivePage("Policies");
    } else {
      if (targetClientId) {
        setViewingClient(targetClientId);
        const clientObj = (clients || []).find((c) => String(c.id) === String(targetClientId));
        if (clientObj) setSelectedClient(clientObj);
        useAppStore.getState().setActiveClientId?.(targetClientId);
        setClientViewTab("quotes");
        setActivePage("ClientView");
      } else {
        setActivePage("Quotes");
      }
    }
  }, [policyDraft, clientBreadcrumbSource, viewingClient, clients, setViewingClient, setSelectedClient, setClientViewTab, setClientBreadcrumbSource, setActivePage]);

  // ── 5-Step Action & Navigation History (Escape: Back / F1: Forward) ────
  const isNavigatingHistoryRef = useRef(false);
  const currentNavSnapshotRef = useRef({
    page: activePage,
    clientId: typeof viewingClient === "object" ? viewingClient?.id : viewingClient,
    clientTab: clientViewTab,
    breadcrumbSource: clientBreadcrumbSource,
  });

  // Automatically track every page transition and tab switch across the whole app
  useEffect(() => {
    const rawClientId = typeof viewingClient === "object" ? viewingClient?.id : viewingClient;
    const newSnapshot = {
      page: activePage,
      clientId: rawClientId || null,
      clientTab: activePage === "ClientView" ? clientViewTab : null,
      breadcrumbSource: clientBreadcrumbSource || "Clients",
    };

    if (isNavigatingHistoryRef.current) {
      currentNavSnapshotRef.current = newSnapshot;
      return;
    }

    const previous = currentNavSnapshotRef.current;
    if (
      previous &&
      (previous.page !== newSnapshot.page ||
       previous.clientId !== newSnapshot.clientId ||
       previous.clientTab !== newSnapshot.clientTab)
    ) {
      useAppStore.getState().pushNavHistory?.(previous);
      currentNavSnapshotRef.current = newSnapshot;
    } else {
      currentNavSnapshotRef.current = newSnapshot;
    }
  }, [activePage, viewingClient, clientViewTab, clientBreadcrumbSource]);

  const restoreNavSnapshot = useCallback((target) => {
    if (!target || !target.page) return;
    isNavigatingHistoryRef.current = true;

    // Restore Client info
    if (target.clientId != null) {
      const targetId = String(target.clientId);
      setViewingClient(targetId);
      const foundClient = (clients || []).find((c) => String(c.id) === targetId);
      if (foundClient) setSelectedClient(foundClient);
      useAppStore.getState().setActiveClientId?.(targetId);
    } else if (target.page !== "ClientView") {
      setViewingClient(null);
      setSelectedClient(null);
      useAppStore.getState().setActiveClientId?.(null);
    }

    // Restore Tab
    if (target.clientTab) {
      setClientViewTab(target.clientTab);
    }

    // Restore Breadcrumb source
    if (target.breadcrumbSource) {
      setClientBreadcrumbSource(target.breadcrumbSource);
    }

    // Restore Page
    if (target.page) {
      setActivePage(target.page);
    }

    currentNavSnapshotRef.current = {
      page: target.page,
      clientId: target.clientId || null,
      clientTab: target.page === "ClientView" ? (target.clientTab || "overview") : null,
      breadcrumbSource: target.breadcrumbSource || "Clients",
    };

    setTimeout(() => {
      isNavigatingHistoryRef.current = false;
    }, 60);
  }, [clients, setActivePage, setViewingClient, setSelectedClient, setClientViewTab, setClientBreadcrumbSource]);

  const handleStepBack = useCallback(() => {
    const rawClientId = typeof viewingClient === "object" ? viewingClient?.id : viewingClient;
    const currentSnapshot = {
      page: activePage,
      clientId: rawClientId || null,
      clientTab: activePage === "ClientView" ? clientViewTab : null,
      breadcrumbSource: clientBreadcrumbSource || "Clients",
    };

    const popped = useAppStore.getState().popNavHistoryBack?.();
    if (popped) {
      useAppStore.getState().pushNavHistoryForward?.(currentSnapshot);
      restoreNavSnapshot(popped);
      return;
    }

    // Fallback if history stack is empty: hierarchical fallback
    const pageAliasMap = {
      policies: "Policies",
      renewals: "Renewals",
      claims: "ClaimTransactions",
      claimtransactions: "ClaimTransactions",
      clients: "Clients",
      leads: "Leads",
      quotes: "Quotes",
      inbox: "AIInbox",
      aiinbox: "AIInbox",
      dashboard: "Dashboard",
      commission: "Commission",
      followups: "Followups",
      "follow-ups": "Followups",
      settings: "Settings",
      agencystudio: "AgencyStudio",
      help: "Help",
      migrationcenter: "MigrationCenter",
    };
    const normPage = pageAliasMap[String(activePage || "").toLowerCase()] || activePage;

    if (normPage === "ClientView") {
      handleClientViewBack();
      return;
    }
    if (normPage === "AutoQuote" || normPage === "GenericQuote" || normPage === "CommercialLines") {
      handleQuoteWizardBack();
      return;
    }
    if (normPage === "QuoteResults" || normPage === "ReviewQuoteDraft") {
      setActivePage("Quotes");
      return;
    }
    if (normPage === "AddClaim") {
      setActivePage("ClaimTransactions");
      return;
    }
    if (normPage === "AddPolicy" || normPage === "PolicyLifecycle" || normPage === "PolicyTransactions") {
      setActivePage("Policies");
      return;
    }
    if (normPage === "AddClient" || normPage === "EditClient" || normPage === "NewClient" || normPage === "ImportClients") {
      setActivePage("Clients");
      return;
    }
  }, [activePage, viewingClient, clientViewTab, clientBreadcrumbSource, restoreNavSnapshot, handleClientViewBack, handleQuoteWizardBack, setActivePage]);

  const handleStepForward = useCallback(() => {
    const rawClientId = typeof viewingClient === "object" ? viewingClient?.id : viewingClient;
    const currentSnapshot = {
      page: activePage,
      clientId: rawClientId || null,
      clientTab: activePage === "ClientView" ? clientViewTab : null,
      breadcrumbSource: clientBreadcrumbSource || "Clients",
    };

    const poppedForward = useAppStore.getState().popNavHistoryForward?.();
    if (poppedForward) {
      useAppStore.getState().pushNavHistory?.(currentSnapshot);
      restoreNavSnapshot(poppedForward);
    }
  }, [activePage, viewingClient, clientViewTab, clientBreadcrumbSource, restoreNavSnapshot]);

  // ── Global keyboard shortcuts ──────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      const key = String(e.key || "").toLowerCase();

      // 1. Open / Toggle Omni Search (Ctrl + K / Cmd + K)
      if (isCmdOrCtrl && (key === "k" || e.code === "KeyK")) {
        e.preventDefault();
        setShowSearch((prev) => !prev);
        return;
      }

      // 2. Open / Toggle AI Panel (Ctrl + / or Cmd + /) — also auto-collapses/expands Sidebar via showAI state
      if (isCmdOrCtrl && (e.key === "/" || e.key === "?" || e.code === "Slash" || e.code === "NumpadDivide")) {
        e.preventDefault();
        setShowAI(!Boolean(useAppStore.getState().showAI));
        return;
      }

      // 3. Toggle / Collapse Sidebar (Ctrl + B / Cmd + B)
      if (isCmdOrCtrl && (key === "b" || e.code === "KeyB") && !e.shiftKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("pelsure-toggle-sidebar"));
        return;
      }

      // 4. Escape: Close overlays, blur active inputs, or step back one level (up to 5 steps)
      if (e.key === "Escape") {
        if (showSearch) {
          e.preventDefault();
          setShowSearch(false);
          return;
        }
        if (showNotif) {
          e.preventDefault();
          setShowNotif(false);
          return;
        }
        if (useAppStore.getState().showAI) {
          e.preventDefault();
          setShowAI(false);
          return;
        }

        // Guard: if user is typing in a form input, textarea, or content-editable, blur it
        const activeEl = document.activeElement;
        const isInput =
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.tagName === "SELECT" ||
            activeEl.isContentEditable ||
            activeEl.getAttribute("role") === "textbox");
        if (isInput) {
          activeEl.blur();
          return;
        }

        // Guard: if any visible modal, drawer, or dialog overlay is open, let the modal close itself
        const openDialogs = Array.from(document.querySelectorAll("[role='dialog'], .fixed.inset-0"));
        const hasVisibleModalOrDrawer = openDialogs.some((el) => {
          if (!el) return false;
          if (typeof el.checkVisibility === "function") return el.checkVisibility();
          return Boolean(el.offsetWidth || el.offsetHeight || el.getClientRects()?.length);
        });
        if (hasVisibleModalOrDrawer) {
          return;
        }

        e.preventDefault();
        handleStepBack();
        return;
      }

      // 5. F1: Move forward one step in navigation history (up to 5 steps forward)
      if (e.key === "F1") {
        const activeEl = document.activeElement;
        const isInput =
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.tagName === "SELECT" ||
            activeEl.isContentEditable ||
            activeEl.getAttribute("role") === "textbox");
        if (isInput) return;

        const forwardDialogs = Array.from(document.querySelectorAll("[role='dialog'], .fixed.inset-0"));
        const hasVisibleForwardModal = forwardDialogs.some((el) => {
          if (!el) return false;
          if (typeof el.checkVisibility === "function") return el.checkVisibility();
          return Boolean(el.offsetWidth || el.offsetHeight || el.getClientRects()?.length);
        });
        if (hasVisibleForwardModal) return;

        e.preventDefault();
        handleStepForward();
        return;
      }

      // 6. New Client (Ctrl + N / Cmd + N)
      if (isCmdOrCtrl && (key === "n" || e.code === "KeyN") && !e.shiftKey) {
        e.preventDefault();
        setEditingClient(null);
        setViewingClient(null);
        setActivePage("AddClient");
        setOpenMenu("Clients");
        return;
      }

      // 7. New Policy / AutoQuote (Ctrl + P / Cmd + P)
      if (isCmdOrCtrl && (key === "p" || e.code === "KeyP") && !e.shiftKey) {
        e.preventDefault();
        setActivePage("AutoQuote");
        return;
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [
    setActivePage,
    setShowAI,
    showSearch,
    showNotif,
    handleStepBack,
    handleStepForward,
    setEditingClient,
    setViewingClient,
    setOpenMenu,
  ]);

  // ── Auto-Lock Feature ──────────────────────────────────────────────────────
  const lastActiveTimeRef = useRef(Date.now());
  const lastMousePosRef = useRef({ x: null, y: null });

  // Update activity timestamp safely with noise / unfocused filtering
  const recordUserActivity = useCallback((e) => {
    // If window doesn't have focus, ignore mouse moves (e.g. user working in Chrome over PelSure)
    if (!document.hasFocus() && e?.type === "mousemove") {
      return;
    }

    if (e && e.type === "mousemove") {
      if (lastMousePosRef.current.x !== null && lastMousePosRef.current.y !== null) {
        const dx = Math.abs(e.clientX - lastMousePosRef.current.x);
        const dy = Math.abs(e.clientY - lastMousePosRef.current.y);
        if (dx < 12 && dy < 12) {
          return; // Ignore micro-jitter and optical sensor drift
        }
      }
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    }

    lastActiveTimeRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || isLocked) return;
    
    // Fresh login/unlock: Reset activity timestamp to current time immediately
    lastActiveTimeRef.current = Date.now();
    lastMousePosRef.current = { x: null, y: null };

    const autoLockSetting = settings?.autoLockMinutes;
    if (!autoLockSetting || String(autoLockSetting).toLowerCase() === "never") return;
    
    const minutesNum = parseFloat(String(autoLockSetting));
    if (isNaN(minutesNum) || minutesNum <= 0) return;
    const timeoutMs = Math.round(minutesNum * 60 * 1000);
    console.log(`[AutoLock] Engine active: monitoring inactivity (timeout: ${timeoutMs / 1000}s / ${minutesNum} min)`);

    const enforceLock = () => {
      const elapsed = Date.now() - lastActiveTimeRef.current;
      if (elapsed >= timeoutMs) {
        console.log(`[AutoLock] Locking workspace: ${Math.round(elapsed / 1000)}s inactive (threshold: ${Math.round(timeoutMs / 1000)}s)`);
        lockSession();
      }
    };

    const handleInteraction = (e) => {
      const elapsed = Date.now() - lastActiveTimeRef.current;
      if (elapsed >= timeoutMs) {
        enforceLock();
        return;
      }
      recordUserActivity(e);
    };

    const handleKeyDown = (e) => {
      // Global shortcut: Ctrl+Shift+P / Cmd+Shift+P (Toggle Privacy Mode)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "P" || e.key === "p")) {
        e.preventDefault();
        togglePrivacyMode();
      }
      // Global shortcut: Ctrl+Shift+L / Cmd+Shift+L (Lock Workspace Immediately)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "L" || e.key === "l")) {
        e.preventDefault();
        lockSession();
      }
      handleInteraction(e);
    };

    const events = ["mousemove", "mousedown", "click", "scroll", "touchstart"];
    events.forEach((evt) => window.addEventListener(evt, handleInteraction, { passive: true }));
    window.addEventListener("keydown", handleKeyDown);

    const handleFocusOrVisibility = () => {
      enforceLock();
    };
    window.addEventListener("focus", handleFocusOrVisibility);
    document.addEventListener("visibilitychange", handleFocusOrVisibility);

    // Background 5s ticker for inactive timeout
    const ticker = setInterval(enforceLock, 5000);

    return () => {
      clearInterval(ticker);
      events.forEach((evt) => window.removeEventListener(evt, handleInteraction));
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("focus", handleFocusOrVisibility);
      document.removeEventListener("visibilitychange", handleFocusOrVisibility);
    };
  }, [isAuthenticated, isLocked, settings?.autoLockMinutes, lockSession, togglePrivacyMode, recordUserActivity]);

  // ── Background Inbound Lead Auto-Sync Heartbeat (90s) ──
  useEffect(() => {
    if (!isAuthenticated || isLocked) return;
    
    // Request desktop push notification permission if enabled
    if (settings?.desktopPush !== false) {
      import("./utils/desktopNotification.js").then(({ requestNotificationPermission }) => {
        requestNotificationPermission().catch(() => {});
      });
    }

    const cleanupScheduler = startLeadSyncScheduler(90000);

    // Auto-navigate to Leads when user activates/focuses window after a notification
    let lastLeadIngestTime = 0;
    const onLeadIngest = () => {
      lastLeadIngestTime = Date.now();
    };
    const onFocusWindow = () => {
      if (Date.now() - lastLeadIngestTime < 25000) {
        lastLeadIngestTime = 0;
        useAppStore.getState().setActivePage?.("Leads");
      }
    };
    window.addEventListener("pelsure:lead_ingested", onLeadIngest);
    window.addEventListener("focus", onFocusWindow);

    return () => {
      if (typeof cleanupScheduler === "function") cleanupScheduler();
      window.removeEventListener("pelsure:lead_ingested", onLeadIngest);
      window.removeEventListener("focus", onFocusWindow);
    };
  }, [isAuthenticated, isLocked, settings?.desktopPush]);

  // --- FIRST-INSTALL VAULT RESTORE & WELCOME SETUP TRIGGER ---
  useEffect(() => {
    if (isAuthenticated && activePage === "Dashboard") {
      if (!isVaultPromptDismissed()) {
        const timer = setTimeout(() => {
          setShowVaultPrompt(true);
        }, 350);
        return () => clearTimeout(timer);
      } else if (!isWelcomeModalSeen()) {
        const timer = setTimeout(() => {
          setShowWelcomeModal(true);
        }, 400);
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthenticated, activePage, setShowWelcomeModal]);

  // --- GHOST DRIVER: HIGHLIGHT EFFECT ---
  useEffect(() => {
    if (highlightedElement) {
      const el = document.getElementById(highlightedElement) || document.querySelector(`[data-tour-id="${highlightedElement}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const timer = setTimeout(() => {
          useAppStore.getState().setHighlightedElement(null);
        }, 4000);
        return () => clearTimeout(timer);
      }
    }
  }, [highlightedElement]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background text-foreground">
        <div className="animate-spin text-4xl">⟳</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  if (isLocked) {
    return <LockScreenModal />;
  }

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden bg-background text-foreground ${privacyMode ? "pelsure-privacy-mode" : ""}`}
      onClick={() => setShowNotif(false)}
    >
      <Sidebar
        activePage={activePage}
        setActivePage={handleMenuNav}
        openMenu={openMenu}
        setOpenMenu={setOpenMenu}
        onSearchOpen={() => setShowSearch(true)}
      />

      <div className="flex-1 flex flex-col overflow-hidden">
            <TopBar
              activePage={activePage}
              openMenu={openMenu}
              currentClient={selectedClient}
              editingClient={editingClient}
              currentPolicy={viewingPolicy || null}
              clientBreadcrumbSource={clientBreadcrumbSource}
              showAI={showAI}
              setShowAI={setShowAI}
              showNotif={showNotif}
              setShowNotif={setShowNotif}
              notifications={notifications}
              notifCount={notifCount}
              setActivePage={handleMenuNav}
              setEditingClient={setEditingClient}
              setOpenMenu={setOpenMenu}
              onSearchOpen={() => setShowSearch(true)}
              setViewingClient={setViewingClient}
              setSelectedClient={setSelectedClient}
              setViewingPolicy={setViewingPolicy}
              setClientViewTab={setClientViewTab}
              setClientBreadcrumbSource={setClientBreadcrumbSource}
            />

        <div className="flex-1 flex overflow-hidden min-w-0">
          <div className="@container flex-1 overflow-y-auto overflow-x-hidden min-w-0">
            {/* ── 1. Primary Hubs Container (True Keep-Alive DOM Persistence) ── */}
            {visitedHubs.map((hubKey) => {
              const isCurrent = hubKey === activeHubKey;
              return (
                <div
                  key={hubKey}
                  style={{ display: isCurrent ? "block" : "none" }}
                  className={`h-full w-full min-h-0 ${isCurrent ? "tab-page-enter" : ""}`}
                >
                  <ErrorBoundary
                    onGoDashboard={() => setActivePage("Dashboard")}
                    fallback={({ error, resetError }) => (
                      <HubErrorFallback
                        hubKey={hubKey}
                        error={error}
                        onReset={resetError}
                        onGoDashboard={() => setActivePage("Dashboard")}
                      />
                    )}
                  >
                    <KeepAliveHub
                      hubKey={hubKey}
                      isActive={isCurrent}
                      activePage={activePage}
                      setActivePage={setActivePage}
                      editingClient={editingClient}
                      setEditingClient={setEditingClient}
                      viewingClient={viewingClient}
                      setViewingClient={setViewingClient}
                      selectedClient={selectedClient}
                      setSelectedClient={setSelectedClient}
                      viewingPolicy={viewingPolicy}
                      setViewingPolicy={setViewingPolicy}
                      policyDraft={policyDraft}
                      clientBreadcrumbSource={clientBreadcrumbSource}
                      setClientBreadcrumbSource={setClientBreadcrumbSource}
                      clientViewTab={clientViewTab}
                      setClientViewTab={setClientViewTab}
                      contextData={contextData}
                      handleClientViewBack={handleClientViewBack}
                      handleQuoteWizardBack={handleQuoteWizardBack}
                    />
                  </ErrorBoundary>
                </div>
              );
            })}

            {/* ── 2. Transient Wizards & Dynamic Detail Views ── */}
            {!activeHubKey && (
              <div className="h-full w-full block min-h-0 tab-page-enter">
                <ErrorBoundary
                  onGoDashboard={() => setActivePage("Dashboard")}
                  fallback={({ error, resetError }) => (
                    <HubErrorFallback
                      hubKey={activePage}
                      error={error}
                      onReset={resetError}
                      onGoDashboard={() => setActivePage("Dashboard")}
                    />
                  )}
                >
                  <TransientPage
                    active={activePage}
                    setActivePage={setActivePage}
                    editingClient={editingClient}
                    setEditingClient={setEditingClient}
                    viewingClient={viewingClient}
                    setViewingClient={setViewingClient}
                    selectedClient={selectedClient}
                    setSelectedClient={setSelectedClient}
                    viewingPolicy={viewingPolicy}
                    setViewingPolicy={setViewingPolicy}
                    clients={clients}
                    policies={policies}
                    policyDraft={policyDraft}
                    clientBreadcrumbSource={clientBreadcrumbSource}
                    setClientBreadcrumbSource={setClientBreadcrumbSource}
                    clientViewTab={clientViewTab}
                    setClientViewTab={setClientViewTab}
                    contextData={contextData}
                    handleClientViewBack={handleClientViewBack}
                    handleQuoteWizardBack={handleQuoteWizardBack}
                  />
                </ErrorBoundary>
              </div>
            )}

            <HighlightOverlay highlightedElement={highlightedElement} />
          </div>

          {showAI && (() => {
            const ActiveAIPanel = getAiPanelComponent();
            return ActiveAIPanel ? (
              <ActiveAIPanel
                onClose={() => setShowAI(false)}
                setActivePage={setActivePage}
                setViewingClient={setViewingClient}
                setSelectedClient={setSelectedClient}
                setClientViewTab={setClientViewTab}
                clientViewTab={clientViewTab}
                viewingClient={viewingClient}
                selectedClient={selectedClient}
              />
            ) : null;
          })()}
        </div>
      </div>

      {showSearch && (
        <SearchModal 
          onClose={() => setShowSearch(false)} 
          setActivePage={setActivePage}
          setViewingClient={setViewingClient}
          setSelectedClient={setSelectedClient}
          setViewingPolicy={setViewingPolicy}
          setClientBreadcrumbSource={setClientBreadcrumbSource}
          setClientViewTab={setClientViewTab}
          setContextData={setContextData}
          onSelect={(r) => {
            if (r.type === "Client" || r.type === "Linked" || r.type === "Household") {
              setViewingClient(r.id);
              const clientObj = clients.find(c => String(c.id) === String(r.id));
              if (clientObj) setSelectedClient(clientObj);
              setClientBreadcrumbSource("Clients");
              setClientViewTab("overview");
              setActivePage("ClientView");
            } else if (r.type === "Policy") {
              const policyObj = policies.find(p => String(p.id) === String(r.id));
              if (policyObj) {
                setViewingClient(policyObj.clientId);
                const clientObj = clients.find(c => String(c.id) === String(policyObj.clientId));
                if (clientObj) setSelectedClient(clientObj);
                
                setViewingPolicy(policyObj);
                setClientViewTab("policies");
                setActivePage("ClientView");
              }
            } else if (r.type === "Claim") {
              // Find the claim to get the clientId
              import("./db/index").then(m => m.getRawDb()).then(db => {
                db.select("SELECT client_id FROM claims WHERE id = $1", [r.id]).then(rows => {
                  if (rows && rows.length > 0) {
                    setViewingClient(rows[0].client_id);
                    const clientObj = clients.find(c => String(c.id) === String(rows[0].client_id));
                    if (clientObj) setSelectedClient(clientObj);
                    
                    // We need to tell ClientView to open claims tab
                    setClientViewTab("claims");
                    setActivePage("ClientView");
                  }
                }).catch(err => console.error("Failed to fetch claim client_id:", err));
              });
            } else if (r.type === "Quote") {
              const quoteStore = useAppStore.getState().quoteDrafts || [];
              const quoteObj = quoteStore.find(q => String(q.id) === String(r.id));
              
              if (quoteObj) {
                // If we found it in state, navigate directly
                useAppStore.getState().setPolicyDraft?.(quoteObj);
                const pType = (quoteObj.policyType || "").toLowerCase();
                if (pType.includes("business") || pType.includes("commercial")) {
                  setActivePage("CommercialLines");
                } else if (pType.includes("auto") || pType.includes("motor") || pType.includes("dwelling") || pType.includes("householder") || pType.includes("houseowner") || pType.includes("home") || (pType.includes("fire") && !pType.includes("commercial") && !pType.includes("business") && !pType.includes("industrial"))) {
                  setActivePage("AutoQuote");
                } else {
                  setActivePage("GenericQuote");
                }
              } else {
                // If not in state (unlikely but possible), fetch it
                import("./db/index").then(m => m.getRawDb()).then(db => {
                  db.select("SELECT * FROM quote_drafts WHERE id = $1", [r.id]).then(rows => {
                    if (rows && rows.length > 0) {
                      const dbQuote = rows[0];
                      // parse data if it's a string
                      let dataObj = {};
                      try { dataObj = typeof dbQuote.data === "string" ? JSON.parse(dbQuote.data) : dbQuote.data; } catch(e){}
                      const fullQuote = { 
                        ...dbQuote, 
                        data: dataObj, 
                        policyType: dbQuote.policy_type,
                        clientId: dbQuote.client_id,
                        quoteNumber: dbQuote.quote_ref,
                        agentId: dbQuote.agent_id,
                        agencyId: dbQuote.agency_id
                      };
                      useAppStore.getState().setPolicyDraft?.(fullQuote);
                      const pType = (fullQuote.policyType || "").toLowerCase();
                      if (pType.includes("business") || pType.includes("commercial")) {
                        setActivePage("CommercialLines");
                      } else if (pType.includes("auto") || pType.includes("motor") || pType.includes("dwelling") || pType.includes("householder") || pType.includes("houseowner") || pType.includes("home") || (pType.includes("fire") && !pType.includes("commercial") && !pType.includes("business") && !pType.includes("industrial"))) {
                        setActivePage("AutoQuote");
                      } else {
                        setActivePage("GenericQuote");
                      }
                    }
                  }).catch(err => console.error("Failed to fetch quote:", err));
                });
              }
            } else if (r.type === "Renewal") {
              const policyObj = policies.find(p => String(p.id) === String(r.id));
              if (policyObj) {
                // Determine bucket based on Renewals.jsx logic
                const now = new Date();
                const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
                const thisMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).getTime();
                const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
                const nextMonthEnd = new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59).getTime();

                let bucket = null;
                if (policyObj.expiryDate) {
                  const t = new Date(policyObj.expiryDate).getTime();
                  if (t < todayMs) {
                    bucket = "RenewalsOverdue";
                  } else if (t >= todayMs && t <= thisMonthEnd) {
                    bucket = "RenewalsThisMonth";
                  } else if (t >= nextMonthStart && t <= nextMonthEnd) {
                    bucket = "RenewalsNextMonth";
                  }
                }

                if (bucket) {
                  setContextData({ search: policyObj.policyNumber });
                  setActivePage(bucket);
                } else {
                  // Fallback to canonical policy view if stale or missing expiry
                  setViewingClient(policyObj.clientId);
                  const clientObj = clients.find(c => String(c.id) === String(policyObj.clientId));
                  if (clientObj) setSelectedClient(clientObj);
                  setViewingPolicy(policyObj);
                  setClientViewTab("policies");
                  setActivePage("ClientView");
                }
              }
            } else if (r.type === "Commission") {
              // App store doesn't currently expose a direct useAppStore((s) => s.commissions) lookup without it, wait, yes it does: `const commissionsRaw = useAppStore.getState().commissions;`
              const commissionsRaw = useAppStore.getState().commissions || [];
              const commissionObj = commissionsRaw.find(c => String(c.id) === String(r.id));
              
              if (commissionObj) {
                // We have the commission. Let's find its bucket based on status.
                let bucket = "CommissionOverview";
                if (commissionObj.status === "Received") bucket = "CommissionReceived";
                if (commissionObj.status === "Pending")  bucket = "CommissionPending";

                // We need the policy number for the search box
                const policyObj = policies.find(p => String(p.id) === String(commissionObj.policyId));
                
                if (policyObj) {
                  setContextData({ search: policyObj.policyNumber });
                  setActivePage(bucket);
                } else {
                  // Fallback: If policy missing from store, bounce to dashboard to prevent crash
                  setActivePage("Dashboard");
                }
              } else {
                // Fallback: Commission is stale/deleted.
                // We don't have commissionObj.policyId, so we can't look up the policy easily unless we parse r.label (which is policy_number)!
                const policyObj = policies.find(p => p.policyNumber === r.label);
                if (policyObj) {
                  setViewingClient(policyObj.clientId);
                  const clientObj = clients.find(c => String(c.id) === String(policyObj.clientId));
                  if (clientObj) setSelectedClient(clientObj);
                  setViewingPolicy(policyObj);
                  setClientViewTab("policies");
                  setActivePage("ClientView");
                } else {
                  setActivePage("Dashboard");
                }
              }
            } else if (r.type === "Follow-up") {
              const followupsRaw = useAppStore.getState().followups || [];
              const followupObj = followupsRaw.find(f => String(f.id) === String(r.id));

              if (followupObj) {
                let bucket = "FollowupsAll";
                if (followupObj.status === "Done") {
                  bucket = "FollowupsDone";
                } else if (followupObj.dueDate) {
                  const now = new Date();
                  const todayStr = now.toISOString().split("T")[0];
                  if (followupObj.dueDate < todayStr) {
                    bucket = "FollowupsOverdue";
                  } else if (followupObj.dueDate === todayStr) {
                    bucket = "FollowupsToday";
                  }
                }
                setContextData({ search: followupObj.title });
                setActivePage(bucket);
              } else {
                // Fallback: If follow-up is missing/stale, route safely to generic list.
                setActivePage("FollowupsAll");
              }
            }
            setShowSearch(false);
          }}
        />
      )}

      {/* Broker Launch Flight Checklist Drawer */}
      <BrokerChecklistDrawer
        isOpen={showFlightChecklist}
        onClose={() => setShowFlightChecklist(false)}
        onNavigate={(page) => {
          handleMenuNav(page);
          setShowFlightChecklist(false);
        }}
        onStartTour={() => {
          setShowFlightChecklist(false);
          setShowProductTour(true);
        }}
      />

      {/* Interactive Spotlight Product Tour */}
      <SpotlightTour
        isOpen={showProductTour}
        onClose={() => setShowProductTour(false)}
        onOpenChecklist={() => {
          setShowProductTour(false);
          setShowFlightChecklist(true);
        }}
      />

      {/* Hardware Vault Settings Restore Choice Modal */}
      <VaultRestorePromptModal
        isOpen={showVaultPrompt}
        onClose={() => setShowVaultPrompt(false)}
        onProceedToGuide={() => {
          setShowVaultPrompt(false);
          // Transition into the software welcome guide modal
          setTimeout(() => {
            setShowWelcomeModal(true);
          }, 300);
        }}
      />

      {/* Centered Welcome & Onboarding Guide Modal */}
      <WelcomeSetupModal
        isOpen={showWelcomeModal}
        onClose={() => {
          setWelcomeModalSeen(true);
          setShowWelcomeModal(false);
        }}
        onStartTour={() => {
          setWelcomeModalSeen(true);
          setShowWelcomeModal(false);
          setShowProductTour(true);
        }}
        onOpenChecklist={() => {
          setWelcomeModalSeen(true);
          setShowWelcomeModal(false);
          setShowFlightChecklist(true);
        }}
      />

      {/* Floating System-Wide Toast Notification */}
      <ToastNotification />
    </div>
  );
}

export default App;