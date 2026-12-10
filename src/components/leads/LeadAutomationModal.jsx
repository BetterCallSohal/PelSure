import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  EnvelopeSimple,
  WhatsappLogo,
  Globe,
  Check,
  Copy,
  Folder,
  Play,
  ShieldCheck,
  ArrowsClockwise,
  WarningCircle,
  Sparkle,
  SignOut,
  FileText,
  ClipboardText,
  Key,
  NumberCircleOne,
  NumberCircleTwo,
  NumberCircleThree,
  ArrowSquareOut,
  CheckCircle,
  Lock,
  Plus,
  Trash,
  Prohibit,
  CaretDown,
} from "@phosphor-icons/react";
import {
  getAutomationSettings,
  saveAutomationSettings,
  rotateWebhookSecret,
  processInboundLead,
  testNativeImapConnection,
  syncNativeInboundEmails,
  addConnectedEmailAccount,
  removeConnectedEmailAccount,
  addBlockedDomain,
  removeBlockedDomain,
  resetBlockedDomains,
  DEFAULT_BLOCKED_DOMAINS,
} from "../../lib/leadAutomationEngine";
import { getLeadsInboxPath } from "../../lib/inboxWatcher";
import { openExternalUrl } from "../../utils/openExternalUrl";
import useAppStore from "../../store/useAppStore";
import { invoke } from "@tauri-apps/api/core";

const MAIN_TABS = [
  { id: "email", label: "Email Auto-Sync", icon: EnvelopeSimple },
  { id: "whatsapp", label: "WhatsApp & Chat", icon: WhatsappLogo },
  { id: "website", label: "Website & File Ingest", icon: Globe },
];

export default function LeadAutomationModal({ isOpen, onClose = () => {} }) {
  const showNotification = useAppStore((s) => s.showNotification);
  const leads = useAppStore((s) => s.leads) || [];

  const [activeTab, setActiveTab] = useState("email");
  const [settings, setSettings] = useState(null);
  const [leadsPath, setLeadsPath] = useState("");
  const [copiedKey, setCopiedKey] = useState("");

  // Multi-Mailbox Accounts State
  const [connectedAccounts, setConnectedAccounts] = useState([]);
  const [showAddAccountForm, setShowAddAccountForm] = useState(false);
  const [syncingAccountId, setSyncingAccountId] = useState(null);
  const [appEmailInput, setAppEmailInput] = useState("");
  const [appPasswordInput, setAppPasswordInput] = useState("");
  const [customHost, setCustomHost] = useState("");
  const [customPort, setCustomPort] = useState("993");
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);
  const [emailAuthError, setEmailAuthError] = useState("");
  const [emailProvider, setEmailProvider] = useState("google"); // 'google' | 'microsoft' | 'other'

  // Blocked Domains & Sync Stats State
  const [blockedDomainsList, setBlockedDomainsList] = useState([]);
  const [newBlockedDomainInput, setNewBlockedDomainInput] = useState("");
  const [isAddingDomain, setIsAddingDomain] = useState(false);
  const [isBlocklistExpanded, setIsBlocklistExpanded] = useState(false);
  const [syncStats, setSyncStats] = useState(null);

  // WhatsApp State
  const [waConnectedAccount, setWaConnectedAccount] = useState(null);
  const [waDropFile, setWaDropFile] = useState(null);
  const [waParsing, setWaParsing] = useState(false);
  const [waMetaPhoneId, setWaMetaPhoneId] = useState("");
  const [waMetaToken, setWaMetaToken] = useState("");
  const [waDirectText, setWaDirectText] = useState("");
  const [showMoreWhatsApp, setShowMoreWhatsApp] = useState(false);

  // Website & File Ingest State
  const [websiteTestSent, setWebsiteTestSent] = useState(false);
  const [showAdvancedWebhook, setShowAdvancedWebhook] = useState(false);

  const localWebhookUrl = "http://localhost:1420/api/v1/leads/inbound";

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const loadData = async () => {
    const s = await getAutomationSettings();
    setSettings(s);
    setSyncStats(s?.lastSyncStats || null);
    setBlockedDomainsList(
      Array.isArray(s?.blockedDomains) && s.blockedDomains.length > 0
        ? s.blockedDomains
        : (DEFAULT_BLOCKED_DOMAINS || [])
    );

    let accounts = Array.isArray(s?.connectedAccounts) ? [...s.connectedAccounts] : [];
    if (accounts.length === 0 && s?.emailSync?.connected && s?.emailSync?.email) {
      accounts.push({ id: "acc_primary", ...s.emailSync });
    }
    setConnectedAccounts(accounts);
    setShowAddAccountForm(accounts.length === 0);

    if (s?.whatsappSync?.connected) {
      setWaConnectedAccount(s.whatsappSync);
    } else {
      setWaConnectedAccount(null);
    }

    const p = await getLeadsInboxPath();
    setLeadsPath(p || "Documents/PelSure Inbox/Leads");
  };

  const handleAddBlockedDomain = async (e) => {
    if (e) e.preventDefault();
    const domain = newBlockedDomainInput.trim().toLowerCase().replace(/^@/, "");
    if (!domain || domain.length < 3) return;
    setIsAddingDomain(true);
    try {
      const updated = await addBlockedDomain(domain);
      setBlockedDomainsList(updated);
      setNewBlockedDomainInput("");
      showNotification(`Added ${domain} to noise blocklist`, "success");
    } catch (err) {
      showNotification("Failed to add domain: " + err.message, "error");
    } finally {
      setIsAddingDomain(false);
    }
  };

  const handleRemoveBlockedDomain = async (domain) => {
    try {
      const updated = await removeBlockedDomain(domain);
      setBlockedDomainsList(updated);
      showNotification(`Removed ${domain} from blocklist`, "info");
    } catch (err) {
      showNotification("Failed to remove domain: " + err.message, "error");
    }
  };

  const handleResetBlockedDomains = async () => {
    try {
      const resetList = await resetBlockedDomains();
      setBlockedDomainsList(resetList);
      showNotification("Noise blocklist reset to defaults", "success");
    } catch (err) {
      showNotification("Failed to reset: " + err.message, "error");
    }
  };

  const handleCopy = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showNotification("Copied to clipboard", "success");
    setTimeout(() => setCopiedKey(""), 2000);
  };

  const detectProvider = (email) => {
    const lower = email.toLowerCase();
    if (lower.includes("gmail") || lower.includes("googlemail")) return "google";
    if (
      lower.includes("outlook") ||
      lower.includes("hotmail") ||
      lower.includes("live.com") ||
      lower.includes("office365")
    )
      return "microsoft";
    return "other";
  };

  const handleEmailChange = (val) => {
    setAppEmailInput(val);
    if (val.includes("@")) {
      setEmailProvider(detectProvider(val));
    }
  };

  const handleVerifyAppPassword = async (e) => {
    e.preventDefault();
    setEmailAuthError("");

    const email = appEmailInput.trim().toLowerCase();
    const password = appPasswordInput.trim().replace(/\s+/g, "");

    if (!email.includes("@") || !email.includes(".")) {
      setEmailAuthError("Please enter a valid email address.");
      return;
    }

    if (emailProvider === "google" && password.length !== 16) {
      setEmailAuthError(
        "Google App Passwords are exactly 16 letters (no spaces). Generate one at myaccount.google.com/apppasswords"
      );
      return;
    }

    if (password.length < 8) {
      setEmailAuthError(
        "Password too short. Please use your App Password, not your regular login password."
      );
      return;
    }

    const resolvedHost =
      emailProvider === "other" && customHost.trim()
        ? customHost.trim()
        : emailProvider === "microsoft"
        ? "outlook.office365.com"
        : "imap.gmail.com";

    const resolvedPort =
      emailProvider === "other" && customPort ? parseInt(customPort, 10) || 993 : 993;

    setIsVerifyingEmail(true);

    try {
      await testNativeImapConnection({
        email,
        appPassword: password,
        host: resolvedHost,
        port: resolvedPort,
      });

      const providerLabel =
        emailProvider === "google"
          ? "Google Workspace"
          : emailProvider === "microsoft"
          ? "Microsoft 365"
          : "Custom IMAP";

      const accountPayload = {
        id: "acc_" + Date.now(),
        email,
        appPassword: password,
        provider: providerLabel,
        providerType: emailProvider,
        host: resolvedHost,
        port: resolvedPort,
        ssl: true,
        connected: true,
        connectedAt: new Date().toISOString(),
      };

      const updatedList = await addConnectedEmailAccount(accountPayload);
      setConnectedAccounts(updatedList);
      setShowAddAccountForm(false);
      setAppPasswordInput("");
      setAppEmailInput("");
      setCustomHost("");
      showNotification(`Successfully connected ${email}`, "success");

      try {
        const syncRes = await syncNativeInboundEmails({
          email,
          appPassword: password,
          host: resolvedHost,
          port: resolvedPort,
          maxEmails: 15,
        });
        if (syncRes?.stats) setSyncStats(syncRes.stats);
        if (syncRes?.count > 0) {
          showNotification(`Ingested ${syncRes.count} quote inquiry from ${email}`, "success");
        }
      } catch (syncErr) {
        console.warn("Initial sync notice:", syncErr);
      }
    } catch (err) {
      console.error("IMAP Connection error:", err);
      setEmailAuthError(
        err.message ||
          "Authentication failed: Unable to connect to mailbox server. Check your credentials."
      );
    } finally {
      setIsVerifyingEmail(false);
    }
  };

  const handleSyncSingleAccount = async (acc) => {
    setSyncingAccountId(acc.id || acc.email);
    try {
      const syncRes = await syncNativeInboundEmails({
        email: acc.email,
        appPassword: acc.appPassword,
        host: acc.host,
        port: acc.port,
        maxEmails: 15,
      });
      if (syncRes?.stats) setSyncStats(syncRes.stats);
      if (syncRes?.count > 0) {
        showNotification(`Ingested ${syncRes.count} quote inquiry from ${acc.email}`, "success");
        window.dispatchEvent(new CustomEvent("pelsure:lead_ingested", { detail: syncRes }));
      } else {
        showNotification(`Mailbox (${acc.email}) synced: No new inquiries found`, "info");
      }
    } catch (err) {
      showNotification(`Sync failed for ${acc.email}: ` + err.message, "error");
    } finally {
      setSyncingAccountId(null);
    }
  };

  const handleDisconnectAccount = async (accIdOrEmail) => {
    const updated = await removeConnectedEmailAccount(accIdOrEmail);
    setConnectedAccounts(updated);
    if (updated.length === 0) setShowAddAccountForm(true);
    showNotification("Email mailbox disconnected", "info");
  };

  const handleOpenAppPasswordPage = () => {
    if (emailProvider === "google") {
      openExternalUrl("https://myaccount.google.com/apppasswords");
    } else if (emailProvider === "microsoft") {
      openExternalUrl("https://account.live.com/proofs/AppPassword");
    } else {
      openExternalUrl("https://myaccount.google.com/apppasswords");
    }
  };

  // WhatsApp Actions
  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setWaDirectText(text.trim());
        showNotification("Pasted from clipboard", "success");
      } else {
        showNotification("Clipboard is empty", "info");
      }
    } catch {
      showNotification("Clipboard access denied. Paste directly into the box.", "info");
    }
  };

  const handleFillSample = () => {
    setWaDirectText(
      "Hi broker, need quotation for 2024 Honda Civic, plate VCS 8899, 30% NCD. IC 880512-14-5567. Name: Marcus Lee, phone 016-8923344."
    );
  };

  const handleProcessDirectWhatsAppText = async () => {
    if (!waDirectText.trim()) return;
    setWaParsing(true);
    try {
      const res = await processInboundLead(waDirectText.trim(), {
        source: "WhatsApp",
      });
      if (res?.success) {
        showNotification("Quote lead created successfully", "success");
        setWaDirectText("");
      } else {
        showNotification("Could not parse quote parameters from text.", "info");
      }
    } catch (err) {
      showNotification("Parse error: " + err.message, "error");
    } finally {
      setWaParsing(false);
    }
  };

  const handleProcessWhatsAppExport = async () => {
    if (!waDropFile) return;
    setWaParsing(true);
    try {
      const text = await waDropFile.text();
      const res = await processInboundLead(text, {
        source: `WhatsApp (${waDropFile.name})`,
      });
      if (res?.success) {
        setWaConnectedAccount({
          mode: "chat_export",
          fileName: waDropFile.name,
          leadsCount: 1,
          connectedAt: new Date().toISOString(),
        });
        showNotification("Processed chat export & created lead", "success");
        setWaDropFile(null);
      } else {
        showNotification("Could not find quote patterns in chat export.", "info");
      }
    } catch (err) {
      showNotification("Parsing failed: " + err.message, "error");
    } finally {
      setWaParsing(false);
    }
  };

  const handleSaveMetaCredentials = async (e) => {
    e.preventDefault();
    if (!waMetaPhoneId.trim() || !waMetaToken.trim()) {
      showNotification("Please fill in both Phone Number ID and Token", "error");
      return;
    }
    const metaAccount = {
      mode: "meta_cloud",
      phoneNumberId: waMetaPhoneId.trim(),
      token: waMetaToken.trim(),
      connected: true,
      connectedAt: new Date().toISOString(),
    };
    setWaConnectedAccount(metaAccount);
    await saveAutomationSettings({ whatsappSync: metaAccount });
    showNotification("WhatsApp Cloud API webhook linked", "success");
  };

  const handleDisconnectWhatsApp = async () => {
    setWaConnectedAccount(null);
    await saveAutomationSettings({ whatsappSync: { connected: false } });
    showNotification("WhatsApp connection removed", "info");
  };

  // Website Actions
  const handleSendWebsiteTest = async () => {
    try {
      const sample = {
        name: "David Tan",
        phone: "+60 12-889 9001",
        email: "david.tan@example.com",
        lineOfBusiness: "Auto",
        riskSummary: "2024 Honda Civic 1.5 V | Plate: WXY 1234 | 30% NCD",
        estimatedPremium: 0,
        source: "Website Form",
      };
      await processInboundLead(sample, { isTest: true });
      setWebsiteTestSent(true);
      showNotification("Test lead delivered to pipeline", "success");
      setTimeout(() => setWebsiteTestSent(false), 4000);
    } catch (err) {
      showNotification("Test failed: " + err.message, "error");
    }
  };

  const handleOpenFolder = async () => {
    try {
      await invoke("open_folder", { path: leadsPath });
    } catch (err) {
      console.warn("Could not open folder natively:", err);
      handleCopy(leadsPath, "folder");
    }
  };

  const handleRotateSecret = async () => {
    try {
      const newSec = await rotateWebhookSecret();
      setSettings((prev) => ({ ...prev, webhookSecret: newSec }));
      showNotification("New secret key generated", "success");
    } catch {
      showNotification("Failed to rotate secret", "error");
    }
  };

  if (!isOpen) return null;

  // Live Metrics
  const emailLeadsCount = leads.filter(
    (l) => l.source && l.source.toLowerCase().includes("email")
  ).length;
  const displayIngested = Math.max(syncStats?.totalIngested ?? 0, emailLeadsCount);
  const displayScanned = Math.max(
    syncStats?.totalFetched ?? 0,
    displayIngested + (syncStats?.totalBlocked ?? 0) + (syncStats?.totalDuplicates ?? 0)
  );
  const displayBlocked = syncStats?.totalBlocked ?? 0;
  const displayDuplicates = syncStats?.totalDuplicates ?? 0;

  const providerName =
    emailProvider === "google"
      ? "Google"
      : emailProvider === "microsoft"
      ? "Microsoft"
      : "Email Provider";

  const primaryMailbox =
    connectedAccounts[0]?.email || settings?.emailSync?.email || "quotes@youragency.com";

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Sparkle size={18} weight="fill" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                Lead Ingestion & Automation Hub
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Automated multi-channel capture: Connected Inboxes, WhatsApp, and Website Bridge
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer border-none bg-transparent"
          >
            <X size={16} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center px-6 border-b border-border bg-muted/10 overflow-x-auto">
          {MAIN_TABS.map((tab) => {
            const isSel = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 border-b-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isSel
                    ? "border-primary text-primary bg-primary/5 font-bold"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/30"
                }`}
              >
                <Icon size={16} weight={isSel ? "bold" : "regular"} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* ─── TAB 1: EMAIL AUTO-SYNC ────────────────────────────────────── */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {activeTab === "email" && (
            <div className="flex flex-col gap-5">
              {/* Connected Accounts List */}
              {connectedAccounts.length > 0 && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-foreground">
                        Connected Mailboxes ({connectedAccounts.length})
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Auto-Sync Active (90s)
                      </span>
                    </div>
                    {!showAddAccountForm && (
                      <button
                        type="button"
                        onClick={() => setShowAddAccountForm(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                      >
                        <Plus size={14} weight="bold" />
                        <span>Connect Another Mailbox</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {connectedAccounts.map((acc, idx) => {
                      const isSyncingThis = syncingAccountId === (acc.id || acc.email);
                      const isGoogle =
                        acc.providerType === "google" ||
                        String(acc.email).toLowerCase().includes("gmail");
                      const isMs =
                        acc.providerType === "microsoft" ||
                        String(acc.email).toLowerCase().includes("outlook") ||
                        String(acc.email).toLowerCase().includes("office365");

                      return (
                        <div
                          key={acc.id || idx}
                          className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between gap-3 shadow-2xs hover:border-border/80 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-white shadow-2xs border border-border flex items-center justify-center shrink-0">
                              {isGoogle ? (
                                <svg className="w-4 h-4" viewBox="0 0 24 24">
                                  <path
                                    fill="#4285F4"
                                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                  />
                                  <path
                                    fill="#34A853"
                                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                  />
                                  <path
                                    fill="#FBBC05"
                                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                                  />
                                  <path
                                    fill="#EA4335"
                                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                                  />
                                </svg>
                              ) : isMs ? (
                                <svg className="w-4 h-4" viewBox="0 0 23 23">
                                  <path fill="#f35325" d="M1 1h10v10H1z" />
                                  <path fill="#81bc06" d="M12 1h10v10H12z" />
                                  <path fill="#05a6f0" d="M1 12h10v10H1z" />
                                  <path fill="#ffba08" d="M12 12h10v10H12z" />
                                </svg>
                              ) : (
                                <EnvelopeSimple size={16} className="text-muted-foreground" />
                              )}
                            </div>

                            <div className="flex flex-col">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-foreground">
                                  {acc.email}
                                </span>
                                <span className="text-[10px] font-semibold text-muted-foreground">
                                  • {acc.provider || "IMAP Mailbox"}
                                </span>
                              </div>
                              <span className="text-[10px] text-muted-foreground mt-0.5">
                                Active TLS Sync • Host:{" "}
                                {acc.host ||
                                  (isGoogle
                                    ? "imap.gmail.com"
                                    : isMs
                                    ? "outlook.office365.com"
                                    : "Custom")}
                                :{acc.port || 993}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSyncSingleAccount(acc)}
                              disabled={isSyncingThis}
                              className="h-8 px-3 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                            >
                              <ArrowsClockwise
                                size={13}
                                className={isSyncingThis ? "animate-spin" : ""}
                              />
                              <span>{isSyncingThis ? "Syncing..." : "Sync Inbox Now"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDisconnectAccount(acc.id || acc.email)}
                              className="h-8 px-2.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500/20 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title="Disconnect Account"
                            >
                              <Trash size={13} />
                              <span>Disconnect</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Add Account Form */}
              {showAddAccountForm && (
                <div className="flex flex-col gap-4 p-4 rounded-xl border border-primary/20 bg-primary/5 mt-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-foreground">
                        {connectedAccounts.length > 0
                          ? "Connect Additional Mailbox"
                          : "Connect Inbound Quote Mailbox"}
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Link your Google Workspace, Microsoft Outlook, or Custom IMAP accounts.
                      </p>
                    </div>
                    {connectedAccounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAddAccountForm(false)}
                        className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {/* STEP 1: Provider */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <NumberCircleOne size={18} weight="fill" className="text-primary" />
                      <span className="text-xs font-bold text-foreground">Choose Email Service</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setEmailProvider("google")}
                        className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          emailProvider === "google"
                            ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                            : "border-border bg-card hover:bg-muted/20"
                        }`}
                      >
                        <div className="w-7 h-7 rounded-lg bg-white shadow-2xs border border-border flex items-center justify-center shrink-0">
                          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                            <path
                              fill="#4285F4"
                              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                            />
                          </svg>
                        </div>
                        <div className="flex flex-col">
                          <span
                            className={`text-xs font-bold ${
                              emailProvider === "google" ? "text-primary" : "text-foreground"
                            }`}
                          >
                            Gmail
                          </span>
                          <span className="text-[10px] text-muted-foreground">Google Workspace</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEmailProvider("microsoft")}
                        className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          emailProvider === "microsoft"
                            ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                            : "border-border bg-card hover:bg-muted/20"
                        }`}
                      >
                        <div className="w-7 h-7 rounded-lg bg-white shadow-2xs border border-border flex items-center justify-center shrink-0">
                          <svg className="w-3.5 h-3.5" viewBox="0 0 23 23">
                            <path fill="#f35325" d="M1 1h10v10H1z" />
                            <path fill="#81bc06" d="M12 1h10v10H12z" />
                            <path fill="#05a6f0" d="M1 12h10v10H1z" />
                            <path fill="#ffba08" d="M12 12h10v10H12z" />
                          </svg>
                        </div>
                        <div className="flex flex-col">
                          <span
                            className={`text-xs font-bold ${
                              emailProvider === "microsoft" ? "text-primary" : "text-foreground"
                            }`}
                          >
                            Outlook
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            Office 365 / Corporate
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEmailProvider("other")}
                        className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          emailProvider === "other"
                            ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                            : "border-border bg-card hover:bg-muted/20"
                        }`}
                      >
                        <div className="w-7 h-7 rounded-lg bg-muted/50 border border-border flex items-center justify-center shrink-0">
                          <EnvelopeSimple size={15} className="text-muted-foreground" />
                        </div>
                        <div className="flex flex-col">
                          <span
                            className={`text-xs font-bold ${
                              emailProvider === "other" ? "text-primary" : "text-foreground"
                            }`}
                          >
                            Custom IMAP
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            Thunderbird / cPanel
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* STEP 2: App Password Guide */}
                  <div className="p-3.5 rounded-xl border border-border bg-card flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <NumberCircleTwo size={18} weight="fill" className="text-primary" />
                        <span className="text-xs font-bold text-foreground">
                          Generate Your {providerName} App Password
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenAppPasswordPage}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-bold cursor-pointer hover:opacity-90 shadow-2xs transition-opacity"
                      >
                        <ArrowSquareOut size={13} />
                        <span>Open {providerName} Security</span>
                      </button>
                    </div>

                    <div className="p-3 rounded-lg bg-muted/30 border border-border">
                      <ol className="text-[11px] text-muted-foreground space-y-1.5 list-decimal list-inside leading-relaxed">
                        {emailProvider === "google" ? (
                          <>
                            <li>
                              Click above to open{" "}
                              <strong>myaccount.google.com/apppasswords</strong>
                            </li>
                            <li>Sign in with your Google account</li>
                            <li>
                              Under <strong>"App name"</strong>, type:{" "}
                              <code className="px-1 py-0.5 rounded bg-muted text-foreground font-mono">
                                PelSure
                              </code>
                            </li>
                            <li>
                              Click <strong>"Create"</strong> to get your{" "}
                              <strong>16-letter code</strong>
                            </li>
                            <li>Copy and paste it below into Step 3</li>
                          </>
                        ) : emailProvider === "microsoft" ? (
                          <>
                            <li>
                              <strong>Personal Outlook/Hotmail:</strong> Use the auto-forwarding rule
                              in Outlook Settings → <em>Forward all messages to your connected Gmail</em>.
                            </li>
                            <li>
                              <strong>Microsoft 365 Corporate:</strong> Generate an App Password in
                              Microsoft Security and enter your credentials below.
                            </li>
                          </>
                        ) : (
                          <>
                            <li>Retrieve your agency IMAP credentials from your mail server</li>
                            <li>Enter your mail server host and port below</li>
                          </>
                        )}
                      </ol>
                    </div>
                  </div>

                  {/* STEP 3: Credentials */}
                  <form
                    onSubmit={handleVerifyAppPassword}
                    className="p-4 rounded-xl border border-border bg-card flex flex-col gap-3.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-2">
                      <NumberCircleThree size={18} weight="fill" className="text-primary" />
                      <span className="text-xs font-bold text-foreground">
                        Enter Credentials & Link
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-semibold text-muted-foreground">
                          Email Address
                        </label>
                        <input
                          type="email"
                          required
                          placeholder={
                            emailProvider === "google"
                              ? "quotes@youragency.com"
                              : emailProvider === "microsoft"
                              ? "yourname@outlook.com"
                              : "you@yourdomain.com"
                          }
                          value={appEmailInput}
                          onChange={(e) => handleEmailChange(e.target.value)}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-semibold text-muted-foreground">
                          App Password
                        </label>
                        <input
                          type="password"
                          required
                          placeholder={
                            emailProvider === "google" ? "16-letter code" : "App password"
                          }
                          value={appPasswordInput}
                          onChange={(e) => setAppPasswordInput(e.target.value)}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary font-mono"
                        />
                      </div>
                    </div>

                    {emailProvider === "other" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-semibold text-muted-foreground">
                            IMAP Host
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="mail.youragency.com"
                            value={customHost}
                            onChange={(e) => setCustomHost(e.target.value)}
                            className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary font-mono"
                          />
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-semibold text-muted-foreground">
                            Port
                          </label>
                          <input
                            type="number"
                            required
                            placeholder="993"
                            value={customPort}
                            onChange={(e) => setCustomPort(e.target.value)}
                            className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {emailAuthError && (
                      <div className="p-3 rounded-lg border border-red-500/20 bg-red-500/10 text-red-500 text-xs flex items-start gap-2">
                        <WarningCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
                        <span>{emailAuthError}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end pt-1 gap-2">
                      {connectedAccounts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAddAccountForm(false)}
                          className="px-3 py-2 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-muted-foreground cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={isVerifyingEmail}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer shadow-2xs"
                      >
                        {isVerifyingEmail ? (
                          <ArrowsClockwise size={14} className="animate-spin" />
                        ) : (
                          <CheckCircle size={14} weight="fill" />
                        )}
                        <span>
                          {isVerifyingEmail ? "Verifying..." : "Verify & Connect Mailbox"}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Sync Metrics */}
              <div className="p-4 rounded-xl border border-border bg-card flex flex-col gap-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <ShieldCheck size={16} className="text-emerald-500" />
                    <span>Sync Activity & Metrics</span>
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {syncStats?.lastSync
                      ? `Last scan: ${new Date(syncStats.lastSync).toLocaleTimeString()}`
                      : "Auto-sync active (90s interval)"}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl bg-muted/30 border border-border/60 flex flex-col">
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Scanned
                    </span>
                    <span className="text-lg font-bold font-mono text-foreground mt-0.5">
                      {displayScanned}
                    </span>
                    <span className="text-[10px] text-muted-foreground">Rolling window</span>
                  </div>

                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex flex-col">
                    <span className="text-[10px] font-semibold text-emerald-500 uppercase tracking-wider">
                      Leads Ingested
                    </span>
                    <span className="text-lg font-bold font-mono text-emerald-500 mt-0.5">
                      {displayIngested}
                    </span>
                    <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80">
                      Valid quote inquiries
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex flex-col">
                    <span className="text-[10px] font-semibold text-amber-500 uppercase tracking-wider">
                      Spam Filtered
                    </span>
                    <span className="text-lg font-bold font-mono text-amber-500 mt-0.5">
                      {displayBlocked}
                    </span>
                    <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80">
                      Blocked senders
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 flex flex-col">
                    <span className="text-[10px] font-semibold text-blue-500 uppercase tracking-wider">
                      Duplicates Skipped
                    </span>
                    <span className="text-lg font-bold font-mono text-blue-500 mt-0.5">
                      {displayDuplicates}
                    </span>
                    <span className="text-[10px] text-blue-600/80 dark:text-blue-400/80">
                      Dedup protected
                    </span>
                  </div>
                </div>
              </div>

              {/* Collapsible Noise Domain Blocklist */}
              <div className="p-4 rounded-xl border border-border bg-card flex flex-col gap-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 shrink-0">
                      <Prohibit size={16} weight="bold" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        <span>Noise & Marketing Blocklist</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-muted font-mono font-medium text-muted-foreground">
                          {blockedDomainsList.length} active
                        </span>
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Inbound messages from these domains are automatically filtered and never converted into leads.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsBlocklistExpanded((prev) => !prev)}
                    className="h-8 px-3 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <span>{isBlocklistExpanded ? "Hide" : "Manage"}</span>
                    <CaretDown
                      size={12}
                      className={`transition-transform duration-150 ${
                        isBlocklistExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {isBlocklistExpanded && (
                  <div className="flex flex-col gap-3 pt-3 border-t border-border mt-1 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        Active Blocked Domains:
                      </span>
                      <button
                        type="button"
                        onClick={handleResetBlockedDomains}
                        className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                      >
                        Reset Defaults
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2.5 rounded-lg bg-muted/20 border border-border/50">
                      {blockedDomainsList.map((domain) => (
                        <span
                          key={domain}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted text-[11px] font-mono text-muted-foreground border border-border"
                        >
                          <span>{domain}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveBlockedDomain(domain)}
                            className="hover:text-rose-500 text-muted-foreground cursor-pointer transition-colors"
                          >
                            <X size={11} weight="bold" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <form onSubmit={handleAddBlockedDomain} className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newBlockedDomainInput}
                        onChange={(e) => setNewBlockedDomainInput(e.target.value)}
                        placeholder="Add domain to block (e.g. news.vendor.com)"
                        className="flex-1 h-8 px-3 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary font-mono"
                      />
                      <button
                        type="submit"
                        disabled={isAddingDomain || !newBlockedDomainInput.trim()}
                        className="h-8 px-3.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer shadow-xs shrink-0"
                      >
                        + Block Domain
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* ─── TAB 2: WHATSAPP & CHAT ────────────────────────────────────── */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {activeTab === "whatsapp" && (
            <div className="flex flex-col gap-4">
              {/* Primary Card: Direct Text & Clipboard Ingestion */}
              <div className="p-5 rounded-xl border border-border bg-card shadow-2xs flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-foreground">
                      Paste WhatsApp Inquiry
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Copy inquiry text from WhatsApp Web or Desktop and paste below.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      className="h-8 px-3 rounded-lg bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    >
                      <ClipboardText size={14} weight="bold" />
                      <span>Paste from Clipboard</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleFillSample}
                      className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Sparkle size={13} />
                      <span>Try Sample</span>
                    </button>
                  </div>
                </div>

                <textarea
                  rows={5}
                  placeholder="e.g. Hi broker, quotation for 2024 Honda Civic, plate VCS 8899, 30% NCD. IC 880512-14-5567. Name: Marcus Lee, phone 016-8923344..."
                  value={waDirectText}
                  onChange={(e) => setWaDirectText(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground outline-none focus:border-primary resize-none font-mono leading-relaxed"
                />

                <div className="flex items-center justify-between pt-1">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CheckCircle size={14} className="text-primary shrink-0" />
                    <span>Detects Plate, Vehicle, NCD, Sum Insured, IC & Phone automatically</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleProcessDirectWhatsAppText}
                    disabled={waParsing || !waDirectText.trim()}
                    className="h-9 px-4 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer disabled:opacity-40"
                  >
                    {waParsing ? (
                      <ArrowsClockwise size={14} className="animate-spin" />
                    ) : (
                      <Sparkle size={14} weight="fill" />
                    )}
                    <span>Create Lead from Text</span>
                  </button>
                </div>
              </div>

              {/* Secondary Options Toggle */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowMoreWhatsApp((prev) => !prev)}
                  className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 cursor-pointer py-1 transition-colors"
                >
                  <CaretDown
                    size={12}
                    className={`transition-transform duration-150 ${
                      showMoreWhatsApp ? "rotate-180" : ""
                    }`}
                  />
                  <span>Other Ingestion Options: Chat Export (.txt) & Meta Cloud API</span>
                </button>
              </div>

              {/* Collapsible Secondary Options */}
              {showMoreWhatsApp && (
                <div className="flex flex-col gap-4 animate-in fade-in duration-150 pt-1">
                  {/* Option A: Chat Export */}
                  <div className="p-4 rounded-xl border border-border bg-muted/20 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText size={16} className="text-primary" />
                        <span className="text-xs font-bold text-foreground">
                          WhatsApp Chat Export (.txt)
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground">
                        Export chat without media from phone
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="file"
                        accept=".txt"
                        onChange={(e) => setWaDropFile(e.target.files?.[0] || null)}
                        className="text-xs text-muted-foreground file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={handleProcessWhatsAppExport}
                        disabled={waParsing || !waDropFile}
                        className="h-8 px-3 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 shrink-0 shadow-2xs"
                      >
                        {waParsing ? (
                          <ArrowsClockwise size={13} className="animate-spin" />
                        ) : (
                          <Check size={13} weight="bold" />
                        )}
                        <span>Parse File</span>
                      </button>
                    </div>
                  </div>

                  {/* Option B: Meta Cloud API */}
                  <div className="p-4 rounded-xl border border-border bg-muted/20 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Key size={16} className="text-primary" />
                        <span className="text-xs font-bold text-foreground">
                          Official Meta Cloud API Webhook
                        </span>
                      </div>
                      {waConnectedAccount && (
                        <button
                          type="button"
                          onClick={handleDisconnectWhatsApp}
                          className="text-xs text-red-500 hover:underline cursor-pointer"
                        >
                          Disconnect
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 font-mono text-xs">
                      <div className="flex items-center justify-between p-2 rounded-lg bg-card border border-border">
                        <span className="text-muted-foreground select-all">{localWebhookUrl}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(localWebhookUrl, "wa_url")}
                          className="text-[11px] font-sans text-primary hover:underline cursor-pointer"
                        >
                          {copiedKey === "wa_url" ? "Copied" : "Copy URL"}
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleSaveMetaCredentials} className="grid grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Phone Number ID"
                        value={waMetaPhoneId}
                        onChange={(e) => setWaMetaPhoneId(e.target.value)}
                        className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground outline-none font-mono"
                      />
                      <div className="flex gap-2">
                        <input
                          type="password"
                          placeholder="Permanent Token"
                          value={waMetaToken}
                          onChange={(e) => setWaMetaToken(e.target.value)}
                          className="flex-1 h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground outline-none font-mono"
                        />
                        <button
                          type="submit"
                          className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* ─── TAB 3: WEBSITE & FILE INGEST ──────────────────────────────── */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {activeTab === "website" && (
            <div className="flex flex-col gap-4">
              {/* Card 1: Website Form Email Bridge */}
              <div className="p-5 rounded-xl border border-border bg-card shadow-2xs flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-foreground">
                      Website Quote Form Bridge
                    </h3>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Active (Auto-Sync)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendWebsiteTest}
                    className="h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  >
                    {websiteTestSent ? <Check size={13} /> : <Play size={12} weight="fill" />}
                    <span>{websiteTestSent ? "Delivered" : "Send Test Submission"}</span>
                  </button>
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Set the notification recipient email on your website form (WordPress, Elementor, Wix, Webflow, Contact Form 7) to:
                </p>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-muted/40 border border-border">
                  <span className="font-mono font-bold text-xs text-foreground select-all">
                    {primaryMailbox}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(primaryMailbox, "wb_email")}
                    className="h-7 px-2.5 rounded-md border border-border bg-card hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {copiedKey === "wb_email" ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedKey === "wb_email" ? "Copied" : "Copy"}</span>
                  </button>
                </div>

                <p className="text-[11px] text-muted-foreground">
                  Inbound customer inquiries submitted on your site arrive in this inbox, and PelSure creates quote leads automatically every 90 seconds.
                </p>
              </div>

              {/* Card 2: Local Hot-Folder Drop */}
              <div className="p-5 rounded-xl border border-border bg-card shadow-2xs flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Folder size={18} className="text-primary" weight="fill" />
                    <h3 className="text-xs font-bold text-foreground">
                      Hot-Folder File Drop
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenFolder}
                      className="h-8 px-3 rounded-lg bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Folder size={14} />
                      <span>Open Folder</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(leadsPath, "folder")}
                      className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {copiedKey === "folder" ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedKey === "folder" ? "Copied" : "Copy Path"}</span>
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Drop any raw quote inquiry file (.txt, .eml, or .json) into this local directory. PelSure folder watcher ingests it automatically.
                </p>

                <div className="p-2.5 rounded-lg bg-muted/40 border border-border font-mono text-xs text-muted-foreground select-all truncate">
                  {leadsPath}
                </div>
              </div>

              {/* Collapsible Advanced Webhook Link */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdvancedWebhook((prev) => !prev)}
                  className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 cursor-pointer py-1 transition-colors"
                >
                  <CaretDown
                    size={12}
                    className={`transition-transform duration-150 ${
                      showAdvancedWebhook ? "rotate-180" : ""
                    }`}
                  />
                  <span>Advanced Webhook & HMAC Keys (For Developers & Zapier)</span>
                </button>
              </div>

              {showAdvancedWebhook && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 flex flex-col gap-3 animate-in fade-in duration-150">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-foreground">
                      Inbound Webhook Endpoint
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-8 rounded-lg border border-border bg-card px-2.5 flex items-center font-mono text-xs text-foreground select-all">
                        {settings?.relayEndpoint || localWebhookUrl}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(settings?.relayEndpoint || localWebhookUrl, "endpoint")
                        }
                        className="h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground cursor-pointer"
                      >
                        {copiedKey === "endpoint" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-foreground">
                      HMAC SHA-256 Secret Key
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-8 rounded-lg border border-border bg-card px-2.5 flex items-center font-mono text-xs text-foreground select-all">
                        {settings?.webhookSecret || "bk_sec_..."}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(settings?.webhookSecret || "", "secret")}
                        className="h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground cursor-pointer"
                      >
                        {copiedKey === "secret" ? "Copied" : "Copy"}
                      </button>
                      <button
                        type="button"
                        onClick={handleRotateSecret}
                        className="h-8 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Rotate
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-border bg-muted/20 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Lock size={13} className="text-emerald-500" />
            <span>100% Local SQLite Persistence & Zero-Cloud Privacy</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-2xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
