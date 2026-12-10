// src/components/onboarding/BrokerChecklistDrawer.jsx — Enterprise Broker Launch Flight Checklist
import { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  X,
  RocketLaunch,
  CheckCircle,
  Circle,
  ArrowRight,
  ShieldCheck,
  Cpu,
  EnvelopeSimple,
  Database,
  Certificate,
  Buildings,
  LockKey,
  Compass,
  Copy,
  Check,
  ArrowSquareOut,
  Globe,
  WarningCircle,
  ArrowsClockwise,
  TerminalWindow,
  Key,
  CaretDown,
  CaretUp,
} from "@phosphor-icons/react";
import { useSettings } from "../../SettingsContext";
import useAppStore from "../../store/useAppStore";
import useAuthStore from "../../store/useAuthStore";
import { REGION_PRESETS } from "../../config/regionPresets.js";
import {
  computeChecklistProgress,
  toggleStepManual,
} from "../../lib/onboarding/checklistHelper.js";

const TABS = [
  { id: "checklist", label: "Checklist", icon: RocketLaunch },
  { id: "blueprint", label: "Blueprint", icon: Globe },
  { id: "ai", label: "Local AI", icon: Cpu },
  { id: "email", label: "Email Leads", icon: EnvelopeSimple },
  { id: "backups", label: "Vault & DB", icon: Database },
];

export default function BrokerChecklistDrawer({
  isOpen,
  onClose = () => {},
  onNavigate,
  onStartTour,
}) {
  const { settings, setSettings } = useSettings();
  const clients = useAppStore((s) => s.clients) || [];
  const policies = useAppStore((s) => s.policies) || [];
  const authState = useAuthStore();

  const [activeTab, setActiveTab] = useState("checklist");
  const [copiedCmd, setCopiedCmd] = useState("");
  const [selectedRegion, setSelectedRegion] = useState(
    settings?.countryCode || settings?.regionCode || "US"
  );

  // Sync selectedRegion when settings change
  useEffect(() => {
    if (settings?.countryCode || settings?.regionCode) {
      setSelectedRegion(settings?.countryCode || settings?.regionCode);
    }
  }, [settings?.countryCode, settings?.regionCode]);

  // Checklist state
  const [tick, setTick] = useState(0);
  const checklistData = useMemo(() => {
    return computeChecklistProgress(settings, clients, policies, authState);
  }, [settings, clients, policies, authState, tick]);

  const activePreset = useMemo(() => {
    return (
      REGION_PRESETS[selectedRegion] ||
      REGION_PRESETS.US || { name: "United States" }
    );
  }, [selectedRegion]);

  // Accordion state: default to the first incomplete step
  const [expandedStepId, setExpandedStepId] = useState(null);

  useEffect(() => {
    if (checklistData.steps?.length && expandedStepId === null) {
      const firstIncomplete = checklistData.steps.find((s) => !s.completed);
      setExpandedStepId(firstIncomplete ? firstIncomplete.id : checklistData.steps[0]?.id);
    }
  }, [checklistData.steps, expandedStepId]);

  const toggleExpand = (stepId) => {
    setExpandedStepId((prev) => (prev === stepId ? null : stepId));
  };

  if (!isOpen) return null;

  const handleToggle = (stepId, e) => {
    e.stopPropagation();
    toggleStepManual(stepId);
    setTick((v) => v + 1);
  };

  const handleCopy = (text, key) => {
    try {
      navigator.clipboard?.writeText(text)?.catch?.(() => {});
    } catch {}
    setCopiedCmd(key);
    setTimeout(() => setCopiedCmd(""), 2200);
  };

  const handleJump = (page) => {
    if (typeof onNavigate === "function") {
      onNavigate(page);
    } else {
      useAppStore.setState({ activePage: page });
    }
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[300] overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px] transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Drawer Container */}
      <div className="fixed inset-y-0 right-0 max-w-[760px] w-full flex pl-6 sm:pl-10">
        <div className="w-full bg-card border-l border-border shadow-2xl flex flex-col z-[160] overflow-hidden animate-in slide-in-from-right duration-300">
          {/* Drawer Header */}
          <div className="p-5 border-b border-border bg-card">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="h-9 w-9 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center text-primary shadow-xs shrink-0">
                  <RocketLaunch size={20} weight="duotone" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-foreground whitespace-nowrap">
                      Broker Launch Flight Checklist
                    </h2>
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                      {selectedRegion} Edition
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    Essential setup steps for a compliant, enterprise-grade solo brokerage.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    useAppStore.getState().setShowWelcomeModal(true);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] text-white hover:bg-white/[0.08] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title="Reopen Welcome Guide Modal"
                >
                  <RocketLaunch size={14} className="text-[#2dd7c5]" weight="duotone" />
                  <span>Welcome Guide</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (typeof onStartTour === "function") onStartTour();
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-primary/30 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors cursor-pointer whitespace-nowrap"
                  title="Launch Interactive Product Tour"
                >
                  <Compass size={14} weight="bold" />
                  <span>Start Tour</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 w-8 rounded-lg border border-border bg-background hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>
            </div>

            {/* Readiness Progress Bar Slider */}
            <div className="mt-4 pt-3 border-t border-border/60">
              <div className="flex items-center justify-between text-xs mb-1.5 font-medium">
                <span className="text-muted-foreground">
                  Readiness Progress:{" "}
                  <strong className="text-foreground">
                    {checklistData.completedCount} of {checklistData.totalCount} completed
                  </strong>
                </span>
                <span className="text-primary font-bold">
                  {checklistData.percentage}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-muted/70 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${checklistData.percentage}%` }}
                />
              </div>
            </div>

            {/* Navigation Tabs — 5 Equal Columns In One Single Line */}
            <div className="grid grid-cols-5 gap-1.5 mt-3.5 w-full select-none">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const label =
                  tab.id === "blueprint"
                    ? `${selectedRegion} Blueprint`
                    : tab.label;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center justify-center gap-1.5 px-1.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/70 border border-transparent"
                    }`}
                  >
                    <Icon size={14} weight={isActive ? "bold" : "regular"} className="shrink-0" />
                    <span className="truncate">{label}</span>
                    {tab.id === "checklist" && (
                      <span
                        className={`ml-0.5 text-[10px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {checklistData.completedCount}/{checklistData.totalCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* TAB 1: CHECKLIST */}
            {activeTab === "checklist" && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-start gap-3">
                  <ShieldCheck size={18} className="text-[#2dd7c5] shrink-0 mt-0.5" weight="duotone" />
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-foreground">
                      PelSure Operational Launch Sequence
                    </p>
                    <p className="text-muted-foreground leading-relaxed">
                      Complete these 7 verified milestones to configure your regional regulatory licenses, statutory escrow accounts, and 100% offline database vault.
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-border/60 rounded-xl border border-border bg-card overflow-hidden shadow-xs">
                  {checklistData.steps.map((step, idx) => {
                    const isDone = step.completed;
                    const isExpanded = expandedStepId === step.id;
                    const stepNum = String(idx + 1).padStart(2, "0");

                    return (
                      <div
                        key={step.id}
                        className={`transition-colors duration-200 border-l-[3px] ${
                          isExpanded
                            ? "border-l-primary bg-primary/[0.04]"
                            : isDone
                            ? "border-l-emerald-500/50 bg-muted/10 hover:bg-muted/20"
                            : "border-l-transparent hover:bg-muted/30"
                        }`}
                      >
                        {/* Step Header (Click row to toggle accordion) */}
                        <div
                          onClick={() => toggleExpand(step.id)}
                          className="p-3.5 sm:px-4 flex items-center justify-between gap-3 cursor-pointer select-none"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            {/* Checkbox */}
                            <button
                              type="button"
                              onClick={(e) => handleToggle(step.id, e)}
                              className="text-primary hover:opacity-80 transition-opacity cursor-pointer shrink-0"
                              title={isDone ? "Mark incomplete" : "Mark completed"}
                            >
                              {isDone ? (
                                <CheckCircle size={20} weight="fill" className="text-emerald-500" />
                              ) : (
                                <Circle size={20} className="text-muted-foreground/70 hover:text-primary" />
                              )}
                            </button>

                            {/* Step Number Badge */}
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                isDone
                                  ? "bg-emerald-500/10 text-emerald-500"
                                  : isExpanded
                                  ? "bg-primary/10 text-primary font-bold"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {stepNum}
                            </span>

                            {/* Title & Badges */}
                            <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                              <span
                                className={`text-xs font-semibold truncate ${
                                  isDone
                                    ? "line-through text-muted-foreground/80"
                                    : isExpanded
                                    ? "text-primary font-bold"
                                    : "text-foreground"
                                }`}
                              >
                                {step.title}
                              </span>

                              <span className="text-[9.5px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground/80 border border-border/80 shrink-0">
                                {step.category}
                              </span>

                              {step.autoDone && (
                                <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0">
                                  Auto-verified
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Accordion Chevron */}
                          <div className="text-muted-foreground/60 shrink-0 flex items-center pl-2">
                            {isExpanded ? (
                              <CaretUp size={14} weight="bold" className="text-primary" />
                            ) : (
                              <CaretDown size={14} weight="bold" />
                            )}
                          </div>
                        </div>

                        {/* Collapsible Body */}
                        {isExpanded && (
                          <div className="px-4 pb-4 pt-1 pl-11 space-y-3 animate-in fade-in duration-200">
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              {step.subtitle}
                            </p>

                            <div className="pt-1 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (step.id === "local_ai") {
                                    setActiveTab("ai");
                                  } else {
                                    handleJump(step.jumpPage);
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <span>{step.actionLabel}</span>
                                <ArrowRight size={13} weight="bold" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: REGIONAL BLUEPRINT */}
            {activeTab === "blueprint" && (
              <div className="space-y-4">
                {/* Region Selector Banner */}
                <div className="p-4 rounded-xl border border-border bg-card flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary text-sm font-bold tracking-wider">
                      {selectedRegion}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-foreground">
                        {activePreset.name} Insurance Broker Blueprint
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Statutory compliance rules, identification formats, and document standards.
                      </p>
                    </div>
                  </div>

                  {/* Switch Region */}
                  <div className="flex items-center gap-1 bg-muted p-1 rounded-lg">
                    {["US", "UK", "SG", "MY", "UAE", "IN"].map((reg) => (
                      <button
                        key={reg}
                        type="button"
                        onClick={() => setSelectedRegion(reg)}
                        className={`px-2 py-1 rounded text-xs font-bold cursor-pointer transition-colors ${
                          selectedRegion === reg
                            ? "bg-card text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {reg}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Regulatory Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-border bg-card space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <ShieldCheck size={16} className="text-primary" weight="duotone" />
                      <span>Licensing & Regulator</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Governed by <strong>{activePreset.regulator || "State DOI"}</strong>. All issued quotes and proposals include statutory regulatory disclosures automatically.
                    </p>
                    <div className="text-[11px] font-mono bg-muted/60 p-2 rounded border border-border/80 text-foreground">
                      {activePreset.regulatoryFooter}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border bg-card space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <Certificate size={16} className="text-primary" weight="duotone" />
                      <span>Document Standard</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {selectedRegion === "US"
                        ? "US Letter (8.5 × 11 in) paper sizing with automated ACORD 25 Certificate of Liability Insurance generation."
                        : `Standard ${activePreset.paperFormat || "A4"} paper format with statutory Certificate of Currency & Broking Slips.`}
                    </p>
                    <div className="text-[11px] font-semibold text-primary">
                      {selectedRegion === "US" ? "ACORD 25 Supported Out-of-the-Box" : "Statutory Certificate of Currency"}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border bg-card space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <LockKey size={16} className="text-primary" weight="duotone" />
                      <span>Personal Identification</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Statutory ID types supported:
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(activePreset.idTypes?.personal || ["Driver License", "SSN"]).map((id) => (
                        <span key={id} className="text-[10.5px] px-2 py-0.5 rounded bg-muted text-foreground border border-border">
                          {id}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border bg-card space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <Buildings size={16} className="text-primary" weight="duotone" />
                      <span>Commercial Entities</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Business identification & corporate types:
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(activePreset.entityTypes || ["LLC", "Inc", "Corp", "Partnership"]).slice(0, 5).map((et) => (
                        <span key={et} className="text-[10.5px] px-2 py-0.5 rounded bg-muted text-foreground border border-border">
                          {et}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Deep Dive for US */}
                {selectedRegion === "US" && (
                  <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      United States Solo-Broker Best Practices
                    </h4>
                    <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                      <div className="p-2.5 rounded-lg bg-card border border-border">
                        <strong className="text-foreground">1. Fiduciary Premium Escrow:</strong> Always maintain a dedicated Premium Trust account (e.g. JPMorgan Chase, Wells Fargo) separated from operating expenses. PelSure isolates client premium accounting automatically.
                      </div>
                      <div className="p-2.5 rounded-lg bg-card border border-border">
                        <strong className="text-foreground">2. Surplus Lines Stamping:</strong> Non-admitted commercial coverages require filing with state stamping offices (such as SLA California or MSLA). Premium tax is automatically broken down per state line.
                      </div>
                      <div className="p-2.5 rounded-lg bg-card border border-border">
                        <strong className="text-foreground">3. Driver's License State Tracking:</strong> For motor risk underwriting, always capture both the driver's license number and state of issuance.
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: LOCAL AI GUIDE (BETA) */}
            {activeTab === "ai" && (
              <div className="space-y-4">
                {/* Privacy Guarantee Banner */}
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                    <ShieldCheck size={18} weight="fill" />
                    <span>100% Zero-Cloud Privacy Guarantee</span>
                  </div>
                  <p className="text-xs text-foreground/90 leading-relaxed">
                    Unlike traditional cloud systems that transmit client Social Security Numbers, EINs, and loss runs to third-party servers, PelSure runs all document extraction and AI copiloting <strong>locally on your device</strong> using Ollama. No client data ever leaves your computer.
                  </p>
                </div>

                {/* Connection Status Checker */}
                <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-foreground">
                        Verified Add-on Package (.bplugin)
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Install your licensed .bplugin package in the Document Inbox to unlock local extraction
                      </p>
                    </div>
                  </div>
                </div>

                {/* Step-by-Step Add-on Instructions */}
                <div className="p-4 rounded-xl border border-border bg-card space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Add-on Package Activation
                  </h4>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>Step 1: Download Your Tier Package (.bplugin)</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Obtain your signed <span className="font-mono text-foreground">.bplugin</span> package (Lite 4GB, Standard 8GB, or Pro Vision 16GB) from <span className="font-semibold text-foreground">peltelldesignco.com</span>.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                      <span>Step 2: Load Package in Document Inbox</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Open the Document Inbox, click <strong>Load .bplugin Package</strong>, and select your verified file.
                    </p>
                  </div>

                  {/* Step 3 */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-foreground">
                      Step 3: Drop PDFs into PelSure Inbox
                    </span>
                    <p className="text-xs text-muted-foreground">
                      Simply drag and drop any ACORD schedule, auto policy, or carrier dec page into your <code>Documents / PelSure Inbox</code> folder. PelSure will extract the details automatically!
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: INBOUND EMAIL & LEADS */}
            {activeTab === "email" && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-foreground">
                        Automated Inbound Lead Ingestion
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Sync RFQs, client emails, and attached policy schedules into your pipeline.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJump("Leads")}
                      className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
                    >
                      <span>Open Leads Hub</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="space-y-3 pt-2">
                    {/* Google App Password Guide */}
                    <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                        <EnvelopeSimple size={16} className="text-primary" weight="duotone" />
                        <span>Google Workspace & Gmail Configuration</span>
                      </div>
                      <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal pl-4 leading-relaxed">
                        <li>
                          Sign into your Google Account and navigate to <strong>Security</strong>.
                        </li>
                        <li>
                          Under "How you sign in to Google", ensure <strong>2-Step Verification</strong> is enabled.
                        </li>
                        <li>
                          Click on <strong>2-Step Verification</strong>, scroll to the bottom, and select <strong>App passwords</strong>.
                        </li>
                        <li>
                          Create a password named <code>PelSure</code>. Google will generate a 16-character code (e.g., <code>abcd efgh ijkl mnop</code>).
                        </li>
                        <li>
                          Paste this code into the PelSure Leads &rarr; Email Auto-Sync modal.
                        </li>
                      </ol>
                    </div>

                    {/* Microsoft Outlook Guide */}
                    <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                        <EnvelopeSimple size={16} className="text-primary" weight="duotone" />
                        <span>Microsoft 365 & Outlook Configuration</span>
                      </div>
                      <div className="text-xs text-muted-foreground space-y-1 leading-relaxed">
                        <p>
                          IMAP Host: <code className="text-foreground">outlook.office365.com</code> | Port: <code className="text-foreground">993</code> (SSL)
                        </p>
                        <p>
                          Ensure IMAP is enabled in your Microsoft 365 admin center or mailbox settings.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: SQLITE & VAULT */}
            {activeTab === "backups" && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-foreground">
                        Physical SQLite Disk & Hardware Keyring
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Enterprise local persistence, cryptographic vault seals, and disaster recovery.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJump("Settings")}
                      className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
                    >
                      <span>Backup Settings</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                        <Database size={16} className="text-primary" weight="duotone" />
                        <span>Database Persistence</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        All clients, policies, quotes, and claims are written directly to <code>PelSure.db</code> SQLite file on your physical drive. No cloud outages, zero latency.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                        <Key size={16} className="text-primary" weight="duotone" />
                        <span>AES-256-GCM Hardware Seal</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Master password derived with Argon2id memory-hard hashing. Data sealed to your local machine CPU hardware identity.
                      </p>
                    </div>
                  </div>

                  {/* Disaster Recovery Recommendation */}
                  <div className="p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/10 space-y-2">
                    <div className="flex items-center gap-2 text-amber-400 font-bold text-xs">
                      <WarningCircle size={16} weight="fill" />
                      <span>Recommended Backup Protocol</span>
                    </div>
                    <p className="text-xs text-foreground/90 leading-relaxed">
                      Configure automated daily backups to an external hard drive, local NAS, or a synced folder (such as local OneDrive/Google Drive). Write down your <strong>24-word Emergency Recovery Key</strong> and store it in a physical safe.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Drawer Footer */}
          <div className="p-4 border-t border-border bg-card flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              PelSure v1.0.0 • Local Offline Architecture
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground font-semibold cursor-pointer transition-colors"
            >
              Done & Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

