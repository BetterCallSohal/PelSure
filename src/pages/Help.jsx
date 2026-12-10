// src/pages/Help.jsx — PelSure Broker Intelligence
import { useState, useRef, useEffect } from "react";
import {
  ArrowSquareOut,
  BugBeetle,
  CaretDown,
  ChatCircleDots,
  Info,
  Keyboard,
  Lightning,
  Question,
  RocketLaunch,
  Compass,
  BookOpen,
  Sparkle,
  CheckCircle,
  CircleNotch,
  Copy,
  X,
  ShieldCheck,
  PaperPlaneTilt,
  Check,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { showToast } from "../utils/showToast";
import { openExternalUrl } from "../utils/openExternalUrl";
import AppUpdateModal from "../components/settings/AppUpdateModal";

// ─── Config ──────────────────────────────────────────────────────────────────
const APP_VERSION = "1.0.2";

// Direct Online Channel — Configured for your published PelSure Tally form:
export const FEEDBACK_FORM_URL = "https://tally.so/r/aQVqY2";
export const FEEDBACK_EMBED_URL = "https://tally.so/embed/aQVqY2";
export const GOOGLE_FEEDBACK_FORM_URL = FEEDBACK_FORM_URL;

// ─────────────────────────────────────────────────────────────────────────────
// Keyboard Shortcuts
// ─────────────────────────────────────────────────────────────────────────────
const SHORTCUTS = [
  { keys: ["Ctrl", "K"], label: "Open search", action: "openSearch" },
  { keys: ["Esc"], label: "Close modal / panel", action: "closePanel" },
  { keys: ["Ctrl", "/"], label: "Open AI panel", action: "toggleAI" },
  { keys: ["Ctrl", "B"], label: "Toggle sidebar", action: "toggleSidebar" },
  { keys: ["Ctrl", "N"], label: "New client", action: "newClient" },
  { keys: ["Ctrl", "P"], label: "New policy", action: "newPolicy" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Options for Custom Selects (Strict PelSure Design System)
// ─────────────────────────────────────────────────────────────────────────────
const SEVERITY_OPTIONS = [
  { value: "low", label: "Low · Minor visual or cosmetic polish" },
  { value: "medium", label: "Medium · Workflow hindrance with workaround" },
  { value: "high", label: "High · Feature malfunctioning or inaccurate" },
  { value: "critical", label: "Critical · Blocks workflow or crashes" },
];

const AREA_OPTIONS = [
  { value: "Dashboard", label: "Dashboard & Production Radar" },
  { value: "AI Inbox", label: "AI Document Inbox & Extraction" },
  { value: "Leads", label: "Lead Pipeline & Callbacks" },
  { value: "Clients", label: "Clients & KYC Identification" },
  { value: "Quotes", label: "Quote Engine & Proposals" },
  { value: "Policies", label: "Policies & Endorsements" },
  { value: "Claims", label: "Claims Register & Settlement" },
  { value: "Commission", label: "Commissions & Accounting" },
  { value: "Reports", label: "Reports & Statutory Documents" },
  { value: "Settings", label: "Settings & Regional Presets" },
];

// ─── Custom Floating Popover Select (PelSure Design System) ───────────────
function CustomSelect({ id, value, options, onChange, placeholder = "Select option" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selected = safeOptions.find((o) => o?.value === value) || safeOptions[0];

  return (
    <div id={id} ref={ref} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 px-3 h-9 bg-background border border-border rounded-xl text-xs font-medium text-foreground cursor-pointer hover:border-primary/60 transition-colors outline-none shadow-xs"
      >
        <span className="truncate">{selected?.label || placeholder}</span>
        <CaretDown
          size={13}
          className="text-muted-foreground shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 z-[150] mt-1.5 max-h-56 overflow-y-auto bg-card border border-border rounded-xl shadow-2xl py-1 px-1"
          style={{
            backgroundColor: "hsl(var(--card))",
            boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
          }}
        >
          {safeOptions.map((opt, idx) => {
            const active = opt.value === value;
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs cursor-pointer transition-colors text-left rounded-lg border-none ${
                  active
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-foreground hover:bg-muted font-medium bg-transparent"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check size={13} weight="bold" className="shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FAQ Data — Rebranded for PelSure Enterprise
// ─────────────────────────────────────────────────────────────────────────────
const FAQS = [
  {
    q: "Is PelSure free to use?",
    a: "Yes — PelSure Open Core is completely free with full local SQLite storage and no subscriptions. You maintain 100% sovereign ownership over all your client and policy data on your device. Advanced autonomous AI agent capabilities are available via the Pro Add-On.",
  },
  {
    q: "Where is my client and policy data stored?",
    a: "All records are stored locally on your machine in an offline, encrypted SQLite database. No client data, policy schedules, or financial figures are ever sent to external cloud servers.",
  },
  {
    q: "How do I report a bug or unexpected behavior?",
    a: "Click 'Report an Issue' to launch our feedback stager, or click 'PelSure Feedback Form' to submit directly online. You can describe the issue, specify your region, and submit it directly to our engineering team without needing a public GitHub account or mandatory email.",
  },
  {
    q: "Can I request regional insurance forms or country-specific tax rules?",
    a: "Yes! PelSure is built specifically for global multi-region brokerages (US, UK, Malaysia, Singapore, UAE, India, Philippines). Click 'Request a Feature' to submit your regional requirements, statutory registers, or tax schedules.",
  },
  {
    q: "How do I update PelSure?",
    a: "When a new release is available, install the updated desktop package. Your local SQLite database remains untouched, preserved, and automatically migrates forward with zero data loss.",
  },
  {
    q: "Can I backup or transfer my database to another PC?",
    a: "Yes. In Settings > Backup & Restore, you can create a 1-click snapshot of your local SQLite database or export your full book of business as JSON/CSV.",
  },
  {
    q: "Is there a mobile or tablet app?",
    a: "A companion mobile interface is on our product roadmap. It will synchronize securely with your local workstation via encrypted peer-to-peer pairing.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Feedback & Bug Report Modal (Strict Design System + Direct Google Form)
// ─────────────────────────────────────────────────────────────────────────────
function FeedbackModal({ isOpen, onClose, defaultCategory = "bug", regionName = "Global" }) {
  const [viewMode, setViewMode] = useState("embed"); // "embed" (default) or "stager"
  const [iframeLoading, setIframeLoading] = useState(true);
  const [category, setCategory] = useState(defaultCategory);
  const [severity, setSeverity] = useState("medium");
  const [activeArea, setActiveArea] = useState("Dashboard");
  const [agencyName, setAgencyName] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [details, setDetails] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const buildDiagnosticPayload = () => {
    return [
      `=== PelSure Feedback & Diagnostic Report ===`,
      `Version: v${APP_VERSION}`,
      `Category: ${category.toUpperCase()}`,
      `Severity: ${severity.toUpperCase()}`,
      `Region: ${regionName}`,
      `Area/Page: ${activeArea}`,
      `Agency/Name: ${agencyName.trim() || "Anonymous"}`,
      `Contact: ${contactInfo.trim() || "Not provided"}`,
      `Date/Time: ${new Date().toISOString()}`,
      `------------------------------------------`,
      `Details:`,
      details.trim() || "(No details entered)",
      `==========================================`,
    ].join("\n");
  };

  const handleCopyDiagnostics = () => {
    const diagnosticPayload = buildDiagnosticPayload();
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(diagnosticPayload).catch(() => {});
      showToast("Diagnostic report copied to clipboard", "success");
    } else {
      showToast("Please copy your details manually", "info");
    }
  };

  const handleOpenExternalBrowser = () => {
    const diagnosticPayload = buildDiagnosticPayload();
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(diagnosticPayload).catch(() => {});
    }
    openExternalUrl(FEEDBACK_FORM_URL);
    showToast("Opening PelSure Feedback Form in your browser...", "success");
  };

  const handleOpenGoogleForm = () => {
    handleOpenExternalBrowser();
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className={`w-full ${viewMode === "embed" ? "max-w-4xl h-[90vh]" : "max-w-xl max-h-[90vh]"} rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col bg-card text-foreground transition-all duration-200`}
        style={{ backgroundColor: "hsl(var(--card))" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-muted/20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
              <Sparkle size={18} weight="fill" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-foreground truncate">
                  {viewMode === "embed"
                    ? "PelSure Engineering Feedback & Bug Report"
                    : category === "bug"
                    ? "Report a Bug / Issue"
                    : category === "feature"
                    ? "Request a Regional Feature"
                    : "Agency Feedback"}
                </h2>
                <span className="text-[10px] font-bold text-primary uppercase tracking-wider bg-primary/15 px-2 py-0.5 rounded-full border border-primary/20">
                  {regionName} Preset
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Direct channel to core engineering team &middot; Sovereign offline telemetry safe
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyDiagnostics}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-secondary hover:bg-muted text-foreground text-xs font-medium transition cursor-pointer"
              title="Copy system specs and region to clipboard"
            >
              <Copy size={13} />
              <span>Copy Diagnostics</span>
            </button>

            <button
              type="button"
              onClick={handleOpenExternalBrowser}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold transition cursor-pointer"
              title="Open full form in your system web browser"
            >
              <span className="hidden sm:inline">Open in Browser</span>
              <span className="sm:hidden">Browser</span>
              <ArrowSquareOut size={13} weight="bold" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer border-none bg-transparent"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Content View: In-App Embedded Tally Form */}
        {viewMode === "embed" ? (
          <div className="flex flex-col flex-1 min-h-0 bg-white">
            <div className="relative flex-1 w-full min-h-0 bg-white overflow-hidden">
              {iframeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white text-slate-700 z-10">
                  <CircleNotch size={26} className="animate-spin text-primary" />
                  <span className="text-xs font-medium">Connecting to PelSure feedback portal...</span>
                </div>
              )}
              <iframe
                src={FEEDBACK_EMBED_URL}
                onLoad={() => setIframeLoading(false)}
                className="w-full h-full border-0 bg-white"
                title="PelSure Feedback & Bug Report"
                allow="clipboard-write"
              />
            </div>

            {/* In-App Modal Footer */}
            <div className="px-5 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between text-xs text-muted-foreground shrink-0">
              <span className="text-[11px] truncate">
                Submissions directly shape upcoming PelSure releases.
              </span>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode("stager")}
                  className="text-muted-foreground hover:text-foreground hover:underline transition cursor-pointer bg-transparent border-none p-0 text-[11px]"
                >
                  Offline? Use Local Stager
                </button>
                <span>&middot;</span>
                <button
                  type="button"
                  onClick={handleOpenExternalBrowser}
                  className="text-primary font-semibold hover:underline flex items-center gap-1 transition cursor-pointer bg-transparent border-none p-0 text-[11px]"
                >
                  <span>Open in Browser</span>
                  <ArrowSquareOut size={11} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Fallback Local Stager View */
          submitted ? (
            <div className="p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle size={26} weight="fill" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-foreground">Online Feedback Form Launched</h3>
                <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                  Your diagnostic summary has been copied to your clipboard. Submit your responses on the feedback form in your browser so our engineering team can review them immediately.
                </p>
              </div>

              <div className="pt-3 flex flex-wrap gap-2 justify-center">
                <button
                  type="button"
                  onClick={() => openExternalUrl(FEEDBACK_FORM_URL)}
                  className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border-none"
                >
                  <span>Open Feedback Form Again</span>
                  <ArrowSquareOut size={13} />
                </button>
                <button
                  type="button"
                  onClick={handleCopyDiagnostics}
                  className="px-4 py-2 rounded-xl border border-border bg-secondary hover:bg-muted text-foreground text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Copy size={13} />
                  <span>Copy Diagnostics</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-border text-muted-foreground hover:text-foreground text-xs font-medium transition cursor-pointer bg-transparent"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Direct Channel Banner */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-primary/25 bg-primary/5 text-xs text-foreground">
                <div className="flex items-center gap-2">
                  <Sparkle size={15} weight="fill" className="text-primary shrink-0" />
                  <span>Submissions are received online directly by our engineering team.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setViewMode("embed")}
                  className="text-[11px] font-bold text-primary hover:underline bg-transparent border-none p-0 cursor-pointer"
                >
                  &larr; Switch to Live Form
                </button>
              </div>

              {/* Category selection */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Feedback Category</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "bug", label: "Bug Report" },
                    { id: "feature", label: "Feature Request" },
                    { id: "general", label: "General Feedback" },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`py-2 px-3 text-xs font-medium rounded-xl border transition-all cursor-pointer text-center ${
                        category === c.id
                          ? "bg-primary/15 border-primary text-primary font-semibold shadow-xs"
                          : "bg-muted/30 border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Severity & Page — Custom Floating Popovers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Severity / Impact</label>
                  <CustomSelect
                    id="select-feedback-severity"
                    value={severity}
                    options={SEVERITY_OPTIONS}
                    onChange={(val) => setSeverity(val)}
                    placeholder="Select severity"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Screen / Feature Area</label>
                  <CustomSelect
                    id="select-feedback-area"
                    value={activeArea}
                    options={AREA_OPTIONS}
                    onChange={(val) => setActiveArea(val)}
                    placeholder="Select feature area"
                  />
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Description / Notes <span className="text-muted-foreground font-normal">(Optional for quick form fill)</span>
                </label>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  rows={3}
                  placeholder="Briefly describe what happened or what requirement you need. When you click 'Submit on Feedback Form', this note and your system specs are copied to your clipboard automatically..."
                  className="w-full text-xs rounded-xl border border-border bg-background p-3 text-foreground focus:outline-hidden focus:border-primary resize-none leading-relaxed"
                />
              </div>

              {/* Optional Contact Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Your Name or Agency <span className="text-slate-500">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={agencyName}
                    onChange={(e) => setAgencyName(e.target.value)}
                    placeholder="e.g. Acme Broking Services"
                    className="w-full text-xs rounded-xl border border-border bg-background px-3 py-2 text-foreground focus:outline-hidden focus:border-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Email / WhatsApp / Phone <span className="text-slate-500">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="Optional callback contact"
                    className="w-full text-xs rounded-xl border border-border bg-background px-3 py-2 text-foreground focus:outline-hidden focus:border-primary"
                  />
                </div>
              </div>

              {/* Footer / Direct Submit Actions */}
              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleCopyDiagnostics}
                  className="px-3 py-2 rounded-xl border border-border bg-secondary hover:bg-muted text-foreground text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                  title="Copy structured diagnostics payload to clipboard"
                >
                  <Copy size={13} />
                  <span>Copy Diagnostics</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenGoogleForm}
                  className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold flex items-center gap-1.5 shadow-sm transition cursor-pointer border-none"
                >
                  <PaperPlaneTilt size={14} weight="bold" />
                  <span>Submit on Feedback Form</span>
                  <ArrowSquareOut size={13} />
                </button>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────
function QuickCard({ icon: Icon, title, desc, label, onClick, color }) {
  return (
    <div
      onClick={onClick}
      className="flex-1 min-w-0 bg-card border border-border rounded-xl p-5
        flex flex-col gap-3 hover:border-primary/50 hover:bg-muted/30
        transition-all cursor-pointer group shadow-xs"
    >
      <div
        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: `${color}18` }}
      >
        <Icon size={20} style={{ color }} weight="duotone" />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
          {title}
        </span>
        <span className="text-xs text-muted-foreground leading-5">{desc}</span>
      </div>
      <div className="flex items-center gap-1 text-xs mt-auto font-medium" style={{ color }}>
        {label}
        <ArrowSquareOut size={12} weight="bold" className="opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </div>
  );
}

function ShortcutRow({ keys, label, onTrigger }) {
  return (
    <button
      type="button"
      onClick={onTrigger}
      className="w-full flex items-center justify-between py-3 px-2 -mx-2 rounded-lg border-b border-border last:border-0 hover:bg-muted/50 transition-colors cursor-pointer bg-transparent text-left group"
      title={`Click or press ${keys.join(" + ")} to ${label.toLowerCase()}`}
    >
      <span className="text-sm text-foreground group-hover:text-primary transition-colors">{label}</span>
      <div className="flex items-center gap-1.5">
        {keys.map((k, i) => (
          <kbd
            key={i}
            className="px-2 py-0.5 bg-muted group-hover:bg-primary/15 group-hover:border-primary/40 group-hover:text-primary border border-border rounded-md text-xs font-mono text-foreground shadow-xs transition-colors"
          >
            {k}
          </kbd>
        ))}
      </div>
    </button>
  );
}

function FAQItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border last:border-0">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between py-4 text-left cursor-pointer bg-transparent border-none hover:text-primary transition-colors"
      >
        <span className="text-sm font-medium text-foreground pr-4">{q}</span>
        <CaretDown
          size={16}
          className={`text-muted-foreground shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <p className="text-sm text-muted-foreground pb-4 leading-6 pr-6">{a}</p>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Help Page Component
// ─────────────────────────────────────────────────────────────────────────────
export default function Help() {
  const setShowFlightChecklist = useAppStore((s) => s.setShowFlightChecklist);
  const setShowProductTour = useAppStore((s) => s.setShowProductTour);
  const setShowWelcomeModal = useAppStore((s) => s.setShowWelcomeModal);
  const setShowAI = useAppStore((s) => s.setShowAI);
  const showAI = useAppStore((s) => s.showAI);
  const setShowSearch = useAppStore((s) => s.setShowSearch);
  const setActivePage = useAppStore((s) => s.setActivePage);
  const { regionPreset } = useSettings();
  const regionName = regionPreset?.name || "Global";

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState("bug");
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  const openFeedback = (cat) => {
    setFeedbackCategory(cat);
    setFeedbackOpen(true);
  };

  const handleShortcutTrigger = (action) => {
    if (action === "openSearch") {
      setShowSearch?.(true);
    } else if (action === "closePanel") {
      setShowAI?.(false);
      setShowSearch?.(false);
      setFeedbackOpen(false);
    } else if (action === "toggleAI") {
      setShowAI?.(!showAI);
    } else if (action === "toggleSidebar") {
      window.dispatchEvent(new CustomEvent("pelsure-toggle-sidebar"));
    } else if (action === "newClient") {
      setActivePage?.("AddClient");
    } else if (action === "newPolicy") {
      setActivePage?.("AutoQuote");
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 h-full overflow-y-auto">
      {/* ── Page Header ── */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Help & Support</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            PelSure Broker Intelligence &middot; Sovereign Offline Architecture &middot; {regionName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-muted rounded-lg border border-border">
            <Info size={13} className="text-muted-foreground" />
            <span className="text-xs text-muted-foreground font-mono font-medium">v{APP_VERSION}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowUpdateModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-lg text-xs font-medium transition-colors cursor-pointer"
          >
            <ArrowsClockwise size={13} weight="bold" /> Check for Updates
          </button>
        </div>
      </div>

      {/* ── New to PelSure Getting Started Banner ── */}
      <div className="bg-card border border-border rounded-xl p-5 flex items-center gap-4 shadow-xs">
        <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
          <Lightning size={20} className="text-primary" weight="duotone" />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <span className="text-sm font-semibold text-foreground">New to PelSure?</span>
          <span className="text-xs text-muted-foreground">
            Start by completing your agency configuration in Settings, then add your first client record. The dashboard radar and portfolio charts will populate automatically.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowWelcomeModal(true)}
          className="flex items-center gap-2 h-9 px-4 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity shrink-0 border-none cursor-pointer"
        >
          <span>Welcome Walkthrough</span>
          <ArrowSquareOut size={12} />
        </button>
      </div>

      {/* ── Broker Launch & Guided Tour ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          onClick={() => setShowFlightChecklist(true)}
          className="bg-card border border-primary/30 rounded-xl p-5 flex items-start gap-4 hover:border-primary hover:bg-primary/5 transition-all cursor-pointer group shadow-xs"
        >
          <div className="w-10 h-10 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-primary shrink-0">
            <RocketLaunch size={22} weight="duotone" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                Broker Launch Flight Checklist
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                Setup Guide
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Step-by-step checklist for licensing, ACORD 25 COI, hardware vault sealing, and local SQLite backups.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary mt-2">
              Open Flight Checklist &rarr;
            </span>
          </div>
        </div>

        <div
          onClick={() => setShowProductTour(true)}
          className="bg-card border border-border rounded-xl p-5 flex items-start gap-4 hover:border-primary/50 hover:bg-muted/30 transition-all cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-lg bg-secondary border border-border flex items-center justify-center text-foreground shrink-0">
            <Compass size={22} weight="duotone" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                Interactive Product Tour
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                Walkthrough
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Spotlight tour highlighting key workflows: Client onboarding, quote engine, policies, and local AI.
            </p>
            <div className="flex items-center gap-3 mt-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground group-hover:text-primary">
                Start Tour &rarr;
              </span>
              <span className="text-muted-foreground text-xs">&middot;</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowWelcomeModal(true);
                }}
                className="text-xs font-semibold text-primary hover:underline bg-transparent border-none p-0 cursor-pointer"
              >
                Show Welcome Guide
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Quick Actions (Direct Online Support & Google Form) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <QuickCard
          icon={BookOpen}
          title="Product Guide & Docs"
          desc="Access walkthroughs, setup guides, and operational workflows"
          label="Open Guide"
          onClick={() => setShowWelcomeModal(true)}
          color="#38bdf8"
        />
        <QuickCard
          icon={BugBeetle}
          title="Report an Issue"
          desc="Encountered a bug or display quirk? Send a direct diagnostic report"
          label="Report Issue"
          onClick={() => openFeedback("bug")}
          color="#f87171"
        />
        <QuickCard
          icon={Sparkle}
          title="Feature & Tax Request"
          desc="Request custom regional forms, policy schedules, or statutory registers"
          label="Submit Request"
          onClick={() => openFeedback("feature")}
          color="#a78bfa"
        />
        <QuickCard
          icon={ChatCircleDots}
          title="PelSure Feedback Form"
          desc="Submit feedback, feature requests, or regional rules directly via online form"
          label="Open Online Form"
          onClick={() => openFeedback("general")}
          color="#06B6D4"
        />
      </div>

      {/* ── Main content grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left column */}
        <div className="flex flex-col gap-5 min-w-0">
          {/* Keyboard Shortcuts */}
          <div className="bg-card border border-border rounded-xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-border flex items-center gap-2">
              <Keyboard size={16} className="text-primary" />
              <span className="text-sm font-semibold text-foreground">Keyboard Shortcuts</span>
            </div>
            <div className="px-5 divide-y divide-border">
              {SHORTCUTS.map((s, i) => (
                <ShortcutRow key={i} keys={s.keys} label={s.label} onTrigger={() => handleShortcutTrigger(s.action)} />
              ))}
            </div>
          </div>

          {/* Platform Support & Privacy Card */}
          <div className="bg-card border border-border rounded-xl p-5 flex items-start gap-4 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <ShieldCheck size={22} weight="duotone" />
            </div>
            <div className="flex flex-col gap-1.5 flex-1 min-w-0">
              <span className="text-sm font-semibold text-foreground">PelSure Platform Support</span>
              <p className="text-xs text-muted-foreground leading-relaxed">
                PelSure operates on a sovereign, zero-cloud local SQLite engine. Your broker data, customer identities, and policy books are 100% private to this device. Feedback submitted goes directly to our core engineering team to refine regional compliance.
              </p>
              <div className="flex items-center gap-3 mt-2">
                <button
                  type="button"
                  onClick={() => openFeedback("general")}
                  className="flex items-center gap-1.5 text-xs text-primary font-semibold hover:underline bg-transparent border-none p-0 cursor-pointer"
                >
                  <PaperPlaneTilt size={13} weight="bold" />
                  <span>Open In-App Feedback</span>
                  <ArrowSquareOut size={11} />
                </button>
                <span className="text-muted-foreground text-xs">&middot;</span>
                <button
                  type="button"
                  onClick={() => openExternalUrl(FEEDBACK_FORM_URL)}
                  className="text-xs text-muted-foreground hover:text-foreground font-medium bg-transparent border-none p-0 cursor-pointer"
                >
                  <span>Open in Browser</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right column — FAQ */}
        <div className="bg-card border border-border rounded-xl overflow-hidden min-w-0 shadow-xs">
          <div className="px-5 py-4 border-b border-border flex items-center gap-2">
            <Question size={16} className="text-primary" />
            <span className="text-sm font-semibold text-foreground">Frequently Asked Questions</span>
          </div>
          <div className="px-5">
            {FAQS.map((f, i) => (
              <FAQItem key={i} q={f.q} a={f.a} />
            ))}
          </div>
        </div>
      </div>

      {/* ── Interactive In-App Feedback & Diagnostics Modal ── */}
      <FeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        defaultCategory={feedbackCategory}
        regionName={regionName}
      />

      {/* ── Production Auto-Updater Modal ── */}
      <AppUpdateModal
        isOpen={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
      />
    </div>
  );
}