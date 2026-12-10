import { useEffect, useMemo, useState, useRef } from "react";
import {
  MagnifyingGlass,
  Bell,
  Plus,
  Robot,
  HandWaving,
  CalendarBlank,
  WarningCircle,
  BellRinging,
  FileText,
  LockKey,
  Eye,
  EyeSlash,
  Lightning,
  Coins,
  EnvelopeSimple,
  CheckCircle,
  ArrowRight,
  RocketLaunch,
  Sparkle,
  ShieldCheck,
  X,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { useSettings } from "../../SettingsContext";
import useAppStore from "../../store/useAppStore";
import useAuthStore from "../../store/useAuthStore";
import { formatDateHuman } from "../../utils/formatDate.js";
import { computeChecklistProgress } from "../../lib/onboarding/checklistHelper.js";
import {
  isAiPluginAttached,
  getAiPanelComponent,
  getAiAddonConfig,
} from "../../plugins/aiPluginBridge";

export default function TopBar({
  activePage,
  openMenu,
  currentClient,
  editingClient,
  currentPolicy,
  clientBreadcrumbSource,
  showAI,
  setShowAI,
  showNotif,
  setShowNotif,
  notifications,
  notifCount,
  setActivePage,
  setEditingClient,
  setOpenMenu,
  onSearchOpen,
  setViewingClient,
  setSelectedClient,
  setViewingPolicy,
  setClientViewTab,
  setClientBreadcrumbSource,
}) {

  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const policyDraft = useAppStore((s) => s.policyDraft);
  const setActivityFocus = useAppStore((s) => s.setActivityFocus);
  const effectiveClientSource =
    clientBreadcrumbSource === "Policies" ? "Policies" : "Clients";

  const privacyMode = useAuthStore((s) => s.privacyMode);
  const togglePrivacyMode = useAuthStore((s) => s.togglePrivacyMode);
  const lockSession = useAuthStore((s) => s.lockSession);

  const setShowFlightChecklist = useAppStore((s) => s.setShowFlightChecklist);
  const hasClients = useAppStore((s) => Boolean((s.clientKPIs?.total ?? s.clients?.length ?? 0) > 0));
  const hasPolicies = useAppStore((s) => Boolean((s.policyKPIs?.total ?? s.policies?.length ?? 0) > 0));
  const authState = useAuthStore();

  const { settings } = useSettings();
  const firstName = settings?.brokerName?.split(" ")[0] || "there";
  const regionCode = String(settings?.countryCode || settings?.regionCode || "US").toUpperCase();

  const checklistData = useMemo(() => {
    const clientsMock = hasClients ? [{ id: "mock" }] : [];
    const policiesMock = hasPolicies ? [{ id: "mock" }] : [];
    return computeChecklistProgress(settings, clientsMock, policiesMock, authState);
  }, [settings, hasClients, hasPolicies, authState]);

  const [showUpgradePopunder, setShowUpgradePopunder] = useState(false);
  const [aiConfig, setAiConfig] = useState(() => getAiAddonConfig());
  const aiToggleRef = useRef(null);

  const handleOpenAgencyStudioAddons = () => {
    setShowUpgradePopunder(false);
    window.__pelsure_target_tab = "doc-intel";
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("pelsure-set-agency-studio-tab", { detail: { tab: "doc-intel" } })
      );
    }
    setActivePage("AgencyStudio");
  };

  // Determine whether an AI Pro plugin is licensed and provides the Copilot
  const hasAiPro = useMemo(() => {
    return Boolean(isAiPluginAttached() && getAiPanelComponent());
  }, [aiConfig]);

  // Keep AI configuration synced with external updates, custom events & localStorage
  useEffect(() => {
    const handleSync = () => {
      setAiConfig({ ...getAiAddonConfig() });
    };
    window.addEventListener("focus", handleSync);
    window.addEventListener("storage", handleSync);
    window.addEventListener("pelsure-ai-addon-updated", handleSync);
    window.addEventListener("brokeros-ai-addon-updated", handleSync);
    return () => {
      window.removeEventListener("focus", handleSync);
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("pelsure-ai-addon-updated", handleSync);
      window.removeEventListener("brokeros-ai-addon-updated", handleSync);
    };
  }, []);

  // If AI Pro is definitely not available after checking live config, ensure showAI cannot stay active
  useEffect(() => {
    if (showAI) {
      const isAttached = isAiPluginAttached();
      const comp = getAiPanelComponent();
      if (!isAttached || !comp) {
        setShowAI(false);
      }
    }
  }, [hasAiPro, showAI, setShowAI]);

  // Close upgrade pop-under on outside click or escape
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (aiToggleRef.current && !aiToggleRef.current.contains(e.target)) {
        setShowUpgradePopunder(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowUpgradePopunder(false);
      }
    };
    if (showUpgradePopunder) {
      window.addEventListener("click", handleOutsideClick);
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("click", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showUpgradePopunder]);

  const aiWorkspaceTab = useAppStore((s) => s.aiWorkspaceTab) || "ai";
  const setAiWorkspaceTab = useAppStore((s) => s.setAiWorkspaceTab);

  const handleAiToggleClick = (e) => {
    e.stopPropagation();
    const liveConfig = getAiAddonConfig();
    const isAttached = isAiPluginAttached();
    const comp = getAiPanelComponent();
    const canToggle = Boolean(isAttached && comp);

    if (canToggle) {
      setAiConfig({ ...liveConfig });
      setShowUpgradePopunder(false);
      if (showAI && aiWorkspaceTab === "ai") {
        setShowAI(false);
        import("@tauri-apps/api/core").then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {})).catch(() => {});
      } else {
        setShowAI(true);
        setAiWorkspaceTab?.("ai");
        import("@tauri-apps/api/core").then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {})).catch(() => {});
      }
    } else {
      setShowAI(false);
      setShowUpgradePopunder((prev) => !prev);
      import("@tauri-apps/api/core").then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {})).catch(() => {});
    }
  };

  const handleWhatsAppToggleClick = (e) => {
    e.stopPropagation();
    setShowUpgradePopunder(false);
    if (showAI && aiWorkspaceTab === "whatsapp") {
      setShowAI(false);
      import("@tauri-apps/api/core").then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {})).catch(() => {});
    } else {
      setShowAI(true);
      setAiWorkspaceTab?.("whatsapp");
      window.dispatchEvent(
        new CustomEvent("pelsure-open-whatsapp-panel", {
          detail: {},
        })
      );
    }
  };

const handleNotificationClick = (n) => {
  if (!n?.target) return;

  const t = n.target;

  if (t.page === "ClientView" && t.clientId) {
    const allClients = useAppStore.getState().clients || [];
    const client =
      allClients.find((c) => String(c.id) === String(t.clientId)) || null;

    const targetTab = t.openTab || "policies";
    const targetSource = t.breadcrumbSource || "Clients";

    // 1. Update parent App state hooks
    setViewingClient?.(t.clientId);
    setSelectedClient?.(client || { id: t.clientId, name: n.title, clientName: n.title });
    setClientViewTab?.(targetTab);
    setClientBreadcrumbSource?.(targetSource);

    if (t.policyId) {
      const allPolicies = useAppStore.getState().policies || [];
      const pol = allPolicies.find((p) => String(p.id) === String(t.policyId));
      if (pol) setViewingPolicy?.(pol);
    }

    // 2. Synchronize useAppStore global state
    useAppStore.getState().setActiveClientId?.(t.clientId);
    useAppStore.setState({
      activeClientId: t.clientId,
      viewingClient: t.clientId,
      selectedClient: client || { id: t.clientId, name: n.title, clientName: n.title },
    });

    setPolicyDraft?.({
      ...(useAppStore.getState().policyDraft || {}),
      clientId: t.clientId,
      clientName: client?.displayName || client?.name || client?.fullName || n.title,
      openTab: targetTab,
      breadcrumbSource: targetSource,
    });

    if (typeof setActivityFocus === "function" && targetTab === "activity") {
      setActivityFocus({
        policyId: t.policyId || null,
        claimId: t.claimId || null,
      });
    } else {
      setActivityFocus?.(null);
    }

    setActivePage("ClientView");
    setShowNotif(false);
    return;
  }

  if (
    t.page === "FollowupsAll" ||
    t.page === "FollowupsToday" ||
    t.page === "FollowupsOverdue" ||
    t.page === "FollowupsDone"
  ) {
    setActivePage(t.page);
    setOpenMenu("Followups");
    setShowNotif(false);
    return;
  }

  if (t.page === "Leads") {
    setActivePage("Leads");
    if (t.leadId) {
      useAppStore.setState({ activeLeadId: t.leadId });
    }
    setShowNotif(false);
    return;
  }

  if (t.page === "Commission") {
    setActivePage("Commission");
    setOpenMenu?.("Commission");
    setShowNotif(false);
    return;
  }

  if (t.page === "Renewals") {
    setActivePage("Renewals");
    setOpenMenu?.("Renewals");
    setShowNotif(false);
    return;
  }

  if (t.page === "ClaimTransactions") {
    setActivePage("ClaimTransactions");
    setOpenMenu("Policies");
    setShowNotif(false);
    return;
  }

  if (t.page === "Policies") {
    setActivePage("Policies");
    setOpenMenu("Policies");
    setShowNotif(false);
    return;
  }
};

  const [notifFilter, setNotifFilter] = useState("all");

  const safeNotifications = useMemo(() => {
    return Array.isArray(notifications) ? notifications : [];
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (notifFilter === "urgent") {
      return safeNotifications.filter(
        (n) => n.priority <= 1 || n.icon?.includes("urgent") || n.icon?.includes("overdue")
      );
    }
    if (notifFilter === "leads") {
      return safeNotifications.filter(
        (n) => n.category === "lead" || n.icon?.includes("lead")
      );
    }
    if (notifFilter === "renewals") {
      return safeNotifications.filter(
        (n) => n.category === "renewal" || n.icon?.includes("renewal")
      );
    }
    if (notifFilter === "tasks") {
      return safeNotifications.filter(
        (n) => n.category === "task" || n.icon?.includes("followup")
      );
    }
    return safeNotifications;
  }, [safeNotifications, notifFilter]);

  // ── Live local clock (PC time) ───────────────────────────────────────
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const liveDate = useMemo(() => {
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(now);
    return `${weekday}, ${formatDateHuman(now)}`;
  }, [now]);

  const liveTime = useMemo(() => {
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(now);
  }, [now]);

  const localZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";

  // ── Names / labels ───────────────────────────────────────────────────
  const clientName =
    currentClient?.fullName ||
    currentClient?.clientName ||
    currentClient?.name ||
    currentClient?.personalInfo?.fullName ||
    currentClient?.personalInfo?.name ||
    [currentClient?.firstName, currentClient?.lastName]
      .filter(Boolean)
      .join(" ") ||
    [
      currentClient?.personalInfo?.firstName,
      currentClient?.personalInfo?.lastName,
    ]
      .filter(Boolean)
      .join(" ") ||
    currentClient?.businessName ||
    "Client Profile";

  const editingClientName =
    editingClient?.fullName ||
    editingClient?.clientName ||
    editingClient?.name ||
    editingClient?.personalInfo?.fullName ||
    editingClient?.personalInfo?.name ||
    [editingClient?.firstName, editingClient?.lastName]
      .filter(Boolean)
      .join(" ") ||
    [
      editingClient?.personalInfo?.firstName,
      editingClient?.personalInfo?.lastName,
    ]
      .filter(Boolean)
      .join(" ") ||
    editingClient?.businessName ||
    clientName;

  const policyLabel =
    currentPolicy?.policyNumber ||
    currentPolicy?.regNo ||
    currentPolicy?.policyType ||
    currentPolicy?.clientName ||
    "Policy Detail";

  // ── Breadcrumbs ──────────────────────────────────────────────────────
  let crumbs = [];

  if (activePage === "Dashboard") {
    crumbs = [{ label: "Dashboard", page: "Dashboard" }];
  }

  // Clients
  if (activePage === "Clients" || activePage === "AllClients") {
    crumbs = [
      { label: "Clients", page: "Clients" },
      { label: "All Clients", page: "Clients" },
    ];
  }

  if (activePage === "AddClient") {
    crumbs = [
      { label: "Clients", page: "Clients" },
      { label: "Add Client", page: "AddClient" },
    ];
  }

  if (activePage === "ImportClients") {
    crumbs = [
      { label: "Clients", page: "Clients" },
      { label: "Import Clients", page: "ImportClients" },
    ];
  }

  if (activePage === "ClientView") {
    crumbs =
      effectiveClientSource === "Policies"
        ? [
            { label: "Policies", page: "Policies" },
            { label: "All Policies", page: "Policies" },
            { label: clientName, page: activePage },
          ]
        : [
            { label: "Clients", page: "Clients" },
            { label: "All Clients", page: "Clients" },
            { label: clientName, page: activePage },
          ];
  }

  if (activePage === "EditClient") {
    crumbs = [
      { label: "Clients", page: "Clients" },
      { label: "All Clients", page: "Clients" },
      { label: editingClientName, page: "ClientView" },
      { label: "Edit Client", page: "EditClient" },
    ];
  }

  // Policies
  if (activePage === "Policies") {
    crumbs = [
      { label: "Policies", page: "Policies" },
      { label: "All Policies", page: "Policies" },
    ];
  }

  if (activePage === "PolicyLifecycle" || activePage === "PolicyTransactions") {
    crumbs = [
      { label: "Policies", page: "Policies" },
      { label: "Policy Lifecycle", page: "PolicyLifecycle" },
    ];
  }

  if (activePage === "ClaimTransactions") {
    crumbs = [
      { label: "Claims", page: "ClaimTransactions" },
      { label: "All Claims", page: "ClaimTransactions" },
    ];
  }

  if (activePage === "AddClaim") {
    crumbs = [
      { label: "Claims", page: "ClaimTransactions" },
      { label: "New Claim", page: "AddClaim" },
    ];
  }

  if (activePage === "PolicyDetail") {
    crumbs = [
      { label: "Policies", page: "Policies" },
      { label: "All Policies", page: "Policies" },
      { label: policyLabel, page: "PolicyDetail" },
    ];
  }

  // Renewals
  if (activePage === "RenewalsThisMonth") {
    crumbs = [
      { label: "Renewals", page: "RenewalsThisMonth" },
      { label: "Due This Month", page: "RenewalsThisMonth" },
    ];
  }

  if (activePage === "RenewalsNextMonth") {
    crumbs = [
      { label: "Renewals", page: "RenewalsThisMonth" },
      { label: "Due Next Month", page: "RenewalsNextMonth" },
    ];
  }

  if (activePage === "RenewalsOverdue") {
    crumbs = [
      { label: "Renewals", page: "RenewalsThisMonth" },
      { label: "Overdue", page: "RenewalsOverdue" },
    ];
  }

  // Commission
  if (activePage === "CommissionOverview") {
    crumbs = [
      { label: "Commission", page: "CommissionOverview" },
      { label: "Overview", page: "CommissionOverview" },
    ];
  }

  if (activePage === "CommissionReceived") {
    crumbs = [
      { label: "Commission", page: "CommissionOverview" },
      { label: "Received", page: "CommissionReceived" },
    ];
  }

  if (activePage === "CommissionPending") {
    crumbs = [
      { label: "Commission", page: "CommissionOverview" },
      { label: "Pending", page: "CommissionPending" },
    ];
  }

  if (activePage === "CommissionTrust" || activePage === "CommissionTrustRemittance" || activePage === "TrustRemittance") {
    crumbs = [
      { label: "Commission", page: "CommissionOverview" },
      { label: "Trust & Remittance", page: "CommissionTrust" },
    ];
  }

  // Follow-ups
  if (activePage === "FollowupsAll") {
    crumbs = [
      { label: "Follow-ups", page: "FollowupsAll" },
      { label: "All", page: "FollowupsAll" },
    ];
  }

  if (activePage === "FollowupsToday") {
    crumbs = [
      { label: "Follow-ups", page: "FollowupsAll" },
      { label: "Today", page: "FollowupsToday" },
    ];
  }

  if (activePage === "FollowupsOverdue") {
    crumbs = [
      { label: "Follow-ups", page: "FollowupsAll" },
      { label: "Overdue", page: "FollowupsOverdue" },
    ];
  }

  if (activePage === "FollowupsDone") {
    crumbs = [
      { label: "Follow-ups", page: "FollowupsAll" },
      { label: "Done", page: "FollowupsDone" },
    ];
  }

  // Reports
  if (activePage === "ReportBusiness") {
    crumbs = [
      { label: "Reports", page: "ReportBusiness" },
      { label: "Business Summary", page: "ReportBusiness" },
    ];
  }

  if (activePage === "ReportClients") {
    crumbs = [
      { label: "Reports", page: "ReportBusiness" },
      { label: "Client Report", page: "ReportClients" },
    ];
  }

  if (activePage === "ReportCommission") {
    crumbs = [
      { label: "Reports", page: "ReportBusiness" },
      { label: "Commission Report", page: "ReportCommission" },
    ];
  }

  if (activePage === "ReportTaxInvoices") {
    crumbs = [
      { label: "Reports", page: "ReportBusiness" },
      { label: "Tax Invoices", page: "ReportTaxInvoices" },
    ];
  }

  if (activePage === "ReportStatutoryDocs") {
    crumbs = [
      { label: "Reports", page: "ReportBusiness" },
      { label: "Statutory Docs", page: "ReportStatutoryDocs" },
    ];
  }

  // Accounting & Trust
  if (activePage === "CashReceipts") {
    crumbs = [
      { label: "Accounting & Trust", page: "CashReceipts" },
      { label: "Cash & Receipts", page: "CashReceipts" },
    ];
  }

  if (activePage === "TaxInvoices") {
    crumbs = [
      { label: "Accounting & Trust", page: "TaxInvoices" },
      { label: "Tax Invoices & Billing", page: "TaxInvoices" },
    ];
  }

  if (activePage === "GeneralLedger") {
    crumbs = [
      { label: "Accounting & Trust", page: "GeneralLedger" },
      { label: "General Ledger & Trust", page: "GeneralLedger" },
    ];
  }

  if (activePage === "StatutoryDocs") {
    crumbs = [
      { label: "Accounting & Trust", page: "StatutoryDocs" },
      { label: "Statutory Registers", page: "StatutoryDocs" },
    ];
  }

  // System / Agency Studio / Settings / Help
  if (activePage === "AgencyStudio") {
    crumbs = [{ label: "Agency Studio", page: "AgencyStudio" }];
  }

  if (activePage === "Settings") {
    crumbs = [{ label: "Settings", page: "Settings" }];
  }

  if (activePage === "Help") {
    crumbs = [{ label: "Help", page: "Help" }];
  }

  if (activePage === "AccountSettings") {
    crumbs = [
      { label: "Settings", page: "Settings" },
      { label: "Account Settings", page: "AccountSettings" },
    ];
  }

  // Quotes
  if (activePage === "AutoQuote") {
    const pType = String(policyDraft?.policyType || policyDraft?.quoteData?.setup?.policyType || "").toLowerCase();
    const isDwelling = pType.includes("dwelling") || pType.includes("house") || pType.includes("fire") || pType.includes("home") || pType.includes("property") || pType.includes("griha");
    crumbs = [
      { label: "Quotes", page: "Quotes" },
      { label: isDwelling ? "Property & Fire Quote" : "Motor Quote", page: "AutoQuote" },
    ];
  }

  if (activePage === "CommercialLines") {
    crumbs = [
      { label: "Quotes", page: "Quotes" },
      { label: "Commercial Lines", page: "CommercialLines" },
    ];
  }

  if (activePage === "QuoteResults") {
    crumbs = [
      { label: "Quotes", page: "Quotes" },
      { label: "Quote Results", page: "QuoteResults" },
    ];
  }

  if (crumbs.length === 0 && activePage) {
    crumbs = [{ label: openMenu || activePage, page: activePage }];
  }

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good Morning";
    if (h < 17) return "Good Afternoon";
    return "Good Evening";
  };

const renderNotificationIcon = (kind) => {
  const base = "shrink-0 mt-0.5";

  switch (kind) {
    case "lead-new":
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
          <Lightning size={16} weight="fill" className={base} />
        </div>
      );

    case "commission":
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
          <Coins size={16} weight="duotone" className={base} />
        </div>
      );

    case "renewal-urgent":
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
          <WarningCircle size={16} weight="fill" className={base} />
        </div>
      );

    case "renewal-soon":
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-yellow-500/10 text-yellow-600">
          <CalendarBlank size={16} weight="duotone" className={base} />
        </div>
      );

    case "followup-overdue":
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
          <BellRinging size={16} weight="fill" className={base} />
        </div>
      );

    case "followup-today":
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <BellRinging size={16} weight="duotone" className={base} />
        </div>
      );

    case "claim-open":
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
          <FileText size={16} weight="duotone" className={base} />
        </div>
      );

    default:
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Bell size={16} className={base} />
        </div>
      );
  }
};


  return (
    <>
      <header className="relative z-40 shrink-0 bg-background border-b border-border min-w-0">
      <div className="flex items-center gap-2 sm:gap-3 px-4 sm:px-6 py-2.5 min-w-0 overflow-visible no-scrollbar">
        {/* Left section: Greeting on Dashboard, breadcrumbs elsewhere */}
        <div className="flex items-center shrink-0 min-w-0">
          {activePage === "Dashboard" ? (
            <div className="flex flex-col justify-center shrink-0">
              <span
                className="inline-flex items-center gap-1.5 text-foreground font-semibold"
                style={{ fontSize: 16, lineHeight: "24px" }}
              >
                {greeting()}, {firstName}
                <HandWaving size={16} weight="duotone" />
              </span>
              <span
                className="text-muted-foreground hidden sm:block text-xs"
                style={{ lineHeight: "16px" }}
              >
                Here&apos;s your business overview for today
              </span>
            </div>
          ) : (
            <nav
              aria-label="Breadcrumb"
              className="flex items-center min-w-0"
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                {crumbs.map((crumb, index) => {
                  const isLast = index === crumbs.length - 1;

                  return (
                    <div
                      key={`${crumb.label}-${index}`}
                      className="flex items-center gap-1.5 min-w-0"
                    >
                      {index > 0 && (
                        <span className="text-muted-foreground text-xs select-none">
                          {">"}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isLast}
                        aria-current={isLast ? "page" : undefined}
                        onClick={() => {
                          if (isLast) return;
                          setActivePage(crumb.page);

                          if (
                            crumb.label === "Clients" ||
                            crumb.label === "All Clients"
                          ) {
                            setOpenMenu("Clients");
                          } else if (
                            crumb.label === "Policies" ||
                            crumb.label === "All Policies" ||
                            crumb.label === "Policy Lifecycle" ||
                            crumb.label === "Policy Transactions"
                          ) {
                            setOpenMenu("Policies");
                          } else if (
                            crumb.label === "Claims" ||
                            crumb.label === "All Claims" ||
                            crumb.label === "Claim Transactions" ||
                            crumb.label === "New Claim" ||
                            crumb.label === "Add Claim"
                          ) {
                            setOpenMenu("Claims");
                          } else if (
                            crumb.label === "Accounting & Trust" ||
                            crumb.label === "Cash & Receipts" ||
                            crumb.label === "Tax Invoices & Billing" ||
                            crumb.label === "Tax Invoices" ||
                            crumb.label === "General Ledger & Trust" ||
                            crumb.label === "Statutory Registers" ||
                            crumb.label === "Statutory Docs"
                          ) {
                            setOpenMenu("Accounting & Trust");
                          } else if (
                            crumb.label === "Renewals" ||
                            crumb.label === "Due This Month" ||
                            crumb.label === "Due Next Month" ||
                            crumb.label === "Overdue"
                          ) {
                            setOpenMenu("Renewals");
                          } else if (
                            crumb.label === "Commission" ||
                            crumb.label === "Overview" ||
                            crumb.label === "Received" ||
                            crumb.label === "Pending"
                          ) {
                            setOpenMenu("Commission");
                          } else if (
                            crumb.label === "Follow-ups" ||
                            crumb.label === "All Follow-ups" ||
                            crumb.label === "All" ||
                            crumb.label === "Today" ||
                            crumb.label === "Overdue" ||
                            crumb.label === "Done" ||
                            crumb.label === "Completed"
                          ) {
                            setOpenMenu("Follow-ups");
                          } else if (
                            crumb.label === "Reports" ||
                            crumb.label === "Business Summary" ||
                            crumb.label === "Client Report" ||
                            crumb.label === "Commission Report"
                          ) {
                            setOpenMenu("Reports");
                          } else if (
                            crumb.label === "Settings" ||
                            crumb.label === "Account Settings"
                          ) {
                            setOpenMenu("Settings");
                          } else if (crumb.label === "Help") {
                            setOpenMenu("Help");
                          } else if (crumb.label === "Dashboard") {
                            setOpenMenu(null);
                          }
                        }}
                        className={`text-sm transition-colors ${
                          isLast
                            ? "text-primary font-semibold cursor-default"
                            : "text-muted-foreground hover:text-foreground cursor-pointer"
                        }`}
                        style={{ lineHeight: "20px" }}
                      >
                        {crumb.label}
                      </button>
                    </div>
                  );
                })}
              </div>
            </nav>
          )}
        </div>

        {/* Search Bar */}
        <div
          data-tour-id="topbar-search"
          onClick={onSearchOpen}
          className="flex items-center cursor-pointer bg-background border border-border rounded-lg hover:bg-secondary transition-colors shrink h-[35px] w-32 sm:w-44 md:w-56 lg:w-64 max-w-xs min-w-[120px]"
        >
          <div className="pl-2.5 pr-1.5 flex items-center">
            <MagnifyingGlass size={15} className="text-muted-foreground shrink-0" />
          </div>
          <span className="flex-1 text-xs text-muted-foreground truncate">
            Search clients, policies...
          </span>
          <div className="pr-2 hidden md:flex items-center gap-1">
            <kbd className="inline-flex items-center justify-center px-1.5 h-[19px] bg-muted/80 text-muted-foreground border border-border/70 rounded text-[10px] font-mono select-none">
              {typeof navigator !== "undefined" && navigator.platform?.toUpperCase().includes("MAC") ? "⌘ K" : "Ctrl + K"}
            </kbd>
          </div>
        </div>

        {/* Spacer */}
        <div className="flex-1 min-w-1" />

        {/* Live local clock (dynamically hidden when side workspace is open to preserve topbar space) */}
        <div
          className={`${showAI ? "hidden min-[1800px]:flex" : "hidden 2xl:flex"} flex-col items-end leading-tight shrink-0`}
          title={`${localZone} — ${liveDate}`}
        >
          <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">
            {localZone}
          </span>
          <span className="text-xs font-medium text-foreground whitespace-nowrap">
            {liveTime}
          </span>
        </div>

        {/* Flight Checklist Trigger */}
        <button
          type="button"
          data-tour-id="topbar-checklist"
          onClick={() => setShowFlightChecklist(true)}
          title={`${regionCode} Broker Launch Checklist (${checklistData.completedCount}/${checklistData.totalCount} completed)`}
          className="flex items-center gap-1.5 rounded-[10px] border border-border bg-background hover:bg-secondary text-foreground transition-all duration-200 cursor-pointer px-2.5 h-[35px] shrink-0 whitespace-nowrap"
        >
          <RocketLaunch
            size={16}
            className={checklistData.completedCount < checklistData.totalCount ? "text-primary animate-pulse" : "text-emerald-500"}
            weight="duotone"
          />
          <span className="text-xs font-semibold hidden xl:inline">
            {regionCode} Setup
          </span>
          <span
            className={`text-[10.5px] font-bold px-1.5 py-0.2 rounded-full border ${
              checklistData.completedCount < checklistData.totalCount
                ? "bg-primary/10 text-primary border-primary/20"
                : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
            }`}
          >
            {checklistData.completedCount}/{checklistData.totalCount}
          </span>
        </button>

        {/* Bell */}
        <div className={`relative shrink-0 ${showNotif ? "z-[100]" : ""}`} onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => setShowNotif((v) => !v)}
            title="Notifications & Operational Alerts"
            className={`group relative flex items-center justify-center rounded-[10px] border transition-all duration-200 cursor-pointer ${
              showNotif
                ? "bg-primary/10 border-primary/40 text-primary shadow-sm"
                : "bg-background border-border text-foreground hover:bg-primary/10 hover:border-primary/40 hover:text-primary"
            }`}
            style={{ width: 35, height: 35 }}
          >
            <Bell
              size={16}
              className={`transition-transform duration-200 ${
                showNotif ? "text-primary" : "text-current group-hover:scale-105"
              }`}
            />

            {/* Sleek Enterprise Badge */}
            {notifCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-xs ring-2 ring-background tabular-nums animate-in zoom-in-50 duration-200">
                {notifCount > 99 ? "99+" : notifCount}
              </span>
            )}
          </button>

          {/* Popover */}
          {showNotif && (
            <div
              className="absolute top-11 right-0 w-92 md:w-96 bg-card border border-border rounded-2xl z-[120] shadow-2xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-150"
              style={{ backgroundColor: "hsl(var(--card))" }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-4 py-3.5 border-b border-border bg-muted/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-md bg-primary/10 text-primary">
                    <BellRinging size={15} weight="duotone" />
                  </div>
                  <span className="text-sm font-bold text-foreground">
                    Notifications
                  </span>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 font-bold border border-rose-500/20">
                  {notifCount} urgent alert{notifCount === 1 ? "" : "s"}
                </span>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 px-3 py-2 border-b border-border/60 bg-muted/10 overflow-x-auto">
                {[
                  { id: "all", label: `All (${safeNotifications.length})` },
                  { id: "urgent", label: "Urgent" },
                  { id: "leads", label: "Leads" },
                  { id: "renewals", label: "Renewals" },
                  { id: "tasks", label: "Tasks" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setNotifFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      notifFilter === tab.id
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Notification List */}
              <div className="max-h-84 overflow-y-auto divide-y divide-border/60">
                {filteredNotifications.length === 0 ? (
                  <div className="py-10 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground px-4">
                    <div className="h-10 w-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                      <CheckCircle size={22} weight="duotone" />
                    </div>
                    <p className="text-xs font-semibold text-foreground">All Clear</p>
                    <p className="text-[11px] text-muted-foreground">
                      No pending operational alerts for this filter.
                    </p>
                  </div>
                ) : (
                  filteredNotifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleNotificationClick(n)}
                      className="w-full text-left px-4 py-3 flex gap-3 items-start hover:bg-muted/40 transition-colors bg-transparent border-none cursor-pointer group"
                    >
                      {renderNotificationIcon(n.icon)}
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-foreground truncate group-hover:text-primary transition-colors">
                            {n.title}
                          </span>
                          <span
                            className={`text-[9.5px] px-1.5 py-0.2 rounded font-semibold shrink-0 border ${
                              n.time === "Today" || n.time === "Overdue" || n.time?.includes("left")
                                ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                : "bg-muted text-muted-foreground border-border"
                            }`}
                          >
                            {n.time}
                          </span>
                        </div>
                        <p className="text-[11.5px] text-muted-foreground line-clamp-2 leading-relaxed">
                          {n.sub}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Quick Navigation Footer */}
              <div className="px-4 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActivePage("Renewals");
                    setOpenMenu?.("Renewals");
                    setShowNotif(false);
                  }}
                  className="font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer bg-transparent border-none p-0 text-[11.5px]"
                >
                  Renewals Board <ArrowRight size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage("FollowupsAll");
                    setOpenMenu?.("Followups");
                    setShowNotif(false);
                  }}
                  className="text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer bg-transparent border-none p-0 text-[11.5px]"
                >
                  All Tasks <ArrowRight size={11} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Privacy Mode Toggle */}
        <button
          type="button"
          onClick={togglePrivacyMode}
          title={`Privacy Mode: ${privacyMode ? "Active (Hidden)" : "Off"} (Ctrl+Shift+P)`}
          className={`flex items-center justify-center rounded-[10px] border transition-all duration-200 cursor-pointer shrink-0 ${
            privacyMode
              ? "bg-amber-500/15 border-amber-500/40 text-amber-400 shadow-sm"
              : "bg-background border-border text-foreground hover:bg-secondary"
          }`}
          style={{ width: 35, height: 35 }}
        >
          {privacyMode ? <EyeSlash size={16} weight="bold" /> : <Eye size={16} />}
        </button>

        {/* Lock Screen */}
        <button
          type="button"
          onClick={lockSession}
          title="Lock Workstation (Ctrl+Shift+L)"
          className="flex items-center justify-center rounded-[10px] border border-border bg-background text-foreground hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400 transition-all duration-200 cursor-pointer shrink-0"
          style={{ width: 35, height: 35 }}
        >
          <LockKey size={16} />
        </button>

        {/* Unified Dual-Workspace Pill: AI Copilot & WhatsApp Web */}
        <div
          ref={aiToggleRef}
          className={`relative shrink-0 ${showUpgradePopunder ? "z-[100]" : ""}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center h-[35px] rounded-[10px] border border-border bg-background p-0.5 shadow-2xs shrink-0 gap-0.5">
            {/* AI Copilot Tab */}
            <button
              type="button"
              data-tour-id="topbar-ai"
              onClick={handleAiToggleClick}
              title={
                hasAiPro
                  ? `AI Copilot (${showAI && aiWorkspaceTab === "ai" ? "Active" : "Click to Open"}) — Ctrl+/`
                  : "AI Copilot requires PelSure Pro (Click to Upgrade)"
              }
              className={`flex items-center gap-1.5 h-full px-2.5 rounded-[8px] text-xs font-semibold transition-all cursor-pointer border-none ${
                showAI && aiWorkspaceTab === "ai"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-foreground hover:bg-secondary"
              }`}
            >
              <Robot size={15} weight={showAI && aiWorkspaceTab === "ai" ? "fill" : "regular"} />
              <span className="hidden sm:inline whitespace-nowrap">AI Copilot</span>
              {!hasAiPro && (
                <span className="ml-0.5 rounded px-1 py-0.2 text-[9px] font-bold uppercase tracking-wider bg-primary/15 text-primary border border-primary/25">
                  Pro
                </span>
              )}
            </button>

            {/* WhatsApp Web Tab */}
            <button
              type="button"
              onClick={handleWhatsAppToggleClick}
              title={`WhatsApp Web Workspace (${showAI && aiWorkspaceTab === "whatsapp" ? "Active" : "Click to Open"})`}
              className={`flex items-center gap-1.5 h-full px-2.5 rounded-[8px] text-xs font-semibold transition-all cursor-pointer border-none ${
                showAI && aiWorkspaceTab === "whatsapp"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-emerald-500 hover:bg-emerald-500/10"
              }`}
            >
              <WhatsappLogo
                size={15}
                weight="fill"
                className={showAI && aiWorkspaceTab === "whatsapp" ? "text-white" : "text-emerald-500"}
              />
              <span
                className={`hidden md:inline whitespace-nowrap ${
                  showAI && aiWorkspaceTab === "whatsapp" ? "text-white" : "text-foreground"
                }`}
              >
                WhatsApp
              </span>
            </button>
          </div>

          {/* Upgrade to Pro Pop-Under */}
          {showUpgradePopunder && (
            <div
              className="absolute top-11 right-0 w-84 md:w-92 bg-card border border-border rounded-2xl z-[120] shadow-2xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-150 text-foreground"
              style={{ backgroundColor: "hsl(var(--card))" }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-4 py-3.5 border-b border-border bg-muted/20 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-primary/10 text-primary border border-primary/20">
                    <Sparkle size={16} weight="fill" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-foreground">Upgrade to Pro</span>
                      <span className="px-1.5 py-0.2 text-[9.5px] font-bold rounded-full bg-primary/20 text-primary border border-primary/30 uppercase tracking-wider">
                        Pro Suite
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Autonomous PelSure AI Copilot
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUpgradePopunder(false)}
                  className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer border-none bg-transparent"
                  title="Close"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 space-y-3.5">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {aiConfig?.installed
                    ? "Your AI Copilot plugin is attached. Click the button above or use Ctrl+/ to launch the side panel."
                    : "The autonomous AI Copilot requires an official PelSure add-on package. Open Agency Studio to load your signed .bplugin file."}
                </p>

                {/* Feature Checklist */}
                <div className="rounded-xl border border-border/80 bg-muted/15 p-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-foreground">
                    <CheckCircle size={14} weight="fill" className="text-emerald-400 shrink-0" />
                    <span>Autonomous On-Device Llama 3.2 Copilot</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-foreground">
                    <CheckCircle size={14} weight="fill" className="text-emerald-400 shrink-0" />
                    <span>Instant Quote Drafting & Schedule Parsing</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-foreground">
                    <CheckCircle size={14} weight="fill" className="text-emerald-400 shrink-0" />
                    <span>Automated Lead Ingestion & WhatsApp Dispatch</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-foreground">
                    <CheckCircle size={14} weight="fill" className="text-emerald-400 shrink-0" />
                    <span>100% Offline Local Privacy & Zero Data Leaks</span>
                  </div>
                </div>

                {/* Primary CTA */}
                <button
                  type="button"
                  onClick={handleOpenAgencyStudioAddons}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-sm transition-all cursor-pointer border-none"
                >
                  <Sparkle size={15} weight="fill" />
                  <span>Upgrade to Pro · Activate Suite</span>
                  <ArrowRight size={14} weight="bold" />
                </button>

                {/* Footer link */}
                <div className="flex items-center justify-between pt-1 border-t border-border/60 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <ShieldCheck size={13} className="text-emerald-400" />
                    Hardware-Enforced License
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenAgencyStudioAddons}
                    className="text-primary hover:underline font-semibold cursor-pointer bg-transparent border-none p-0 text-[11px]"
                  >
                    Manage Add-Ons
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* New Client */}
        <button
          id="btn-add-client"
          data-tour-id="btn-add-client"
          onClick={() => {
            setEditingClient(null);
            setActivePage("AddClient");
            setOpenMenu("Clients");
          }}
          className="flex items-center gap-1.5 bg-primary text-primary-foreground rounded-[10px] cursor-pointer hover:opacity-90 active:opacity-80 transition-opacity border-none shrink-0 whitespace-nowrap"
          style={{ height: 35, paddingLeft: 10, paddingRight: 10 }}
        >
          <Plus size={16} weight="bold" />
          <span
            className="font-medium"
            style={{ fontSize: 14, lineHeight: "20px" }}
          >
            New Client
          </span>
        </button>
      </div>
    </header>
  </>
  );
}