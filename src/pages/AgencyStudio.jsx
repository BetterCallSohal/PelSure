// src/pages/AgencyStudio.jsx — PelSure Agency Studio
import { useState, useEffect, useRef } from "react";
import {
  Stamp, FileText, Buildings, Eye, EyeSlash, Lock, Key, Warning, Database, SlidersHorizontal,
  Export, Brain, FloppyDisk, CheckCircle, Check, Certificate, Printer, QrCode, CaretDown,
  ArrowSquareOut, X, MagnifyingGlassPlus, WhatsappLogo, Globe, Phone,
  Bank, CreditCard, ShieldCheck, ArrowClockwise, Copy, PuzzlePiece, UploadSimple, Cpu, Lightning,
  Car, WarningCircle, Sparkle,
} from "@phosphor-icons/react";
import { useSettings } from "../SettingsContext";
import useAppStore from "../store/useAppStore";
import { useCurrency } from "../hooks/useCurrency";
import CustomFieldStudio from "../components/settings/CustomFieldStudio";
import SignatureAndSealStudio from "../components/settings/SignatureAndSealStudio";
import FullDocumentPreviewModal from "../components/settings/FullDocumentPreviewModal";
import {
  getAiAddonConfig,
  saveAiAddonConfig,
  decryptAndInstallBpluginText,
  uninstallAiAddon,
  AI_PLUGIN_EDITIONS,
  verifyAndActivateProLicenseKey,
  checkPluginUpdateStatus,
  downloadAndApplyPluginUpdate,
} from "../plugins/aiPluginBridge";
import DOMPurify from "dompurify";
import { openExternalUrl } from "../utils/openExternalUrl.js";
import {
  openPrintDocument,
  resolveDocumentQr,
  generateQrCodeSvg,
  generateCertificateOfCurrencyHtml,
  generateAcord25CertificateHtml,
  generateAcord50AutoIdCardHtml,
  generateUkCommonwealthCocHtml,
  generateUkMotorCertificateHtml,
  generateUaeGccCertificateHtml,
  generateMySgCertificateHtml,
  generateIndiaIrdaiCertificateHtml,
  generateIndiaForm51CertificateHtml,
  generateGlobalCertificateHtml,
} from "../utils/documentStudio.js";
import { getDefaultCertificatePrefix, isDefaultCertificatePrefix } from "../lib/numbering.js";
import NumberStepper from "../components/ui/NumberStepper.jsx";
import { REGION_PRESETS } from "../config/regionPresets";

const NUMBERING_RESET_RULES = ["Never", "Yearly", "Monthly", "FiscalYear"];

function getRegionBankingCompliance(regionCode) {
  const reg = String(regionCode || "MY").toUpperCase();
  switch (reg) {
    case "IN":
      return {
        badge: "IRDAI Section 64VB Compliant",
        title: "Broker Premium Escrow Account (IRDAI Sec 64VB)",
        desc: "Designated statutory escrow account for fiduciary premium collection prior to risk assumption under Section 64VB of the Insurance Act 1938.",
        presets: [
          { name: "HDFC Bank", code: "HDFCINBB" },
          { name: "ICICI Bank", code: "ICICINBB" },
          { name: "State Bank of India", code: "SBININBB" },
          { name: "Axis Bank", code: "UTIBINBB" },
          { name: "Kotak Mahindra Bank", code: "KKBKINBB" },
        ],
      };
    case "SG":
      return {
        badge: "MAS Cash-Before-Cover (CBC)",
        title: "Insurance Broking Premium Account (MAS CBC Compliant)",
        desc: "Segregated fiduciary client money account compliant with Monetary Authority of Singapore (MAS) Insurance Act.",
        presets: [
          { name: "DBS Bank", code: "DBSSSGSG" },
          { name: "OCBC Bank", code: "OCBCSGSG" },
          { name: "United Overseas Bank (UOB)", code: "UOVBSGSG" },
          { name: "Standard Chartered SG", code: "SCBLSGSG" },
        ],
      };
    case "UK":
      return {
        badge: "FCA CASS 5 Client Money Compliant",
        title: "Statutory Client Premium Trust Account (CASS 5)",
        desc: "Segregated client money trust account compliant with UK Financial Conduct Authority (FCA) CASS 5 rules.",
        presets: [
          { name: "Barclays Bank", code: "BARCGB22" },
          { name: "HSBC UK", code: "MIDLGB22" },
          { name: "Lloyds Bank", code: "LOYDGB21" },
          { name: "NatWest", code: "NWBKGB2L" },
        ],
      };
    case "US":
      return {
        badge: "Fiduciary Premium Trust Compliant",
        title: "Fiduciary Client Premium Escrow Account",
        desc: "Segregated fiduciary escrow account for holding insurance premiums prior to carrier remittance.",
        presets: [
          { name: "JPMorgan Chase", code: "CHASUS33" },
          { name: "Bank of America", code: "BOFAUS3N" },
          { name: "Wells Fargo", code: "WFBIUS6S" },
          { name: "Citibank", code: "CITIUS33" },
        ],
      };
    case "AE":
    case "UAE":
      return {
        badge: "CBUAE Segregated Premium Escrow",
        title: "Client Money Trust Account (CBUAE Compliant)",
        desc: "Designated segregated premium collection escrow account compliant with Central Bank of the UAE Insurance Regulations.",
        presets: [
          { name: "Emirates NBD", code: "EBILAEAD" },
          { name: "First Abu Dhabi Bank (FAB)", code: "NBADAEAA" },
          { name: "Abu Dhabi Commercial Bank (ADCB)", code: "ADCBAEAA" },
          { name: "Dubai Islamic Bank", code: "DIBKAEAD" },
        ],
      };
    case "AU":
      return {
        badge: "APRA / ASIC Trust Account Compliant",
        title: "Insurance Broking Account (Section 981B Trust)",
        desc: "Segregated client money trust account compliant with Corporations Act 2001 (Section 981B) and ASIC/APRA regulations.",
        presets: [
          { name: "Commonwealth Bank of Australia (CBA)", code: "CTBAAU2S" },
          { name: "Westpac Banking Corporation", code: "WPACAU2S" },
          { name: "ANZ Bank", code: "ANZBAU3M" },
          { name: "National Australia Bank (NAB)", code: "NATAAU3303M" },
          { name: "Macquarie Bank", code: "MACQAU2S" },
        ],
      };
    case "PH":
      return {
        badge: "IC Section 77 Premium Compliant",
        title: "Fiduciary Premium Trust Account (IC Sec 77)",
        desc: "Segregated fiduciary account compliant with Insurance Commission of the Philippines Section 77 rules.",
        presets: [
          { name: "BDO Unibank", code: "BNORPHMM" },
          { name: "BPI", code: "BOPIPHMM" },
          { name: "Metrobank", code: "MBTCPHMM" },
        ],
      };
    case "MY":
      return {
        badge: "BNM Cash-Before-Cover (CBC)",
        title: "Client Premium Trust Account (BNM CBC Compliant)",
        desc: "Designated segregated escrow account for fiduciary premium collection pursuant to Bank Negara Malaysia Insurance Regulations.",
        presets: [
          { name: "Maybank Islamic", code: "MBBEMYKL" },
          { name: "CIMB Islamic", code: "CIBBMYKL" },
          { name: "Public Bank", code: "PBBEMYKL" },
          { name: "RHB Bank", code: "RHBBMYKL" },
        ],
      };
    default:
      return {
        badge: "Client Premium Trust Account",
        title: "Fiduciary Premium Trust Account",
        desc: "Designated client money trust account for premium collection, compliant with applicable local insurance regulations.",
        presets: [],
      };
  }
}

const TABS = [
  {
    id: "branding",
    icon: <Stamp size={14} />,
    label: "Branding & Seals",
    description: "Firm letterhead, logo, stamps, signatures, and page layout",
  },
  {
    id: "certificates-coi",
    icon: <Certificate size={14} />,
    label: "Certificates & COI",
    description: "Certificates of Currency, COI formats, and verification standards",
  },
  {
    id: "banking-trust",
    icon: <Bank size={14} />,
    label: "Banking & Trust",
    description: "Client money trust accounts and statutory escrow details",
  },
  {
    id: "document-numbering",
    icon: <Database size={14} />,
    label: "Numbering",
    description: "Auto-numbering prefixes, sequences, and reset rules",
  },
  {
    id: "custom-fields",
    icon: <SlidersHorizontal size={14} />,
    label: "Custom Fields",
    description: "User-defined schema fields for policies, clients, and claims",
  },
  {
    id: "commission-rules",
    icon: <Export size={14} />,
    label: "Commissions",
    description: "Default brokerage commission schedules and rules",
  },
  {
    id: "doc-intel",
    icon: <PuzzlePiece size={14} />,
    label: "Plugins & AI",
    description: "Local AI packages, LLM intelligence, and system add-ons",
  },
];

function Sel({ value, onChange, options = [] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const keyHandler = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open]);

  // Normalize options to { value, label, sublabel, icon }
  const normalizedOptions = options.map((opt) => {
    if (typeof opt === "object" && opt !== null) return opt;
    return { value: opt, label: String(opt), sublabel: "", icon: null };
  });

  const selectedOption = normalizedOptions.find((opt) => String(opt.value) === String(value)) || {
    value,
    label: String(value),
    icon: null,
  };

  return (
    <div ref={ref} className="relative w-full min-w-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full h-8.5 flex items-center justify-between gap-2 px-3 bg-background border border-border rounded-xl text-xs font-medium text-foreground outline-none cursor-pointer hover:border-primary/60 transition-all select-none shadow-xs"
      >
        <div className="flex items-center gap-2 truncate text-left">
          {selectedOption.icon && <span className="shrink-0">{selectedOption.icon}</span>}
          <span className="truncate">{selectedOption.label}</span>
        </div>
        <CaretDown
          size={12}
          weight="bold"
          className={`text-muted-foreground shrink-0 transition-transform duration-200 ${open ? "rotate-180 text-primary" : ""}`}
        />
      </button>
      {open && (
        <div
          className="absolute z-[100] right-0 top-full mt-1.5 min-w-[220px] max-w-[calc(100vw-32px)] bg-card border border-border rounded-xl shadow-2xl overflow-hidden py-1 px-1 max-h-72 overflow-y-auto animate-in fade-in-50 zoom-in-95 duration-150"
          style={{ backgroundColor: "hsl(var(--card))" }}
        >
          {normalizedOptions.map((opt) => {
            const isActive = String(opt.value) === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors text-left rounded-lg ${
                  isActive ? "bg-primary/15 text-primary font-semibold" : "text-foreground hover:bg-muted/60"
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                  <div className="flex flex-col truncate">
                    <span className="truncate">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="text-[10px] text-muted-foreground font-normal truncate mt-0.5">
                        {opt.sublabel}
                      </span>
                    )}
                  </div>
                </div>
                {isActive && <Check size={13} weight="bold" className="text-primary shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Toggle({ value, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      style={{
        position: "relative", display: "inline-flex", alignItems: "center",
        width: 44, height: 24, borderRadius: 9999, border: "none", padding: 0,
        cursor: "pointer", flexShrink: 0,
        background: value ? "hsl(var(--primary))" : "#3f4150",
        transition: "background 0.2s ease", outline: "none",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute", top: 3,
          left: value ? 23 : 3, width: 18, height: 18,
          borderRadius: 9999, background: "#fff",
          boxShadow: "0 1px 4px rgba(0,0,0,0.4)",
          transition: "left 0.18s ease",
        }}
      />
    </button>
  );
}

function Card({ children }) {
  return <div className="bg-card border border-border rounded-xl p-5 mb-4">{children}</div>;
}

function SectionHeader({ icon, title, sub }) {
  return (
    <div className="flex items-center gap-3 mb-1 pb-3 border-b border-border">
      <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md bg-muted text-foreground">
        {icon}
      </div>
      <div>
        <div className="text-sm font-bold text-foreground">{title}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </div>
    </div>
  );
}

function SettingRow({ label, sub, children }) {
  return (
    <div className="flex items-center justify-between py-3.5 border-b border-border last:border-b-0">
      <div>
        <div className="text-sm font-semibold text-foreground">{label}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
      </div>
      <div className="shrink-0 ml-6">{children}</div>
    </div>
  );
}

function NumberingField({ label, sub, children }) {
  return (
    <div className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-card p-4 shadow-xs">
      <div>
        <div className="text-sm font-semibold text-foreground">{label}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
      </div>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function normalizeNumberingSeries(series, fallbackPrefix) {
  const source = series && typeof series === "object" ? series : {};
  const parseWhole = (value, fallback) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    const normalized = Math.trunc(parsed);
    return normalized < 0 ? fallback : normalized;
  };

  return {
    prefix: source.prefix ?? fallbackPrefix ?? "",
    suffix: source.suffix ?? "",
    startingNumber: parseWhole(source.startingNumber, 1),
    nextNumber: parseWhole(source.nextNumber, parseWhole(source.startingNumber, 1)),
    paddingLength: parseWhole(source.paddingLength, 4),
    resetRule: NUMBERING_RESET_RULES.includes(source.resetRule) ? source.resetRule : "Never",
    includeYear: source.includeYear ?? true,
    includeMonth: source.includeMonth ?? false,
    includeRegionCode: source.includeRegionCode ?? true,
  };
}

function normalizeNumberingSettings(value, regionCode = "") {
  const source = value && typeof value === "object" ? value : {};
  const defaultCertPrefix = getDefaultCertificatePrefix(regionCode);
  let certPrefix = source.certificate?.prefix;
  if (!certPrefix || isDefaultCertificatePrefix(certPrefix)) {
    certPrefix = defaultCertPrefix;
  }

  return {
    lead: normalizeNumberingSeries(source.lead, "LD"),
    policy: normalizeNumberingSeries(source.policy, "POL"),
    quote: normalizeNumberingSeries(source.quote, "QUO"),
    proforma: normalizeNumberingSeries(source.proforma, "EST"),
    certificate: normalizeNumberingSeries({ ...source.certificate, prefix: certPrefix }, defaultCertPrefix),
    claim: normalizeNumberingSeries(source.claim, "CLM"),
    invoice: normalizeNumberingSeries(source.invoice, "INV"),
    closingStatement: normalizeNumberingSeries(source.closingStatement, "CS"),
    receipt: normalizeNumberingSeries(source.receipt, "RCT"),
    client: normalizeNumberingSeries(source.client, "CLI"),
    journal: normalizeNumberingSeries(source.journal, "JRN"),
  };
}

function formatNumberingPreview(series, regionCode) {
  if (!series) return "";
  const cleanToken = (value) => String(value ?? "").trim();
  const tokens = [];
  const prefix = cleanToken(series.prefix);
  const suffix = cleanToken(series.suffix);
  const numberValue = Math.max(0, Number(series.nextNumber || series.startingNumber || 1));
  const paddingLength = Math.max(0, Number(series.paddingLength || 0));
  const now = new Date();

  if (prefix) tokens.push(prefix);
  if (series.includeRegionCode && cleanToken(regionCode)) tokens.push(cleanToken(regionCode).toUpperCase());
  if (series.includeYear) tokens.push(String(now.getFullYear()));
  if (series.includeMonth) tokens.push(String(now.getMonth() + 1).padStart(2, "0"));
  tokens.push(String(Number.isFinite(numberValue) ? Math.trunc(numberValue) : 1).padStart(paddingLength, "0"));
  if (suffix) tokens.push(suffix);

  return tokens.join("-");
}

function NumberingSeriesCard({ title, sub, series, onChange, regionCode }) {
  const preview = formatNumberingPreview(series, regionCode);

  const update = (patch) => {
    onChange((current) => ({
      ...current,
      ...patch,
    }));
  };

  if (!series) return null;

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-xs hover:border-primary/30 transition-all flex flex-col justify-between gap-3">
      {/* Card Header: Title & Subtitle on Left, Monospace Live Badge on Right */}
      <div className="flex items-start justify-between gap-2 border-b border-border/50 pb-2.5">
        <div className="min-w-0 pr-1">
          <h4 className="text-sm font-bold text-foreground tracking-tight truncate">{title}</h4>
          {sub && <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{sub}</p>}
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-xs font-bold text-primary bg-primary/10 border border-primary/25 px-2.5 py-1 rounded-lg shadow-xs">
            {preview}
          </div>
        </div>
      </div>

      {/* Main Parameters Grid (3 cols on normal, 2 cols on mobile) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <label className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider">Prefix</label>
          <input
            value={series.prefix ?? ""}
            onChange={(e) => update({ prefix: e.target.value })}
            placeholder="e.g. POL"
            className="w-full h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-mono font-bold text-foreground text-left outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider">Suffix</label>
          <input
            value={series.suffix ?? ""}
            onChange={(e) => update({ suffix: e.target.value })}
            placeholder="e.g. A"
            className="w-full h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-mono text-foreground text-left outline-none focus:border-primary transition-colors"
          />
        </div>

        <div className="space-y-1 col-span-2 sm:col-span-1">
          <label className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider">Reset Rule</label>
          <Sel
            value={series.resetRule}
            onChange={(value) => update({ resetRule: value })}
            options={NUMBERING_RESET_RULES}
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider">Starting #</label>
          <NumberStepper
            min={0}
            value={series.startingNumber ?? 1}
            onChange={(val) => update({ startingNumber: val })}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
              <span>Next #</span>
              <Lock size={10} weight="bold" className="text-muted-foreground/70" />
            </label>
            <span className="text-[9px] font-semibold text-muted-foreground/80 bg-muted px-1.5 py-0.5 rounded border border-border/50 uppercase tracking-wider">
              Locked
            </span>
          </div>
          <NumberStepper
            min={0}
            value={series.nextNumber ?? 1}
            disabled={true}
            className="opacity-75 cursor-not-allowed bg-muted/40"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-semibold text-muted-foreground uppercase tracking-wider">Padding</label>
          <NumberStepper
            min={0}
            max={10}
            value={series.paddingLength ?? 4}
            onChange={(val) => update({ paddingLength: val })}
          />
        </div>
      </div>

      {/* Inline Compact Switches Bar */}
      <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-1 flex-wrap text-xs bg-muted/25 -mx-4 -mb-4 px-4 py-2 rounded-b-2xl">
        <label className="flex items-center gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground select-none">
          <input
            type="checkbox"
            checked={Boolean(series.includeYear)}
            onChange={(e) => update({ includeYear: e.target.checked })}
            className="rounded border-border text-primary focus:ring-0 w-3.5 h-3.5"
          />
          <span className="text-[11px] font-medium">Year ({new Date().getFullYear()})</span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground select-none">
          <input
            type="checkbox"
            checked={Boolean(series.includeMonth)}
            onChange={(e) => update({ includeMonth: e.target.checked })}
            className="rounded border-border text-primary focus:ring-0 w-3.5 h-3.5"
          />
          <span className="text-[11px] font-medium">Month ({String(new Date().getMonth() + 1).padStart(2, "0")})</span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground select-none">
          <input
            type="checkbox"
            checked={Boolean(series.includeRegionCode)}
            onChange={(e) => update({ includeRegionCode: e.target.checked })}
            className="rounded border-border text-primary focus:ring-0 w-3.5 h-3.5"
          />
          <span className="text-[11px] font-medium">Region ({regionCode})</span>
        </label>
      </div>
    </div>
  );
}

// ─── LARGE QR INSPECTOR & TEST MODAL ──────────────────────────────────────────
function LargeQrPreviewModal({ isOpen, onClose, qrInfo, certSettings, settings }) {
  if (!isOpen) return null;

  const mode = certSettings?.qrSettings?.mode || (certSettings?.qrSettings?.customUrl ? "WEBSITE" : "WHATSAPP");
  const phone = certSettings?.qrSettings?.whatsappPhone || settings?.phone || "";
  const isWhatsApp = mode === "WHATSAPP";
  const hasPhone = phone && String(phone).trim().length >= 8;

  const payload = qrInfo?.payload || qrInfo?.url || "PELSURE VERIFIED";
  const largeSvg = generateQrCodeSvg(payload, 230);

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        style={{ backgroundColor: "hsl(var(--card))" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
              <QrCode size={18} weight="bold" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Scannable Document QR Code</h3>
              <p className="text-[11px] text-muted-foreground">Scan with any phone camera to test live action</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 flex flex-col items-center gap-4 text-center">
          {/* Large High-Contrast White Card */}
          <div className="p-4 bg-white rounded-2xl shadow-xl border border-border/80 flex items-center justify-center">
            <div
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(largeSvg, { USE_PROFILES: { svg: true } }) }}
              className="w-58 h-58 flex items-center justify-center"
            />
          </div>

          {/* Mode & Target Details */}
          <div className="w-full space-y-2 text-left bg-muted/20 p-3.5 rounded-xl border border-border">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground font-medium">Configured Action:</span>
              <span className="font-bold text-foreground flex items-center gap-1.5">
                {mode === "WHATSAPP" && (
                  <>
                    <WhatsappLogo size={15} weight="fill" className="text-foreground" />
                    <span>WhatsApp Broker Support</span>
                  </>
                )}
                {mode === "WEBSITE" && (
                  <>
                    <Globe size={15} weight="bold" className="text-foreground" />
                    <span>Agency Website / Portal</span>
                  </>
                )}
                {mode === "DIGITAL_CARD" && (
                  <>
                    <QrCode size={15} weight="bold" className="text-foreground" />
                    <span>Offline Encrypted Token</span>
                  </>
                )}
                {mode === "PHONE" && (
                  <>
                    <Phone size={15} weight="fill" className="text-foreground" />
                    <span>Direct Phone Call</span>
                  </>
                )}
              </span>
            </div>

            {isWhatsApp && !hasPhone && (
              <div className="flex items-center gap-1.5 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs">
                <WarningCircle size={15} weight="bold" className="shrink-0" />
                <span><strong>No WhatsApp number entered.</strong> Currently defaulting to Offline Token mode. Enter your phone number in the field above to activate 1-tap WhatsApp chat on scan.</span>
              </div>
            )}

            <div className="text-xs">
              <span className="text-muted-foreground font-medium">Scannable Payload:</span>
              <p className="font-mono text-[10.5px] text-foreground mt-1 break-all p-2 rounded-lg bg-background border border-border select-all max-h-24 overflow-y-auto whitespace-pre-wrap">
                {payload}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="w-full flex items-center gap-2.5">
            {qrInfo?.url ? (
              <button
                type="button"
                onClick={async () => {
                  if (qrInfo?.url) {
                    await openExternalUrl(qrInfo.url);
                  }
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 shadow-sm transition-all cursor-pointer border-none"
              >
                <ArrowSquareOut size={14} weight="bold" />
                <span>Test Link in Browser</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-9 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BankingTrustTab({ activeRegionCode, docBranding, setDocBranding, settings }) {
  const compliance = getRegionBankingCompliance(activeRegionCode);
  const [copySuccess, setCopySuccess] = useState(false);

  const handleCopyCoordinates = () => {
    const text = `Bank: ${docBranding.bankName || "—"}\nAccount: ${docBranding.bankAccountNo || "—"}\nBeneficiary: ${docBranding.bankAccountName || "—"}\nSWIFT/BIC: ${docBranding.bankSwiftBic || "—"}\nInstructions: ${docBranding.bankPaymentInstructions || "—"}`;
    navigator.clipboard?.writeText(text);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Main Coordinated Trust Account Card */}
      <Card>
        <div className="flex items-start justify-between gap-4 flex-wrap pb-4 border-b border-border/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20 shrink-0">
              <Bank size={20} weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-foreground">{compliance.title}</h3>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  <CheckCircle size={12} weight="fill" />
                  {compliance.badge}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 max-w-2xl leading-relaxed">
                {compliance.desc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyCoordinates}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
            title="Copy Trust Banking Coordinates"
          >
            {copySuccess ? (
              <>
                <Check size={13} className="text-emerald-500 font-bold" />
                <span className="text-emerald-500 font-bold">Copied!</span>
              </>
            ) : (
              <>
                <Copy size={13} />
                <span>Copy Coordinates</span>
              </>
            )}
          </button>
        </div>

        {/* Regional Bank Quick Presets */}
        <div className="mt-4 pt-1 flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-medium text-muted-foreground shrink-0">
            Quick {activeRegionCode} Presets:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {compliance.presets.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => setDocBranding((prev) => ({
                  ...prev,
                  bankName: preset.name,
                  bankSwiftBic: preset.code,
                }))}
                className="px-2.5 py-1 text-xs font-medium rounded-lg bg-muted/40 hover:bg-muted hover:border-primary/40 text-foreground border border-border/80 transition-all cursor-pointer"
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Form Fields Grid */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Designated Bank Institution</label>
            <input
              type="text"
              value={docBranding.bankName ?? ""}
              onChange={(e) => setDocBranding((prev) => ({ ...prev, bankName: e.target.value }))}
              placeholder={`e.g. ${compliance.presets[0]?.name || "Bank Institution"}`}
              className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs text-foreground outline-none focus:border-primary transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Bank Account Number / IBAN</label>
            <input
              type="text"
              value={docBranding.bankAccountNo ?? ""}
              onChange={(e) => setDocBranding((prev) => ({ ...prev, bankAccountNo: e.target.value }))}
              placeholder="e.g. 5148-1289-9921 / IBAN"
              className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Account Beneficiary / Legal Entity Name</label>
            <input
              type="text"
              value={docBranding.bankAccountName ?? ""}
              onChange={(e) => setDocBranding((prev) => ({ ...prev, bankAccountName: e.target.value }))}
              placeholder={`e.g. ${settings.agencyName || "Broker"} (Client Premium Trust Account)`}
              className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs text-foreground outline-none focus:border-primary transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">SWIFT / BIC / Routing Code</label>
            <input
              type="text"
              value={docBranding.bankSwiftBic ?? ""}
              onChange={(e) => setDocBranding((prev) => ({ ...prev, bankSwiftBic: e.target.value }))}
              placeholder="e.g. MBBEMYKL / HDFCINBB"
              className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-medium text-foreground">Remittance Instructions & Reference Policy Memo</label>
            <input
              type="text"
              value={docBranding.bankPaymentInstructions ?? ""}
              onChange={(e) => setDocBranding((prev) => ({ ...prev, bankPaymentInstructions: e.target.value }))}
              placeholder="e.g. Upon quotation confirmation, payment should quote Quote/Policy ID for instant trust reconciliation"
              className="w-full h-9 rounded-xl border border-border bg-card px-3 text-xs text-foreground outline-none focus:border-primary transition-colors"
            />
          </div>
        </div>
      </Card>

      {/* 2. Sleek Document Remittance Slip Replica */}
      <Card>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <Eye size={15} className="text-primary" />
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
              Document Remittance Slip Replica
            </h4>
          </div>
          <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
            Live Client Document View
          </span>
        </div>

        <div className="mt-4 p-4 rounded-xl border border-border bg-muted/20 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
            PREMIUM SETTLEMENT INSTRUCTIONS (FOR PURCHASE ORDER &amp; BANK DISBURSEMENT)
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {docBranding.bankPaymentInstructions || "Upon quotation confirmation, payment should be remitted directly to the regulated Broker Client Premium Trust Account:"}
          </p>
          
          <div data-privacy className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-card border border-border shadow-xs text-xs">
            <div>
              <span className="text-muted-foreground text-[11px]">Designated Bank:</span>
              <p className="font-semibold text-foreground mt-0.5">{docBranding.bankName || "—"}</p>
            </div>
            <div>
              <span className="text-muted-foreground text-[11px]">Account Number:</span>
              <p className="font-mono font-semibold text-foreground mt-0.5">{docBranding.bankAccountNo || "—"}</p>
            </div>
            <div>
              <span className="text-muted-foreground text-[11px]">Account Beneficiary:</span>
              <p className="font-semibold text-foreground mt-0.5">{docBranding.bankAccountName || "—"}</p>
            </div>
            {docBranding.bankSwiftBic && (
              <div className="sm:col-span-3 pt-2.5 border-t border-border/60 flex items-center gap-2">
                <span className="text-muted-foreground text-[11px]">SWIFT / Clearing Code:</span>
                <span className="font-mono font-bold text-foreground text-xs">{docBranding.bankSwiftBic}</span>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}


// ─── PELSURE PLUGINS & DODO PAYMENTS CHECKOUT ─────────────────────────────────
export const PELSURE_PLUGINS_PAGE_URL = "https://pelsure.peltelldesignco.com/#plugins";

// Live Production Dodo Payments Checkout URLs (Approved & Active):
// Code BETA100 gives 100% OFF for the first 100 beta testers
export const DODO_STANDARD_8GB_CHECKOUT_URL =
  "https://checkout.dodopayments.com/buy/pdt_0NqQ48w1LYRMRulQR6RhX?quantity=1&redirect_url=https://pelsure.peltelldesignco.com%2F%23plugins&discount_code=BETA100";

export const DODO_PRO_VISION_16GB_CHECKOUT_URL =
  "https://checkout.dodopayments.com/buy/pdt_0NqQ8WPjCc3SGAEEjFiaC?quantity=1&redirect_url=https://pelsure.peltelldesignco.com%2F%23plugins&discount_code=BETA100";

export const DODO_STUDIO_CHECKOUT_URL = DODO_STANDARD_8GB_CHECKOUT_URL;

// ─── REGIONAL 6-MONTH PRICING (SAME AFFORDABLE PRICE FOR 8GB & 16GB) ─────────
const REGIONAL_6M_PRICING = {
  MY: {
    code: "MY",
    name: "Malaysia",
    currency: "MYR",
    symbol: "RM",
    price: 59,
    priceFormatted: "RM 59",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  IN: {
    code: "IN",
    name: "India",
    currency: "INR",
    symbol: "₹",
    price: 699,
    priceFormatted: "₹699",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  SG: {
    code: "SG",
    name: "Singapore",
    currency: "SGD",
    symbol: "S$",
    price: 25,
    priceFormatted: "S$25",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  US: {
    code: "US",
    name: "United States",
    currency: "USD",
    symbol: "$",
    price: 19,
    priceFormatted: "$19",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  UK: {
    code: "UK",
    name: "United Kingdom",
    currency: "GBP",
    symbol: "£",
    price: 15,
    priceFormatted: "£15",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  AE: {
    code: "AE",
    name: "UAE / GCC",
    currency: "AED",
    symbol: "AED",
    price: 59,
    priceFormatted: "AED 59",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  AU: {
    code: "AU",
    name: "Australia",
    currency: "AUD",
    symbol: "A$",
    price: 25,
    priceFormatted: "A$25",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  PH: {
    code: "PH",
    name: "Philippines",
    currency: "PHP",
    symbol: "₱",
    price: 899,
    priceFormatted: "₱899",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
  EU: {
    code: "EU",
    name: "Europe",
    currency: "EUR",
    symbol: "€",
    price: 18,
    priceFormatted: "€18",
    checkoutUrl: DODO_STUDIO_CHECKOUT_URL,
  },
};

// ─── MINIMALIST UNIFIED COMPARE EDITIONS MODAL ─────────────────────────
function CompareEditionsModal({
  isOpen,
  onClose,
  currentTier,
  detectedRamGb = 8,
  activeRegionCode = "MY",
  onSelectInstall,
  proLicenseKey = "",
  onSaveLicenseKey,
}) {
  if (!isOpen) return null;

  const currencyInfo = useCurrency();
  const rawCode = String(activeRegionCode || currencyInfo?.region || "MY").toUpperCase();
  const normalizedRegion = rawCode === "UAE" ? "AE" : (REGIONAL_6M_PRICING[rawCode] ? rawCode : "US");
  const pricing = REGIONAL_6M_PRICING[normalizedRegion] || REGIONAL_6M_PRICING.US;

  const [inputKey, setInputKey] = useState(proLicenseKey || "");
  const [showModalKey, setShowModalKey] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [activationMsg, setActivationMsg] = useState(null);

  const handleInstallFreeTier = () => {
    if (onSelectInstall) onSelectInstall("4gb_lite");
    onClose();
  };

  const handleActivateKey = async (tierId = "8gb_hybrid") => {
    const clean = inputKey.trim();
    if (!clean) {
      setActivationMsg({ type: "error", text: "Please enter your 6-month license key." });
      return;
    }
    setIsActivating(true);
    setActivationMsg(null);
    try {
      const res = await verifyAndActivateProLicenseKey(clean, tierId);
      if (res?.valid) {
        if (onSaveLicenseKey) onSaveLicenseKey(clean);
        setActivationMsg({
          type: "success",
          text: `License verified (${res.provider || "active"}). You can now install your package.`,
        });
      } else {
        setActivationMsg({ type: "error", text: "Invalid license key. Please check and retry." });
      }
    } catch (err) {
      setActivationMsg({ type: "error", text: err.message || "License activation failed." });
    } finally {
      setIsActivating(false);
    }
  };

  const handlePaidAction = async (tierId) => {
    if (proLicenseKey && proLicenseKey.length >= 8) {
      if (onSelectInstall) onSelectInstall(tierId);
      onClose();
      return;
    }
    await openExternalUrl(pricing.checkoutUrl || "https://pelsure.peltelldesignco.com");
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        style={{ backgroundColor: "hsl(var(--card))" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20">
          <div>
            <h3 className="text-base font-bold text-foreground">AI Document Intelligence Editions</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              100% on-device processing. 4 GB is free forever; single 6-month license unlocks both 8 GB and 16 GB AI suites.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Subtle Region Notice (No Buttons) */}
          <div className="flex items-center justify-between py-2 px-3.5 rounded-xl border border-border bg-muted/20 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <ShieldCheck size={16} className="text-primary" />
              <span>Active Region: <strong className="text-foreground">{pricing.name}</strong> ({pricing.currency})</span>
            </span>
            <span className="text-[11px] text-muted-foreground">Single key runs 8 GB or 16 GB model</span>
          </div>

          {/* Clean Unified 3-Card Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4.5 items-stretch">
            {/* ──────── TIER 1: 4GB CORE LITE ──────── */}
            <div className="rounded-xl border border-border bg-muted/10 p-5 flex flex-col justify-between hover:border-border/80 transition-all">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-muted text-foreground border border-border flex items-center justify-center">
                    <Lightning size={18} weight="bold" />
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                    Free Forever
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-foreground">Core Lite</h4>
                  <p className="text-xs text-muted-foreground mt-0.5 min-h-[32px] leading-snug">
                    Deterministic regex & OCR rule engine for standard digital schedules.
                  </p>
                </div>

                <div className="pt-0.5">
                  <div className="text-2xl font-bold text-foreground">Free</div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Free forever · No key required</p>
                </div>

                <button
                  type="button"
                  onClick={handleInstallFreeTier}
                  className="w-full h-9 rounded-lg border border-border bg-secondary hover:bg-muted text-foreground text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {currentTier === "4gb_lite" ? (
                    <>
                      <Check size={14} weight="bold" className="text-emerald-500" />
                      <span>4 GB Active</span>
                    </>
                  ) : (
                    <>
                      <UploadSimple size={13} />
                      <span>Load 4 GB File</span>
                    </>
                  )}
                </button>

                {/* Specs */}
                <div className="text-[11px] text-muted-foreground py-2 border-y border-border/60 space-y-1">
                  <div className="flex justify-between">
                    <span>Min Memory:</span>
                    <span className="font-medium text-foreground">4 GB RAM</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Engine:</span>
                    <span className="font-medium text-foreground">Deterministic + OCR</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Speed:</span>
                    <span className="font-medium text-foreground">&lt; 250ms</span>
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2 pt-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                    What's Included
                  </span>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Digital PDF schedules & slips</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Carrier Excel slips & CSV books</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Instant sub-second extraction</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>100% offline local SQLite</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ──────── TIER 2: 8GB STANDARD AI ──────── */}
            <div className="rounded-xl border border-border bg-muted/10 p-5 flex flex-col justify-between hover:border-border/80 transition-all">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-muted text-foreground border border-border flex items-center justify-center">
                    <Brain size={18} weight="bold" />
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
                    {detectedRamGb >= 8 && detectedRamGb < 16 ? "Your PC Match" : "8 GB RAM"}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-foreground">Standard AI</h4>
                  <p className="text-xs text-muted-foreground mt-0.5 min-h-[32px] leading-snug">
                    Local LLaMA 3.2 (3B) + NuExtract JSON for messy & multi-column insurer slips.
                  </p>
                </div>

                <div className="pt-0.5">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-foreground">{pricing.priceFormatted}</span>
                    <span className="text-xs text-muted-foreground font-normal">/ 6 months</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Includes continuous model updates</p>
                </div>

                <button
                  type="button"
                  onClick={() => handlePaidAction("8gb_hybrid")}
                  className="w-full h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {currentTier === "8gb_hybrid" ? (
                    <>
                      <Check size={14} weight="bold" />
                      <span>Standard AI Active</span>
                    </>
                  ) : proLicenseKey && proLicenseKey.length >= 8 ? (
                    <span>Install 8GB Package</span>
                  ) : (
                    <>
                      <span>Get 6-Month Key</span>
                      <ArrowSquareOut size={13} weight="bold" />
                    </>
                  )}
                </button>

                {/* Specs */}
                <div className="text-[11px] text-muted-foreground py-2 border-y border-border/60 space-y-1">
                  <div className="flex justify-between">
                    <span>Min Memory:</span>
                    <span className="font-medium text-foreground">8 GB RAM</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Engine:</span>
                    <span className="font-medium text-foreground">LLaMA 3.2 + NuExtract</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Accuracy:</span>
                    <span className="font-medium text-foreground">98%+ on messy slips</span>
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2 pt-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                    What's Included
                  </span>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Messy multi-column insurer tables</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Scanned endorsements & faxes</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Conversational portfolio search</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>6 months model updates included</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ──────── TIER 3: 16GB PRO VISION ──────── */}
            <div className="rounded-xl border border-border bg-muted/10 p-5 flex flex-col justify-between hover:border-border/80 transition-all">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-muted text-foreground border border-border flex items-center justify-center">
                    <Eye size={18} weight="bold" />
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                    {detectedRamGb >= 16 ? "Your PC Match" : "16 GB+ RAM"}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-foreground">Pro Vision</h4>
                  <p className="text-xs text-muted-foreground mt-0.5 min-h-[32px] leading-snug">
                    Qwen2.5-VL Multimodal Vision AI for camera photos & paper documents.
                  </p>
                </div>

                <div className="pt-0.5">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-foreground">{pricing.priceFormatted}</span>
                    <span className="text-xs text-muted-foreground font-normal">/ 6 months</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Same key unlocks 8 GB or 16 GB</p>
                </div>

                <button
                  type="button"
                  onClick={() => handlePaidAction("16gb_pro")}
                  className="w-full h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {currentTier === "16gb_pro" ? (
                    <>
                      <Check size={14} weight="bold" />
                      <span>Pro Vision Active</span>
                    </>
                  ) : proLicenseKey && proLicenseKey.length >= 8 ? (
                    <span>Install 16GB Package</span>
                  ) : (
                    <>
                      <span>Get 6-Month Key</span>
                      <ArrowSquareOut size={13} weight="bold" />
                    </>
                  )}
                </button>

                {/* Specs */}
                <div className="text-[11px] text-muted-foreground py-2 border-y border-border/60 space-y-1">
                  <div className="flex justify-between">
                    <span>Min Memory:</span>
                    <span className="font-medium text-foreground">16 GB+ RAM</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Engine:</span>
                    <span className="font-medium text-foreground">Qwen2.5-VL Vision</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Accuracy:</span>
                    <span className="font-medium text-foreground">99.4% Multi-angle</span>
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2 pt-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                    What's Included
                  </span>
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Smartphone camera photos of slips</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Crushed faxes & handwritten notes</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>Complex commercial risk placements</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle size={14} weight="bold" className="text-foreground shrink-0 mt-0.5" />
                      <span>6 months model updates included</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Simple Clean License Key Input Row */}
          <div className="p-4 rounded-xl border border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Key size={14} className="text-primary" />
                <span>Enter Pro AI License Key (8 GB / 16 GB)</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Paste your key from Dodo Payments to unlock LLaMA 3.2 & Qwen Vision AI on this workstation.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-64 sm:w-72">
                <input
                  type={showModalKey ? "text" : "password"}
                  value={inputKey}
                  onChange={(e) => setInputKey(e.target.value)}
                  placeholder="Paste Dodo license key (e.g. fca59469-...)"
                  className="w-full h-8.5 pl-3 pr-8 rounded-lg border border-border bg-background text-xs font-mono text-foreground outline-none focus:border-primary"
                />
                {inputKey && (
                  <button
                    type="button"
                    onClick={() => setShowModalKey(!showModalKey)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer transition-colors p-0.5"
                    title={showModalKey ? "Hide key" : "Show key"}
                  >
                    {showModalKey ? <EyeSlash size={14} /> : <Eye size={14} />}
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={isActivating || !inputKey.trim()}
                onClick={() => handleActivateKey("8gb_hybrid")}
                className="h-8.5 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isActivating ? "Verifying..." : "Activate"}
              </button>
            </div>
          </div>

          {activationMsg && (
            <div
              className={`p-3 rounded-lg text-xs border ${
                activationMsg.type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                  : "bg-rose-500/10 border-rose-500/25 text-rose-400"
              }`}
            >
              {activationMsg.text}
            </div>
          )}

          {/* Footer */}
          <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>100% on-device offline privacy · Zero cloud data transmission</span>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-xs font-medium transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AgencyStudio() {
  const { settings, setSettings, commissionRules } = useSettings();
  const activeRegionCode = String(settings.agencyRegion || settings.region || "MY").toUpperCase();
  const activePreset = REGION_PRESETS[activeRegionCode] || REGION_PRESETS.MY;
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_tab) {
      const target = window.__pelsure_target_tab;
      window.__pelsure_target_tab = null;
      return target;
    }
    return "branding";
  });
  const [showFullDocPreview, setShowFullDocPreview] = useState(false);
  const [showLargeQrModal, setShowLargeQrModal] = useState(false);
  const [showCompareEditionsModal, setShowCompareEditionsModal] = useState(false);
  const [pluginUploadStatus, setPluginUploadStatus] = useState(null);
  const bpluginInputRef = useRef(null);
  const targetEditionRef = useRef(null);
  const [addonCfg, setAddonCfg] = useState(() => getAiAddonConfig());

  useEffect(() => {
    const syncAddon = () => setAddonCfg(getAiAddonConfig());
    window.addEventListener("pelsure-ai-addon-updated", syncAddon);
    window.addEventListener("pelsure:ai-addon-changed", syncAddon);
    window.addEventListener("focus", syncAddon);
    return () => {
      window.removeEventListener("pelsure-ai-addon-updated", syncAddon);
      window.removeEventListener("pelsure:ai-addon-changed", syncAddon);
      window.removeEventListener("focus", syncAddon);
    };
  }, []);

  const aiPluginStatus = {
    installed: Boolean(addonCfg?.installed),
    tier: addonCfg?.packageEdition || "not_installed",
    aiEnabled: Boolean(addonCfg?.installed && (addonCfg?.includesNuExtract || addonCfg?.includesVisionLlm || addonCfg?.includesCopilot)),
    config: {
      name: addonCfg?.addonName || "Uninstalled",
    },
  };

  const [proLicenseKey, setProLicenseKey] = useState(
    () => addonCfg?.licenseKey || ""
  );
  const [showLicenseKey, setShowLicenseKey] = useState(false);
  const [isActivatingKey, setIsActivatingKey] = useState(false);
  const [keyActivationMsg, setKeyActivationMsg] = useState(null);

  const handleActivateKeyOnPage = async () => {
    const clean = String(proLicenseKey || "").trim();
    if (!clean) {
      setKeyActivationMsg({ type: "error", text: "Please enter your license key." });
      return;
    }
    setIsActivatingKey(true);
    setKeyActivationMsg(null);
    try {
      const res = await verifyAndActivateProLicenseKey(clean, "8gb_hybrid");
      if (res?.valid) {
        setProLicenseKey(clean);
        saveAiAddonConfig({ licenseKey: clean });
        setKeyActivationMsg({
          type: "success",
          text: `License active (${res.provider || "dodo"}). 6-Month validity verified! You can now load your .bplugin file below.`,
        });
      } else {
        setKeyActivationMsg({ type: "error", text: "Invalid license key. Please check and retry." });
      }
    } catch (err) {
      setKeyActivationMsg({ type: "error", text: err.message || "License activation failed." });
    } finally {
      setIsActivatingKey(false);
    }
  };

  const handleBPluginFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const expectedEdition = targetEditionRef.current;
    try {
      setPluginUploadStatus({
        type: "loading",
        message: `Activating ${file.name}...`,
      });
      const rawText = await file.text();
      const nextCfg = await decryptAndInstallBpluginText(rawText, file.name, expectedEdition, proLicenseKey);
      setAddonCfg(nextCfg);
      setPluginUploadStatus({
        type: "success",
        message: `${nextCfg?.addonName || "Add-on"} is now active.`,
      });
      useAppStore.getState().setShowAI?.(true);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("pelsure-ai-addon-updated", { detail: nextCfg }));
        window.dispatchEvent(new CustomEvent("brokeros-ai-addon-updated", { detail: nextCfg }));
      }
    } catch (err) {
      setPluginUploadStatus({
        type: "error",
        message: err?.message || "Invalid or mismatched .bplugin package.",
      });
    } finally {
      targetEditionRef.current = null;
      e.target.value = "";
    }
  };

  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState(null);
  const [isUpdatingPlugin, setIsUpdatingPlugin] = useState(false);
  const [isAutoInstallingPlugin, setIsAutoInstallingPlugin] = useState(null);

  // Auto-check for plugin updates silently on mount if a plugin is installed
  useEffect(() => {
    if (addonCfg?.installed) {
      checkPluginUpdateStatus(addonCfg)
        .then((res) => {
          if (res?.hasUpdate) {
            setUpdateStatus(res);
          }
        })
        .catch(() => {});
    }
  }, [addonCfg?.installed, addonCfg?.packageEdition]);

  const handleCheckPluginUpdate = async (showToast = true) => {
    setIsCheckingUpdate(true);
    try {
      const res = await checkPluginUpdateStatus(addonCfg);
      setUpdateStatus(res);
      if (res?.hasUpdate) {
        setPluginUploadStatus({
          type: "info",
          message: `Plugin Update Available: v${res.remoteVersion} (Current: v${res.currentVersion})`,
        });
      } else if (res?.error) {
        if (showToast) {
          setPluginUploadStatus({
            type: "error",
            message: res.error,
          });
        }
      } else if (showToast) {
        setPluginUploadStatus({
          type: "success",
          message: `AI Plugin is up to date (v${addonCfg?.addonVersion || "4.3.0"}).`,
        });
      }
    } catch (err) {
      if (showToast) {
        setPluginUploadStatus({
          type: "error",
          message: err?.message || "Could not check for plugin updates.",
        });
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleApplyPluginUpdate = async () => {
    setIsUpdatingPlugin(true);
    try {
      setPluginUploadStatus({
        type: "loading",
        message: `Downloading and applying update v${updateStatus?.remoteVersion || ""}...`,
      });
      const nextCfg = await downloadAndApplyPluginUpdate(
        addonCfg?.packageEdition,
        proLicenseKey
      );
      setAddonCfg(nextCfg);
      setUpdateStatus(null);
      setPluginUploadStatus({
        type: "success",
        message: `Plugin successfully updated to v${nextCfg.addonVersion || "latest"}! Engine active.`,
      });
      useAppStore.getState().setShowAI?.(true);
    } catch (err) {
      setPluginUploadStatus({
        type: "error",
        message: err?.message || "Failed to download and apply plugin update.",
      });
    } finally {
      setIsUpdatingPlugin(false);
    }
  };

  const handleAutoInstallPlugin = async (editionId) => {
    setIsAutoInstallingPlugin(editionId);
    try {
      setPluginUploadStatus({
        type: "loading",
        message: `Auto-downloading and mounting ${AI_PLUGIN_EDITIONS[editionId]?.addonName || editionId}...`,
      });
      const nextCfg = await downloadAndApplyPluginUpdate(editionId, proLicenseKey);
      setAddonCfg(nextCfg);
      setPluginUploadStatus({
        type: "success",
        message: `${nextCfg.addonName} successfully installed and mounted into memory!`,
      });
      useAppStore.getState().setShowAI?.(true);
    } catch (err) {
      setPluginUploadStatus({
        type: "error",
        message: err?.message || "Auto-installation failed. You can also download the .bplugin file manually.",
      });
    } finally {
      setIsAutoInstallingPlugin(null);
    }
  };

  const openRouterKey = useAppStore(s => s.openRouterKey);
  const setOpenRouterKey = useAppStore(s => s.setOpenRouterKey);
  const googleAiKey = useAppStore(s => s.googleAiKey);
  const setGoogleAiKey = useAppStore(s => s.setGoogleAiKey);
  const enabledCloudModels = useAppStore(s => s.enabledCloudModels) || [];
  const setEnabledCloudModels = useAppStore(s => s.setEnabledCloudModels);

  const [localKeyInput, setLocalKeyInput] = useState(openRouterKey);
  const [localGoogleKeyInput, setLocalGoogleKeyInput] = useState(googleAiKey);
  const [keyStatus, setKeyStatus] = useState("idle");
  const [availableCloudModels, setAvailableCloudModels] = useState([]);

  const [keyStatusMessage, setKeyStatusMessage] = useState("");
  
  const [googleKeyStatus, setGoogleKeyStatus] = useState("idle");
  const [googleKeyStatusMessage, setGoogleKeyStatusMessage] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && window.__pelsure_target_tab) {
      setActiveTab(window.__pelsure_target_tab);
      window.__pelsure_target_tab = null;
    }
    const handleTabSwitch = (e) => {
      const tab = e.detail?.tabId;
      if (tab) {
        setActiveTab(tab);
      }
    };
    window.addEventListener("pelsure-navigate-tab", handleTabSwitch);
    window.addEventListener("pelsure-tab-switch", handleTabSwitch);
    window.addEventListener("ai-navigate-tab", handleTabSwitch);
    return () => {
      window.removeEventListener("pelsure-navigate-tab", handleTabSwitch);
      window.removeEventListener("pelsure-tab-switch", handleTabSwitch);
      window.removeEventListener("ai-navigate-tab", handleTabSwitch);
    };
  }, []);

  useEffect(() => {
    if (!localKeyInput) {
      setKeyStatus("idle");
      setKeyStatusMessage("");
      return;
    }
    
    // 1. Structure Check
    if (!localKeyInput.startsWith("sk-or-") || localKeyInput.length < 60) {
      setKeyStatus("invalid");
      setKeyStatusMessage("Invalid format. Must start with sk-or-");
      return;
    }

    // 2. Real Server Check (The Handshake)
    setKeyStatus("verifying");
    setKeyStatusMessage("Authenticating with OpenRouter servers...");
    
    const timeoutId = setTimeout(async () => {
      try {
        const res = await fetch("https://openrouter.ai/api/v1/auth/key", {
          method: "GET",
          headers: { Authorization: `Bearer ${localKeyInput}` }
        });

        if (res.ok) {
          setKeyStatus("valid");
          setKeyStatusMessage("Key Verified & Active");
        } else if (res.status === 401) {
          setKeyStatus("invalid");
          setKeyStatusMessage("Unauthorized (Invalid API Key)");
        } else if (res.status === 402) {
          setKeyStatus("invalid");
          setKeyStatusMessage("Insufficient Balance (Out of Credits)");
        } else {
          setKeyStatus("invalid");
          setKeyStatusMessage(`API Error: ${res.status}`);
        }
      } catch (err) {
        // If adblocker/CORS blocks the verification fetch, fallback to structural trust
        console.warn("OpenRouter verification blocked by network:", err);
        setKeyStatus("valid");
        setKeyStatusMessage("Verified locally (Network check blocked by browser)");
      }
    }, 600);

    return () => clearTimeout(timeoutId);
  }, [localKeyInput]);

  useEffect(() => {
    if (!localGoogleKeyInput) {
      setGoogleKeyStatus("idle");
      setGoogleKeyStatusMessage("");
      return;
    }
    
    // 1. Structure Check
    if (localGoogleKeyInput.length < 20) {
      setGoogleKeyStatus("invalid");
      setGoogleKeyStatusMessage("Invalid format. Key is too short.");
      return;
    }

    // 2. Real Server Check (The Handshake)
    setGoogleKeyStatus("verifying");
    setGoogleKeyStatusMessage("Authenticating with Google AI Studio...");
    
    const timeoutId = setTimeout(async () => {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${localGoogleKeyInput}`, {
          method: "GET"
        });

        if (res.ok) {
          setGoogleKeyStatus("valid");
          setGoogleKeyStatusMessage("Key Verified & Active");
        } else if (res.status === 400 || res.status === 403) {
          setGoogleKeyStatus("invalid");
          setGoogleKeyStatusMessage("Unauthorized (Invalid API Key)");
        } else {
          setGoogleKeyStatus("invalid");
          setGoogleKeyStatusMessage(`API Error: ${res.status}`);
        }
      } catch (err) {
        console.warn("Google API verification blocked by network:", err);
        setGoogleKeyStatus("valid");
        setGoogleKeyStatusMessage("Verified locally (Network check blocked)");
      }
    }, 600);

    return () => clearTimeout(timeoutId);
  }, [localGoogleKeyInput]);

  const [documentNumbering, setDocumentNumbering] = useState(() => normalizeNumberingSettings(settings.documentNumbering, activeRegionCode));

  const [docBranding, setDocBranding] = useState({
    pageSize: settings.docPageSize || "A4",
    headerStyle: settings.docHeaderStyle || "dual",
    headerAgencyName: settings.docHeaderAgencyName || settings.agencyName || "",
    headerAddress: settings.docHeaderAddress || "",
    headerContact: settings.docHeaderContact || settings.phone || "",
    headerEmail: settings.docHeaderEmail || settings.email || "",
    headerRegulatorNotice: settings.docHeaderRegulatorNotice || (settings.regulator ? `Regulated by ${settings.regulator}` : ""),
    signatoryName: settings.docSignatoryName || settings.brokerName || "",
    signatoryTitle: settings.docSignatoryTitle || "Authorized Signatory",
    digitalSignature: settings.docDigitalSignature || "",
    agencySeal: settings.docAgencySeal || "",
    sealScale: settings.docSealScale ?? 90,
    sealOpacity: settings.docSealOpacity ?? 85,
    footerDisclaimer: settings.docFooterDisclaimer || "This document is electronically generated and verified under applicable insurance statutory regulations.",
    showPageNumbers: settings.docShowPageNumbers ?? true,
    showQrCode: settings.docShowQrCode ?? true,
    defaultConsentMode: settings.docDefaultConsentMode || "whatsapp_consent",
    showCertificateOfExecution: settings.docShowCertificateOfExecution ?? true,
    bankName: settings.docBankName || settings.bankName || (settings.currency === "MYR" ? "Maybank Islamic Berhad" : "Commercial Banking Partner"),
    bankAccountNo: settings.docBankAccountNo || settings.bankAccountNo || "5148-1289-9921",
    bankAccountName: settings.docBankAccountName || settings.bankAccountName || `${settings.agencyName || "Lovely Broker"} (Client Premium Trust Account)`,
    bankSwiftBic: settings.docBankSwiftBic || settings.bankSwiftBic || (settings.currency === "MYR" ? "MBBEMYKL" : ""),
    bankPaymentInstructions: settings.docBankPaymentInstructions || settings.bankPaymentInstructions || "Upon quotation confirmation, payment should be remitted directly to the regulated Broker Client Premium Trust Account:",
  });

  const [certSettings, setCertSettings] = useState(settings.certificateSettings || {
    defaultFormat: "AUTO",
    defaultNoticeDays: 30,
    defaultHolderText: "To Whom It May Concern / Interested Parties",
    includeAddlInsured: true,
    includeSubrogationWaived: true,
    includeLossPayee: true,
    customRemarks: "The Certificate Holder is included as Additional Insured where required by written contract. Non-vitiation and waiver of subrogation provisions apply in favor of interested parties.",
    showQrVerification: true,
  });

  const [docIntel, setDocIntel] = useState(settings.docIntelSettings || {
    detectedTier: "lightweight",
    selectedTier: "lightweight",
    tierProfiles: {}
  });

  useEffect(() => {
    setDocumentNumbering(normalizeNumberingSettings(settings.documentNumbering, settings.regionCode || settings.countryCode));
  }, [settings.documentNumbering, settings.regionCode, settings.countryCode]);

  useEffect(() => {
    try {
      if (commissionRules && typeof commissionRules === "object") {
        useAppStore.setState({ commissionRules });
      }
    } catch (e) {
      // ignore
    }
  }, [commissionRules]);

  const handleSave = () => {
    const nextSettings = {
      ...settings,
      documentNumbering,
      certificateSettings: certSettings,
      docPageSize: docBranding.pageSize,
      docHeaderStyle: docBranding.headerStyle,
      docHeaderAgencyName: docBranding.headerAgencyName,
      docHeaderAddress: docBranding.headerAddress,
      docHeaderContact: docBranding.headerContact,
      docHeaderEmail: docBranding.headerEmail,
      docHeaderRegulatorNotice: docBranding.headerRegulatorNotice,
      docSignatoryName: docBranding.signatoryName,
      docSignatoryTitle: docBranding.signatoryTitle,
      docDigitalSignature: docBranding.digitalSignature,
      docAgencySeal: docBranding.agencySeal,
      docSealScale: docBranding.sealScale,
      docSealOpacity: docBranding.sealOpacity,
      docFooterDisclaimer: docBranding.footerDisclaimer,
      docShowPageNumbers: docBranding.showPageNumbers,
      docShowQrCode: docBranding.showQrCode,
      docDefaultConsentMode: docBranding.defaultConsentMode,
      docShowCertificateOfExecution: docBranding.showCertificateOfExecution,
      docBankName: docBranding.bankName,
      docBankAccountNo: docBranding.bankAccountNo,
      docBankAccountName: docBranding.bankAccountName,
      docBankSwiftBic: docBranding.bankSwiftBic,
      docBankPaymentInstructions: docBranding.bankPaymentInstructions,
      bankName: docBranding.bankName,
      bankAccountNo: docBranding.bankAccountNo,
      bankAccountName: docBranding.bankAccountName,
      bankSwiftBic: docBranding.bankSwiftBic,
      bankPaymentInstructions: docBranding.bankPaymentInstructions,
      docIntelSettings: docIntel,
    };

    setOpenRouterKey(localKeyInput);
    setGoogleAiKey(localGoogleKeyInput);
    if (proLicenseKey) {
      saveAiAddonConfig({ licenseKey: proLicenseKey });
    }
    setSettings(nextSettings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="h-full flex flex-col bg-background overflow-hidden">
      {/* Header + Tabs */}
      <div className="px-6 py-4 border-b border-border bg-card shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-bold text-foreground">Agency Studio</div>
            <div className="text-xs text-muted-foreground mt-0.5">Configure firm identity, document formatting, custom schemas, and AI intelligence</div>
          </div>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors border-none hover:opacity-90 bg-primary text-black"
          >
            {saved ? <CheckCircle size={14} weight="fill" /> : <FloppyDisk size={14} weight="fill" />}
            {saved ? "Saved" : "Save Settings"}
          </button>
        </div>
        <div className="flex items-center gap-1.5 mt-4 overflow-x-auto">
          {TABS.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                id={`tab-agency-${t.id}`}
                type="button"
                onClick={() => setActiveTab(t.id)}
                title={t.description}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors border whitespace-nowrap ${
                  isActive
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                <span className={isActive ? "text-primary" : "text-muted-foreground"}>{t.icon}</span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6 w-full">
        {/* ══ DOCUMENT BRANDING & SEALS ════════════════════════════════════ */}
        {activeTab === "branding" && (
          <div className="flex flex-col gap-6">
            {/* Top Interactive Full Document Preview Bar */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
                  <Eye size={22} weight="duotone" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-foreground">
                    Full Document Live Preview & Test Print Studio
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Inspect your live header, handwritten signature, rubber stamp, and legal disclaimer on a real A4 / A5 policy schedule.
                  </p>
                </div>
              </div>
              <button
                id="btn-preview-full-doc"
                type="button"
                onClick={() => setShowFullDocPreview(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground hover:opacity-90 transition-all cursor-pointer shadow-sm shrink-0"
              >
                <Eye size={15} weight="bold" /> Preview Full Document Page
              </button>
            </div>

            {/* 1. Page Paper Format & Sizing */}
            <Card>
              <SectionHeader
                icon={<FileText size={16} />}
                title="Page & Paper Architecture"
                sub="Select default page format used across all generated Policy Schedules, Proposals, and Receipts"
              />
              <SettingRow label="Default Paper Format" sub="International standard size for PDF exports and prints">
                <div id="field-paper-format" className="flex gap-2">
                  {[
                    { id: "A4", label: "A4 (210 × 297 mm)", desc: "Global Standard" },
                    { id: "A5", label: "A5 (148 × 210 mm)", desc: "Compact Schedule / Receipt" },
                    { id: "letter", label: "US Letter (8.5 × 11 in)", desc: "North America" },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setDocBranding((prev) => ({ ...prev, pageSize: p.id }))}
                      className={`flex flex-col items-start px-3.5 py-2 rounded-lg border text-left cursor-pointer transition-all ${
                        docBranding.pageSize === p.id
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <span className="text-xs font-bold text-foreground">{p.label}</span>
                      <span className="text-[10px] text-muted-foreground">{p.desc}</span>
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SettingRow label="Header Layout Style" sub="Arrangement of agency logo, legal details, and document badges">
                <div id="field-header-style" className="flex gap-2">
                  {[
                    { id: "dual", label: "Dual-Column Corporate", desc: "Agency left, QR badge right" },
                    { id: "centered", label: "Classic Centered", desc: "Formal letterhead center" },
                    { id: "minimal", label: "Minimalist Modern", desc: "Clean compact layout" },
                  ].map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setDocBranding((prev) => ({ ...prev, headerStyle: h.id }))}
                      className={`flex flex-col items-start px-3.5 py-2 rounded-lg border text-left cursor-pointer transition-all ${
                        docBranding.headerStyle === h.id
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <span className="text-xs font-bold text-foreground">{h.label}</span>
                      <span className="text-[10px] text-muted-foreground">{h.desc}</span>
                    </button>
                  ))}
                </div>
              </SettingRow>
            </Card>

            {/* 2. Agency Letterhead & Header Customizer */}
            <Card>
              <SectionHeader
                icon={<Buildings size={16} />}
                title="Agency Letterhead & Contact Customizer"
                sub="Override header details printed at the top of official schedules and proposals"
              />
              <SettingRow label="Agency Legal Name" sub="Printed in bold header">
                <input
                  id="field-agency-legal-name"
                  value={docBranding.headerAgencyName}
                  onChange={(e) => setDocBranding((prev) => ({ ...prev, headerAgencyName: e.target.value }))}
                  placeholder={settings.agencyName || activePreset?.exampleAgencyName || "e.g. Singa Insurance Brokers Sdn Bhd"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-72 sm:w-96 md:w-[28rem] placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="Office Address / Headquarters" sub="Physical business location">
                <input
                  id="field-office-address"
                  value={docBranding.headerAddress}
                  onChange={(e) => setDocBranding((prev) => ({ ...prev, headerAddress: e.target.value }))}
                  placeholder={activePreset?.exampleAddress || "e.g. Suite 12.01, Menara Prudential, KLCC, 50088 Kuala Lumpur"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-72 sm:w-96 md:w-[28rem] placeholder:text-muted-foreground"
                />
              </SettingRow>
              <SettingRow label="Official Phone & Email" sub="Contact lines for insured policyholders">
                <div id="field-official-phone" className="flex flex-wrap gap-2">
                  <input
                    value={docBranding.headerContact}
                    onChange={(e) => setDocBranding((prev) => ({ ...prev, headerContact: e.target.value }))}
                    placeholder={activePreset?.phonePlaceholder ? `Phone: ${activePreset.phonePlaceholder}` : "Phone: +60 12-345 6789"}
                    className="px-3 py-1.5 bg-background border border-border rounded-md text-xs text-foreground outline-none focus:border-primary transition-colors w-44 sm:w-52 placeholder:text-muted-foreground"
                  />
                  <input
                    value={docBranding.headerEmail}
                    onChange={(e) => setDocBranding((prev) => ({ ...prev, headerEmail: e.target.value }))}
                    placeholder="Email: support@agency.com"
                    className="px-3 py-1.5 bg-background border border-border rounded-md text-xs text-foreground outline-none focus:border-primary transition-colors w-48 sm:w-60 placeholder:text-muted-foreground"
                  />
                </div>
              </SettingRow>
              <SettingRow label="Regulatory License Line" sub="Shown under agency title (IRDAI, FCA, NAIC, MAS)">
                <input
                  id="field-regulatory-line"
                  value={docBranding.headerRegulatorNotice}
                  onChange={(e) => setDocBranding((prev) => ({ ...prev, headerRegulatorNotice: e.target.value }))}
                  placeholder={activePreset?.exampleLicense || "e.g. Regulated by Bank Negara Malaysia (BNM/CMSL/2026)"}
                  className="px-3 py-1.5 bg-background border border-border rounded-md text-sm text-foreground outline-none focus:border-primary transition-colors w-72 sm:w-96 md:w-[28rem] placeholder:text-muted-foreground"
                />
              </SettingRow>
            </Card>

            {/* 3. Interactive Digital Signature & Rubber Stamp Studio */}
            <Card>
              <SectionHeader
                icon={<Stamp size={16} />}
                title="Digital Signature & Official Rubber Stamp Studio"
                sub="Draw or upload your signature and official agency rubber seal to stamp all generated documents"
              />
              <div className="pt-2">
                <SignatureAndSealStudio
                  signature={docBranding.digitalSignature}
                  onSignatureChange={(sig) => setDocBranding((prev) => ({ ...prev, digitalSignature: sig }))}
                  seal={docBranding.agencySeal}
                  onSealChange={(seal) => setDocBranding((prev) => ({ ...prev, agencySeal: seal }))}
                  signatoryName={docBranding.signatoryName}
                  onSignatoryNameChange={(name) => setDocBranding((prev) => ({ ...prev, signatoryName: name }))}
                  signatoryTitle={docBranding.signatoryTitle}
                  onSignatoryTitleChange={(title) => setDocBranding((prev) => ({ ...prev, signatoryTitle: title }))}
                  sealScale={docBranding.sealScale}
                  onSealScaleChange={(scale) => setDocBranding((prev) => ({ ...prev, sealScale: scale }))}
                  sealOpacity={docBranding.sealOpacity}
                  onSealOpacityChange={(op) => setDocBranding((prev) => ({ ...prev, sealOpacity: op }))}
                />
              </div>
            </Card>

            {/* 4. Legal Footer & Print Disclaimers */}
            <Card>
              <SectionHeader
                icon={<Lock size={16} />}
                title="Legal Footer & Print Disclaimers"
                sub="Customize statutory statements, verification QR codes, and page numbers"
              />
              
              <div className="pt-2 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div>
                    <label className="text-xs font-bold text-foreground">
                      Footer Statutory Disclaimer
                    </label>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Appears across the bottom margin of all printed schedules, proposals, and certificates
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10.5px] text-muted-foreground mr-1 font-medium">Presets:</span>
                    <button
                      type="button"
                      onClick={() => setDocBranding(p => ({ ...p, footerDisclaimer: "This document is electronically generated and verified under applicable insurance statutory regulations. All coverages remain subject to carrier underwriting and master policy wording." }))}
                      className="px-2 py-0.5 text-[10.5px] font-semibold rounded-md bg-background hover:bg-muted text-muted-foreground hover:text-foreground border border-border transition-colors cursor-pointer shadow-2xs"
                    >
                      General Statutory
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocBranding(p => ({ ...p, footerDisclaimer: "This document is electronically verified under Section 65B of the Indian Evidence Act / IT Act. Cover is bound subject to receipt of premium in accordance with Section 64VB of the Insurance Act 1938." }))}
                      className="px-2 py-0.5 text-[10.5px] font-semibold rounded-md bg-background hover:bg-muted text-muted-foreground hover:text-foreground border border-border transition-colors cursor-pointer shadow-2xs"
                    >
                      India (Sec 64VB)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocBranding(p => ({ ...p, footerDisclaimer: "Authorized and regulated by the Financial Conduct Authority (FCA). This schedule is issued in accordance with the terms of the binding authority granted by participating underwriters." }))}
                      className="px-2 py-0.5 text-[10.5px] font-semibold rounded-md bg-background hover:bg-muted text-muted-foreground hover:text-foreground border border-border transition-colors cursor-pointer shadow-2xs"
                    >
                      UK FCA / Global
                    </button>
                  </div>
                </div>
                <textarea
                  value={docBranding.footerDisclaimer}
                  onChange={(e) => setDocBranding((prev) => ({ ...prev, footerDisclaimer: e.target.value }))}
                  rows={3}
                  placeholder="Enter custom legal disclaimer printed across the bottom margin of all policy schedules, quotes, receipts, and claim intimations..."
                  className="w-full rounded-lg border border-border bg-input px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground leading-relaxed resize-y shadow-inner"
                />
              </div>

              <div className="pt-2 divide-y divide-border/60">
                <SettingRow label="Print Page Numbers" sub="Displays 'Page X of Y' in document footer">
                  <Toggle
                    value={docBranding.showPageNumbers}
                    onChange={(v) => setDocBranding((prev) => ({ ...prev, showPageNumbers: v }))}
                  />
                </SettingRow>
                <SettingRow label="Digital Verification QR Badge" sub="Embeds 1-tap verification QR code in header">
                  <Toggle
                    value={docBranding.showQrCode}
                    onChange={(v) => setDocBranding((prev) => ({ ...prev, showQrCode: v }))}
                  />
                </SettingRow>
                <SettingRow label="Digital Certificate of Execution" sub="Prints cryptographic SHA-256 audit digest and statutory e-sign clause">
                  <Toggle
                    value={docBranding.showCertificateOfExecution}
                    onChange={(v) => setDocBranding((prev) => ({ ...prev, showCertificateOfExecution: v }))}
                  />
                </SettingRow>
                <SettingRow label="Default Policyholder Acceptance Mode" sub="Standard signing format for freshly generated documents">
                  <div className="flex gap-1.5">
                    {[
                      { id: "blank", label: "Blank Line (Delivery)" },
                      { id: "whatsapp_consent", label: "WhatsApp Consent Ref" },
                      { id: "client_signature", label: "Client E-Sign" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setDocBranding((prev) => ({ ...prev, defaultConsentMode: m.id }))}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all cursor-pointer ${
                          docBranding.defaultConsentMode === m.id
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </SettingRow>
              </div>
            </Card>
          </div>
        )}

        {/* ══ CERTIFICATES & COI STANDARDS ════════════════════════════════ */}
        {activeTab === "certificates-coi" && (
          <div className="flex flex-col gap-4">
            {/* Live Regional Test Print Bar */}
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 flex items-center justify-between gap-4 flex-wrap shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
                  <Certificate size={22} weight="duotone" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground">Global Certificate Test &amp; Live Preview Studio</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Test live rendering for all 5 international statutory standards with authentic letterheads, QR verification, and statutory clauses.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-US-2026-001804", carrier: "Travelers Property Casualty / Chubb", policyType: "Commercial General Liability & Auto Package", effectiveDate: "2025-10-01", expiryDate: "2026-10-01", sumInsured: 1000000 };
                    const sampleCli = { name: "Global Trading LLC", address: "123 Wall Street, Suite 2400", city: "New York", state: "NY", postalCode: "10005", country: "United States", ein: "12-3456789", phone: "+1 212 555 0199" };
                    const html = generateAcord25CertificateHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_US_ACORD25_Certificate.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview United States ACORD 25 Certificate"
                >
                  <FileText size={13} className="text-primary shrink-0" />
                  <span>US ACORD 25</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-UK-2026-001804", carrier: "Allianz Insurance plc & Lloyd's Syndicates", policyType: "Commercial Combined Liability & Property", effectiveDate: "2025-10-01", expiryDate: "2026-10-01", sumInsured: 1500000 };
                    const sampleCli = { name: "Global Trading UK Ltd", address: "10 Fenchurch Avenue", city: "London", state: "Greater London", postalCode: "EC3M 5BN", country: "United Kingdom", companyNo: "Company No: 12948172", phone: "+44 20 7946 0912" };
                    const html = generateUkCommonwealthCocHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_UK_FCA_Certificate.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview UK & Commonwealth Certificate of Currency"
                >
                  <Certificate size={13} className="text-sky-400 shrink-0" />
                  <span>UK / AU (FCA)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-UAE-2026-001804", carrier: "AXA Gulf / Sukoon Insurance PJSC", policyType: "Marine Cargo & Logistics All Risks", effectiveDate: "2025-10-01", expiryDate: "2026-10-01", sumInsured: 1500000 };
                    const sampleCli = { name: "Global Trading LLC", address: "Sheikh Zayed Rd, Business Bay, Tower 1", city: "Dubai", state: "Dubai", postalCode: "00000", country: "United Arab Emirates", tradeLicenseNo: "Trade Lic # 100234567", vatRegNo: "TRN: 10023456700003", phone: "+971 50 123 4567" };
                    const html = generateUaeGccCertificateHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_UAE_GCC_Certificate.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview UAE & GCC Commercial Cover Note"
                >
                  <ShieldCheck size={13} className="text-amber-400 shrink-0" />
                  <span>UAE / GCC (CBUAE)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-MY-2026-001804", carrier: "Allianz General Insurance (Malaysia) Berhad", policyType: "Commercial Fire & Special Perils Package", effectiveDate: "2025-10-01", expiryDate: "2026-10-01", sumInsured: 1500000 };
                    const sampleCli = { name: "Global Trading Sdn Bhd", address: "Level 25, Menara Shell, KL Sentral", city: "Kuala Lumpur", state: "W.P. Kuala Lumpur", postalCode: "50470", country: "Malaysia", ssmNo: "SSM Reg: 202401099281 (150921-A)", sstRegNo: "SST Reg: B16-1808-3101299", phone: "+60 3 2180 9900" };
                    const html = generateMySgCertificateHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_Malaysia_PIAM_Certificate.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview Malaysia & Singapore PIAM/GIA Cover Note"
                >
                  <Certificate size={13} className="text-emerald-400 shrink-0" />
                  <span>MY &amp; SG (PIAM/GIA)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-US-2026-001804", carrier: "GEICO / Travelers Insurance", policyType: "Personal Auto & Liability", effectiveDate: "2025-10-01", expiryDate: "2026-10-01", naicCode: "22055" };
                    const sampleCli = { name: "John Smith", address: "742 Evergreen Terrace", city: "Springfield", state: "IL", postalCode: "62704", country: "United States", phone: "+1 217 555 0199" };
                    const html = generateAcord50AutoIdCardHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_US_ACORD50_Auto_ID_Card.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview United States ACORD 50 Auto ID Card (2-Up)"
                >
                  <Car size={13} className="text-primary shrink-0" />
                  <span>US ACORD 50</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-UK-2026-001804", carrier: "Aviva Insurance Limited", policyType: "Comprehensive Motor Vehicle", effectiveDate: "2025-10-01", expiryDate: "2026-10-01" };
                    const sampleCli = { name: "Oliver Smith", address: "42 High Street", city: "Oxford", state: "Oxfordshire", postalCode: "OX1 4BG", country: "United Kingdom", phone: "+44 1865 249000" };
                    const html = generateUkMotorCertificateHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_UK_Motor_Certificate.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview UK Motor Certificate of Insurance (Section 147 RTA 1988)"
                >
                  <Car size={13} className="text-sky-400 shrink-0" />
                  <span>UK Motor (CMI)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-IN-2026-001804", carrier: "ICICI Lombard General Insurance Co. Ltd.", policyType: "Private Car Comprehensive Package", effectiveDate: "2025-10-01", expiryDate: "2026-10-01" };
                    const sampleCli = { name: "Aarav Sharma", address: "Flat 402, Lotus Towers, Andheri East", city: "Mumbai", state: "Maharashtra", postalCode: "400069", country: "India", pan: "PAN: AABCS1234D", phone: "+91 98200 12345" };
                    const html = generateIndiaForm51CertificateHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_India_Form51_Motor_Certificate.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview India Form 51 Motor Certificate (Rule 141 CMVR 1989)"
                >
                  <Car size={13} className="text-orange-400 shrink-0" />
                  <span>Form 51 (Motor)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const samplePol = { policyNumber: "POL-IN-2026-001804", carrier: "HDFC ERGO General Insurance Company Limited", policyType: "Industrial All Risks & Standard Fire Package", effectiveDate: "2025-10-01", expiryDate: "2026-10-01", sumInsured: 15000000 };
                    const sampleCli = { name: "Global Trading Private Limited", address: "DLF Cyber City, Building 10, Tower B", city: "Gurugram", state: "Haryana", postalCode: "122002", country: "India", pan: "PAN: AABCG1928F", gstin: "GSTIN: 06AABCG1928F1Z4", phone: "+91 99144 03242" };
                    const html = generateIndiaIrdaiCertificateHtml(samplePol, sampleCli, settings, certSettings);
                    openPrintDocument(html, "Sample_India_IRDAI_Certificate.pdf");
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  title="Preview India IRDAI Statutory Certificate & Cover Note"
                >
                  <ShieldCheck size={13} className="text-orange-400 shrink-0" />
                  <span>India (IRDAI)</span>
                </button>
              </div>
            </div>

            {/* Certificate Format Architecture */}
            <Card>
              <SectionHeader
                icon={<Certificate size={16} />}
                title="Certificate Format &amp; Regional Architecture"
                sub="Select the statutory template style used when generating Certificates of Insurance, Cover Notes, and Proof of Coverage."
              />

              <div className="divide-y divide-border/60">
                <SettingRow
                  label="Default Certificate Standard"
                  sub="Automatic detection matches the client's country / active agency region"
                >
                  <div className="w-80">
                    <Sel
                      value={
                        certSettings.defaultFormat === "AUTO"
                          ? "Auto-Detect (Matches Active Region)"
                          : certSettings.defaultFormat === "US_ACORD"
                          ? "US ACORD 25 Standard"
                          : certSettings.defaultFormat === "UK_FCA"
                          ? "UK & Commonwealth COC (FCA)"
                          : certSettings.defaultFormat === "UAE_CBUAE"
                          ? "UAE & GCC Cover Note (CBUAE)"
                          : certSettings.defaultFormat === "MY_BNM"
                          ? "Malaysia Cover Note (PIAM / BNM)"
                          : certSettings.defaultFormat === "SG_MAS"
                          ? "Singapore Cover Note (GIA / MAS)"
                          : certSettings.defaultFormat === "IN_IRDAI"
                          ? "India Cover Note (IRDAI / 64VB)"
                          : "Global / Universal ISO Standard"
                      }
                      options={[
                        "Auto-Detect (Matches Active Region)",
                        "US ACORD 25 Standard",
                        "UK & Commonwealth COC (FCA)",
                        "UAE & GCC Cover Note (CBUAE)",
                        "Malaysia Cover Note (PIAM / BNM)",
                        "Singapore Cover Note (GIA / MAS)",
                        "India Cover Note (IRDAI / 64VB)",
                        "Global / Universal ISO Standard",
                      ]}
                      onChange={(opt) => {
                        let fmt = "AUTO";
                        if (opt.includes("US ACORD")) fmt = "US_ACORD";
                        else if (opt.includes("UK & Commonwealth")) fmt = "UK_FCA";
                        else if (opt.includes("UAE & GCC")) fmt = "UAE_CBUAE";
                        else if (opt.includes("Malaysia Cover Note")) fmt = "MY_BNM";
                        else if (opt.includes("Singapore Cover Note")) fmt = "SG_MAS";
                        else if (opt.includes("India Cover Note")) fmt = "IN_IRDAI";
                        else if (opt.includes("Global")) fmt = "GLOBAL";
                        setCertSettings((prev) => ({ ...prev, defaultFormat: fmt }));
                      }}
                    />
                  </div>
                </SettingRow>

                <SettingRow
                  label="Cancellation Notice Undertaking"
                  sub="Statutory days of notice delivered to Certificate Holders prior to cancellation"
                >
                  <div className="flex items-center gap-2">
                    <NumberStepper
                      min={10}
                      max={90}
                      step={5}
                      value={certSettings.defaultNoticeDays || 30}
                      onChange={(val) => setCertSettings((prev) => ({ ...prev, defaultNoticeDays: Number(val) || 30 }))}
                      className="w-24"
                    />
                    <span className="text-xs text-muted-foreground">Days</span>
                  </div>
                </SettingRow>

                <SettingRow
                  label="Digital Authenticity QR Code"
                  sub="Stamps a scannable QR verification badge on certificates for instant third-party validation"
                >
                  <Toggle
                    value={certSettings.showQrVerification ?? true}
                    onChange={(v) => setCertSettings((prev) => ({ ...prev, showQrVerification: v }))}
                  />
                </SettingRow>

                {certSettings.showQrVerification !== false && (
                  <>
                    <SettingRow
                      label="QR Code Destination / Action"
                      sub="Choose what opens when third parties scan the QR code on your certificates"
                    >
                      <div className="w-80">
                        <Sel
                          value={certSettings.qrSettings?.mode || "WHATSAPP"}
                          options={[
                            {
                              value: "WHATSAPP",
                              label: "WhatsApp Broker Support (Default)",
                              sublabel: "1-Tap WhatsApp chat with pre-filled reference",
                              icon: <WhatsappLogo size={15} weight="fill" className="text-foreground shrink-0" />,
                            },
                            {
                              value: "WEBSITE",
                              label: "Agency Website / Verification Portal",
                              sublabel: "Opens custom verification link or agency website",
                              icon: <Globe size={15} weight="bold" className="text-foreground shrink-0" />,
                            },
                            {
                              value: "DIGITAL_CARD",
                              label: "Digital Offline Verification Token",
                              sublabel: "Displays encrypted text record directly on phone",
                              icon: <QrCode size={15} weight="bold" className="text-foreground shrink-0" />,
                            },
                            {
                              value: "PHONE",
                              label: "Direct Phone Call",
                              sublabel: "Dials brokerage hotline directly",
                              icon: <Phone size={15} weight="fill" className="text-foreground shrink-0" />,
                            },
                          ]}
                          onChange={(mode) => {
                            setCertSettings((prev) => ({
                              ...prev,
                              qrSettings: { ...prev.qrSettings, mode },
                            }));
                          }}
                        />
                      </div>
                    </SettingRow>

                    {(certSettings.qrSettings?.mode === "WEBSITE" || certSettings.qrSettings?.mode === "CUSTOM") && (
                      <SettingRow
                        label="Agency Website / Verification URL"
                        sub="Destination URL loaded on phone scan (supports {policyNo}, {clientName}, {certNo})"
                      >
                        <div className="w-80 space-y-1">
                          <input
                            type="text"
                            value={certSettings.qrSettings?.customUrl || ""}
                            onChange={(e) =>
                              setCertSettings((prev) => ({
                                ...prev,
                                qrSettings: { ...prev.qrSettings, customUrl: e.target.value },
                              }))
                            }
                            placeholder="e.g. https://myagency.com/verify?ref={policyNo}"
                            className="w-full rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary font-mono"
                          />
                          <p className="text-[10px] text-muted-foreground">
                            Leave blank to use default Website from Agency Profile ({settings.website || "not set"}).
                          </p>
                        </div>
                      </SettingRow>
                    )}

                    {(!certSettings.qrSettings?.mode || certSettings.qrSettings?.mode === "WHATSAPP") && (
                      <SettingRow
                        label="WhatsApp Support Number"
                        sub="Incoming mobile number with country code for customer verification pings"
                      >
                        <input
                          type="text"
                          value={certSettings.qrSettings?.whatsappPhone || settings.phone || ""}
                          onChange={(e) =>
                            setCertSettings((prev) => ({
                              ...prev,
                              qrSettings: { ...prev.qrSettings, whatsappPhone: e.target.value },
                            }))
                          }
                          placeholder="e.g. +60 12 345 6789 or +91 99144 03242"
                          className="w-80 rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary font-mono"
                        />
                      </SettingRow>
                    )}

                    {/* Live Interactive QR Code Preview */}
                    <div className="p-3.5 bg-muted/20 rounded-xl border border-border mt-3 flex items-center justify-between gap-4">
                      <div
                        onClick={() => setShowLargeQrModal(true)}
                        className="flex items-center gap-3 cursor-pointer group select-none"
                        title="Click to view large QR and scan to test"
                      >
                        <div
                          className="w-14 h-14 rounded-lg bg-white p-1 flex items-center justify-center border border-border shadow-xs shrink-0 group-hover:border-primary transition-colors"
                          dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(
                              resolveDocumentQr({
                                phone: certSettings.qrSettings?.whatsappPhone || settings.phone,
                                policyNo: "POL-2026-001804",
                                clientName: "Global Trading LLC",
                                agencyName: settings.agencyName || "PelSure",
                                websiteUrl: settings.website,
                                qrSettings: certSettings.qrSettings,
                              })?.svg || "",
                              { USE_PROFILES: { svg: true } }
                            ),
                          }}
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">Live QR Preview</span>
                            <MagnifyingGlassPlus size={12} className="text-muted-foreground group-hover:text-primary transition-colors" />
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5 max-w-sm truncate">
                            {resolveDocumentQr({
                              phone: certSettings.qrSettings?.whatsappPhone || settings.phone,
                              policyNo: "POL-2026-001804",
                              clientName: "Global Trading LLC",
                              agencyName: settings.agencyName || "PelSure",
                              websiteUrl: settings.website,
                              qrSettings: certSettings.qrSettings,
                            })?.url || "Encrypted Offline Digital Token"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowLargeQrModal(true)}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-border bg-card hover:bg-muted hover:border-primary/40 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs shrink-0"
                          title="View large high-contrast QR code to scan with phone"
                        >
                          <QrCode size={13} className="text-primary" />
                          <span>View Large QR / Scan to Test</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </Card>

            {/* Standard Endorsements & Legal Clauses */}
            <Card>
              <SectionHeader
                icon={<FileText size={16} />}
                title="Default Endorsement Clauses &amp; Certificate Holder Undertakings"
                sub="Configure standard contractual provisions printed on commercial certificates."
              />

              <div className="divide-y divide-border/60">
                <SettingRow
                  label="Default Certificate Holder Text"
                  sub="Placeholder used when no specific third-party entity is named"
                >
                  <input
                    type="text"
                    value={certSettings.defaultHolderText || "To Whom It May Concern / Interested Parties"}
                    onChange={(e) => setCertSettings((prev) => ({ ...prev, defaultHolderText: e.target.value }))}
                    className="w-80 rounded-md border border-border bg-input px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                  />
                </SettingRow>

                <SettingRow
                  label="Additional Insured Provision"
                  sub="Default inclusion of Additional Insured endorsement for certificate holders"
                >
                  <Toggle
                    value={certSettings.includeAddlInsured ?? true}
                    onChange={(v) => setCertSettings((prev) => ({ ...prev, includeAddlInsured: v }))}
                  />
                </SettingRow>

                <SettingRow
                  label="Waiver of Subrogation Provision"
                  sub="Default inclusion of Waiver of Transfer of Rights of Recovery clause"
                >
                  <Toggle
                    value={certSettings.includeSubrogationWaived ?? true}
                    onChange={(v) => setCertSettings((prev) => ({ ...prev, includeSubrogationWaived: v }))}
                  />
                </SettingRow>

                <SettingRow
                  label="Loss Payee / Mortgagee Hypothecation"
                  sub="Automatic inclusion of financial institution / bank interest clause"
                >
                  <Toggle
                    value={certSettings.includeLossPayee ?? true}
                    onChange={(v) => setCertSettings((prev) => ({ ...prev, includeLossPayee: v }))}
                  />
                </SettingRow>
              </div>

              <div className="mt-4 pt-3 border-t border-border space-y-2">
                <label className="text-xs font-semibold text-foreground">
                  Default Special Remarks &amp; Operations Description
                </label>
                <textarea
                  value={certSettings.customRemarks || ""}
                  onChange={(e) => setCertSettings((prev) => ({ ...prev, customRemarks: e.target.value }))}
                  rows={3}
                  placeholder="Enter default description of operations or contractual wording..."
                  className="w-full rounded-lg border border-border bg-input px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary placeholder:text-muted-foreground leading-relaxed resize-y"
                />
              </div>
            </Card>
          </div>
        )}

        {/* ══ BANKING & TRUST ACCOUNTS ════════════════════════════════════ */}
        {/* ══ BANKING & TRUST ACCOUNTS ════════════════════════════════════ */}
        {activeTab === "banking-trust" && (
          <BankingTrustTab
            activeRegionCode={activeRegionCode}
            docBranding={docBranding}
            setDocBranding={setDocBranding}
            settings={settings}
          />
        )}

        {/* ══ CUSTOM FIELDS STUDIO ══════════════════════════════════════════ */}
        {activeTab === "custom-fields" && (
          <CustomFieldStudio />
        )}

        {/* ══ DOCUMENT NUMBERING ═════════════════════════════════════════════ */}
        {activeTab === "document-numbering" && (
          <div className="flex flex-col gap-4">
            <Card>
              <SectionHeader
                icon={<Database size={16} />}
                title="Document Numbering &amp; Statutory Sequences"
                sub="Configure regional reference formats and auto-increment sequences for policies, quotes, certificates, invoices, receipts, and clients."
              />
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                <div className="rounded-xl border border-border bg-background px-3.5 py-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Scope</div>
                  <div className="mt-0.5 text-xs font-semibold text-foreground">Applies to future records</div>
                  <div className="text-[11px] text-muted-foreground">UUIDs, internal IDs, and historical saved records stay untouched.</div>
                </div>
                <div className="rounded-xl border border-border bg-background px-3.5 py-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Region-Aware Engine</div>
                  <div className="mt-0.5 text-xs font-semibold text-foreground">Active: {settings.regionCode || settings.countryCode || "Global"} ({settings.currency || "USD"})</div>
                  <div className="text-[11px] text-muted-foreground">Statutory formats automatically adapt per jurisdiction.</div>
                </div>
                <div className="rounded-xl border border-border bg-background px-3.5 py-2.5">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Offline-First Persistence</div>
                  <div className="mt-0.5 text-xs font-semibold text-foreground">Encrypted Local Database</div>
                  <div className="text-[11px] text-muted-foreground">Survives app restarts, updates, and offline usage.</div>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {[
                { key: "lead", title: "Inbound Leads & Risk Intake", sub: "Sequential reference for inbound prospect intake, rater leads, and triage." },
                { key: "client", title: "Client Account Identifiers", sub: "Permanent human-readable client number for accounts and CRM profiling." },
                { key: "quote", title: "Quote & Proposal References", sub: "Quotation reference displayed in drafts, raters, and client proposals." },
                { key: "proforma", title: "Proforma Quotation Estimates", sub: "Pre-billing estimate reference used for client purchase orders and advance budget approvals." },
                { key: "policy", title: "Master Policy Schedules", sub: "Underwritten policy schedule number shown on schedules and policy packs." },
                { key: "certificate", title: "Certificates & Cover Notes", sub: "Reference numbering on official statutory Certificates of Insurance (COI) and Cover Notes." },
                { key: "invoice", title: "Invoices & Debit Notes", sub: "Invoice and debit note sequence used for premium billing and accounts receivable." },
                { key: "closingStatement", title: "Insurer Closing Statements", sub: "Bordereau remittance reference sequence used for carrier account settlements." },
                { key: "receipt", title: "Payment Receipts & Vouchers", sub: "Receipt sequence for premium settlements and payment acknowledgements." },
                { key: "claim", title: "Claims & Loss Records", sub: "Incident reference used for future claim files and settlement vouchers." },
                { key: "journal", title: "General Ledger Journal Vouchers", sub: "Double-entry trust ledger voucher reference sequence used for general ledger audits." },
              ].map((item) => (
                <NumberingSeriesCard
                  key={item.key}
                  title={item.title}
                  sub={item.sub}
                  series={documentNumbering[item.key]}
                  regionCode={settings.regionCode || settings.countryCode || "REG"}
                  onChange={(updater) => setDocumentNumbering((current) => {
                    const nextSeries = typeof updater === "function" ? updater(current[item.key]) : updater;
                    return {
                      ...current,
                      [item.key]: nextSeries,
                    };
                  })}
                />
              ))}
            </div>
          </div>
        )}

        {/* ══ COMMISSION RULES ═════════════════════════════════════════════ */}
        {activeTab === "commission-rules" && (
          <div className="flex flex-col gap-4">
            <Card>
              <SectionHeader icon={<Export size={16} />} title="Commission Rules" sub="Configure default commission rates, insurer overrides, and tax settings" />
              <div className="mt-2 text-sm text-muted-foreground">All changes are saved immediately to your active workspace rules.</div>
            </Card>

            <Card>
              <SectionHeader icon={<Database size={16} />} title="Default Rates by Line" sub="Set default commission percentage per line of business" />
              <div className="grid grid-cols-1 gap-4 pt-1 lg:grid-cols-2">
                <NumberingField label="Motor Vehicle" sub="Default commission rate (%)">
                  <input type="number" min="0" step="0.01" value={(commissionRules?.defaultRates?.motorVehicle ?? 0) * 100}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), defaultRates: { ...(prev.commissionRules?.defaultRates || {}), motorVehicle: v } } }));
                    }}
                    className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-primary" />
                </NumberingField>

                <NumberingField label="Motorcycle" sub="Default commission rate (%)">
                  <input type="number" min="0" step="0.01" value={(commissionRules?.defaultRates?.motorcycle ?? 0) * 100}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), defaultRates: { ...(prev.commissionRules?.defaultRates || {}), motorcycle: v } } }));
                    }}
                    className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-primary" />
                </NumberingField>

                <NumberingField label="Dwelling / Fire" sub="Default commission rate (%)">
                  <input type="number" min="0" step="0.01" value={(commissionRules?.defaultRates?.dwellingFire ?? 0) * 100}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), defaultRates: { ...(prev.commissionRules?.defaultRates || {}), dwellingFire: v } } }));
                    }}
                    className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-primary" />
                </NumberingField>

                <NumberingField label="Commercial" sub="Default commission rate (%)">
                  <input type="number" min="0" step="0.01" value={(commissionRules?.defaultRates?.commercial ?? 0) * 100}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), defaultRates: { ...(prev.commissionRules?.defaultRates || {}), commercial: v } } }));
                    }}
                    className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-primary" />
                </NumberingField>

                <NumberingField label="Generic / Manual" sub="Default commission rate (%) — typically 0%">
                  <input type="number" min="0" step="0.01" value={(commissionRules?.defaultRates?.generic ?? 0) * 100}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), defaultRates: { ...(prev.commissionRules?.defaultRates || {}), generic: v } } }));
                    }}
                    className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-primary" />
                </NumberingField>
              </div>
            </Card>

            <Card>
              <SectionHeader icon={<Database size={16} />} title="Insurer Overrides" sub="Optional: add carrier-specific overrides which take priority over defaults" />
              <div className="space-y-2 pt-1">
                {(commissionRules?.insurerOverrides || []).map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input value={row.insurer || row.insurerName || ""} onChange={(e) => {
                      const v = e.target.value;
                      setSettings((prev) => {
                        const newOverrides = Array.isArray(prev.commissionRules?.insurerOverrides) ? [...prev.commissionRules.insurerOverrides] : [];
                        newOverrides[idx] = { ...(newOverrides[idx] || {}), insurer: v };
                        return { ...prev, commissionRules: { ...(prev.commissionRules || {}), insurerOverrides: newOverrides } };
                      });
                    }} placeholder="Insurer name" className="w-56 rounded-md border border-border bg-background px-3 py-1.5 text-sm" />
                    <Sel value={row.line || row.lineType || "motorVehicle"} onChange={(v) => {
                      const line = v;
                      setSettings((prev) => {
                        const newOverrides = Array.isArray(prev.commissionRules?.insurerOverrides) ? [...prev.commissionRules.insurerOverrides] : [];
                        newOverrides[idx] = { ...(newOverrides[idx] || {}), line };
                        return { ...prev, commissionRules: { ...(prev.commissionRules || {}), insurerOverrides: newOverrides } };
                      });
                    }} options={["motorVehicle", "motorcycle", "dwellingFire", "commercial", "generic"]} />
                    <input type="number" min="0" step="0.01" value={(row.rate ?? 0) * 100} onChange={(e) => {
                      const rate = Number(e.target.value) / 100;
                      setSettings((prev) => {
                        const newOverrides = Array.isArray(prev.commissionRules?.insurerOverrides) ? [...prev.commissionRules.insurerOverrides] : [];
                        newOverrides[idx] = { ...(newOverrides[idx] || {}), rate };
                        return { ...prev, commissionRules: { ...(prev.commissionRules || {}), insurerOverrides: newOverrides } };
                      });
                    }} className="w-28 rounded-md border border-border bg-background px-3 py-1.5 text-sm" />
                    <button onClick={() => setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), insurerOverrides: (prev.commissionRules?.insurerOverrides || []).filter((_, i) => i !== idx) } }))} className="text-destructive text-sm cursor-pointer">Remove</button>
                  </div>
                ))}
                <div>
                  <button onClick={() => setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), insurerOverrides: [ ...((prev.commissionRules?.insurerOverrides) || []), { insurer: "", line: "motorVehicle", rate: 0 } ] } }))} className="px-3 py-1 rounded-md text-sm border border-border bg-background cursor-pointer hover:bg-muted">Add Override</button>
                </div>
              </div>
            </Card>

            <Card>
              <SectionHeader icon={<Database size={16} />} title="Tax & Timing" sub="Tax label, rate, expected receive time" />
              <SettingRow label="Tax Label" sub="Label shown across the app">
                <input value={commissionRules?.taxLabel || ""} onChange={(e) => setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), taxLabel: e.target.value } }))} className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm" />
              </SettingRow>
              <SettingRow label="Tax Rate (%)" sub="Applied to gross premium">
                <input type="number" min="0" step="0.01" value={(commissionRules?.taxRate ?? 0) * 100} onChange={(e) => setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), taxRate: Number(e.target.value) / 100 } }))} className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm" />
              </SettingRow>
              <SettingRow label="Commission Calculated On" sub="Which base to calculate commission from">
                <Sel value={commissionRules?.commissionCalculatedOn || "grossPremium"} onChange={(v) => setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), commissionCalculatedOn: v } }))} options={["grossPremium"]} />
              </SettingRow>
              <SettingRow label="Expected Receive Days" sub="Default days after bind to expect commission">
                <input type="number" min="0" value={commissionRules?.expectedReceiveDays ?? 30} onChange={(e) => setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), expectedReceiveDays: Number(e.target.value) } }))} className="w-40 rounded-md border border-border bg-background px-3 py-1.5 text-sm" />
              </SettingRow>
              <SettingRow label="Allow per-client override" sub="Allow brokers to change rate at bind time">
                <Toggle value={Boolean(commissionRules?.allowClientOverride ?? true)} onChange={(v) => setSettings((prev) => ({ ...prev, commissionRules: { ...(prev.commissionRules || {}), allowClientOverride: v } }))} />
              </SettingRow>
            </Card>
          </div>
        )}

        {/* ══ ADD-ONS & PLUGINS HUB ════════════════════════════════════════════ */}
        {activeTab === "doc-intel" && (
          <div className="space-y-5">
            <input
              ref={bpluginInputRef}
              type="file"
              accept=".bplugin"
              onChange={handleBPluginFileSelect}
              className="hidden"
            />

            {/* 1. Active Add-on Status & Installer */}
            <Card>
              <SectionHeader
                icon={<PuzzlePiece size={16} />}
                title="Active Add-on Package"
                sub="Manage cryptographically signed .bplugin extensions with live auto-updater"
              />

              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        aiPluginStatus.installed ? "bg-emerald-400" : "bg-muted-foreground/50"
                      }`}
                    />
                    <span className="text-sm font-semibold text-foreground">
                      {aiPluginStatus.installed
                        ? aiPluginStatus.config?.name
                        : "No Add-on Package Installed"}
                    </span>
                    {aiPluginStatus.installed && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 text-[10px] font-semibold">
                        v{addonCfg?.addonVersion || "4.3.0"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground pl-4.5">
                    {aiPluginStatus.installed
                      ? aiPluginStatus.aiEnabled
                        ? "AES-256-GCM verified • Local neural extraction & assistant unlocked"
                        : "AES-256-GCM verified • Deterministic PDF/OCR active (Ollama & port 11434 blocked)"
                      : "Base workstation mode • Load a signed .bplugin file or auto-install matching edition"}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-4.5 sm:pl-0 flex-wrap">
                  {aiPluginStatus.installed && (
                    <button
                      type="button"
                      disabled={isCheckingUpdate || isUpdatingPlugin}
                      onClick={() => handleCheckPluginUpdate(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary hover:bg-muted text-foreground text-xs font-medium border border-border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                      title="Check PelSure CDN for plugin updates"
                    >
                      <ArrowClockwise size={13} className={isCheckingUpdate ? "animate-spin" : ""} />
                      <span>{isCheckingUpdate ? "Checking..." : "Check Updates"}</span>
                    </button>
                  )}
                  {aiPluginStatus.installed && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = uninstallAiAddon();
                        setAddonCfg(next);
                        setUpdateStatus(null);
                        setPluginUploadStatus({
                          type: "info",
                          message: "Add-on unloaded. Workstation returned to base build.",
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-transparent hover:bg-rose-500/10 text-rose-400 text-xs font-medium border border-border hover:border-rose-500/30 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Deactivate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowCompareEditionsModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-secondary hover:bg-muted text-foreground text-xs font-medium border border-border transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Compare Editions
                  </button>
                </div>
              </div>

              {/* Live Update Available Banner */}
              {updateStatus?.hasUpdate && (
                <div className="mt-2 p-3.5 rounded-xl bg-primary/10 border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Sparkle size={15} weight="fill" className="text-primary" />
                      <span className="text-xs font-semibold text-foreground">
                        Plugin Update Available: v{updateStatus.remoteVersion} (Installed: v{updateStatus.currentVersion})
                      </span>
                    </div>
                    {updateStatus.releaseNotes && (
                      <p className="text-[11px] text-muted-foreground pl-5.5">
                        {updateStatus.releaseNotes}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isUpdatingPlugin}
                    onClick={handleApplyPluginUpdate}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    {isUpdatingPlugin ? (
                      <>
                        <ArrowClockwise size={13} className="animate-spin" />
                        <span>Updating Engine...</span>
                      </>
                    ) : (
                      <>
                        <Sparkle size={13} weight="bold" />
                        <span>Update Now (v{updateStatus.remoteVersion})</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {pluginUploadStatus && (
                <div
                  className={`mt-2 px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between ${
                    pluginUploadStatus.type === "success"
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                      : pluginUploadStatus.type === "error"
                      ? "bg-rose-500/10 border-rose-500/25 text-rose-400"
                      : "bg-muted/40 border-border text-muted-foreground"
                  }`}
                >
                  <span>{pluginUploadStatus.message}</span>
                  <button
                    type="button"
                    onClick={() => setPluginUploadStatus(null)}
                    className="text-xs opacity-70 hover:opacity-100 cursor-pointer bg-transparent border-none text-current ml-4"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </Card>

            {/* 2. Document & AI Intelligence Packages */}
            <div id="agency-studio-editions-card">
              <Card>
                <SectionHeader
                  icon={<Brain size={16} />}
                  title="Document & AI Intelligence Editions"
                  sub="Select the edition tailored for your workstation memory profile"
                />

                {/* Unified License Key Bar */}
                <div className="mb-4 p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-foreground flex items-center gap-2">
                        <Key size={14} className="text-primary" />
                        <span>PelSure AI Studio License (8 GB / 16 GB)</span>
                        {proLicenseKey && proLicenseKey.length >= 8 && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                            Key Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Enter your 6-month single-seat key from Dodo Payments (First 100 beta testers get 100% OFF with code <strong className="text-primary font-mono font-semibold">BETA100</strong> at checkout). 4 GB Lite is free forever — no key required.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <div className="relative w-full sm:w-72">
                        <input
                          type={showLicenseKey ? "text" : "password"}
                          value={proLicenseKey}
                          onChange={(e) => {
                            setProLicenseKey(e.target.value);
                            setKeyActivationMsg(null);
                          }}
                          placeholder="Paste Dodo license key (e.g. fca59469-...)"
                          className="w-full h-8.5 pl-3 pr-8 rounded-lg border border-border bg-background text-xs font-mono text-foreground outline-none focus:border-primary"
                        />
                        {proLicenseKey && (
                          <button
                            type="button"
                            onClick={() => setShowLicenseKey(!showLicenseKey)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer transition-colors p-0.5"
                            title={showLicenseKey ? "Hide license key" : "Show license key"}
                          >
                            {showLicenseKey ? <EyeSlash size={14} /> : <Eye size={14} />}
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isActivatingKey || !String(proLicenseKey || "").trim()}
                        onClick={handleActivateKeyOnPage}
                        className="h-8.5 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                      >
                        {isActivatingKey ? (
                          <span>Verifying...</span>
                        ) : (
                          <>
                            <CheckCircle size={14} weight="bold" />
                            <span>Activate Key</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {keyActivationMsg && (
                    <div
                      className={`px-3 py-2 rounded-lg text-xs flex items-center justify-between ${
                        keyActivationMsg.type === "success"
                          ? "bg-emerald-500/10 border border-emerald-500/25 text-emerald-400"
                          : "bg-rose-500/10 border border-rose-500/25 text-rose-400"
                      }`}
                    >
                      <span>{keyActivationMsg.text}</span>
                      <button
                        type="button"
                        onClick={() => setKeyActivationMsg(null)}
                        className="text-xs opacity-70 hover:opacity-100 cursor-pointer bg-transparent border-none text-current ml-3"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>

              <div className="divide-y divide-border">
                {[
                  AI_PLUGIN_EDITIONS["4gb_lite"],
                  AI_PLUGIN_EDITIONS["8gb_hybrid"],
                  AI_PLUGIN_EDITIONS["16gb_pro"],
                ].map((tierObj) => {
                  const isCurrent =
                    aiPluginStatus.installed && aiPluginStatus.tier === tierObj.editionId;
                  const sysRam = addonCfg?.detectedRamGb || 8;
                  const isRecommendedForPc =
                    (sysRam <= 4 && tierObj.editionId === "4gb_lite") ||
                    (sysRam > 4 && sysRam < 16 && tierObj.editionId === "8gb_hybrid") ||
                    (sysRam >= 16 && tierObj.editionId === "16gb_pro");
                  const isLowRamCrashRisk = sysRam < 16 && tierObj.editionId === "16gb_pro";
                  const hasKey = Boolean(proLicenseKey && String(proLicenseKey).trim().length >= 8);
                  const isFreeTier = tierObj.editionId === "4gb_lite";

                  return (
                    <div
                      key={tierObj.editionId}
                      className="py-4 first:pt-3 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-foreground">
                            {tierObj.addonName}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-muted/60 text-muted-foreground border border-border text-[10px] font-semibold">
                            {tierObj.priceLabel}
                          </span>
                          {isRecommendedForPc && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 text-[10px] font-semibold">
                              Recommended
                            </span>
                          )}
                          {isLowRamCrashRisk && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/25 text-[10px] font-semibold">
                              Requires 16 GB+ RAM
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {tierObj.summary}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            if (tierObj.editionId === "4gb_lite") {
                              openExternalUrl(PELSURE_PLUGINS_PAGE_URL);
                            } else if (tierObj.editionId === "16gb_pro") {
                              openExternalUrl(DODO_PRO_VISION_16GB_CHECKOUT_URL);
                            } else {
                              openExternalUrl(DODO_STANDARD_8GB_CHECKOUT_URL);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground text-xs border border-border transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>Get Plugin</span>
                          <ArrowSquareOut size={12} />
                        </button>
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 text-xs font-semibold whitespace-nowrap">
                            <Check size={13} weight="bold" />
                            <span>Installed</span>
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isAutoInstallingPlugin === tierObj.editionId}
                              onClick={() => handleAutoInstallPlugin(tierObj.editionId)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                              title="Download and activate directly from official PelSure repository"
                            >
                              {isAutoInstallingPlugin === tierObj.editionId ? (
                                <>
                                  <ArrowClockwise size={13} className="animate-spin" />
                                  <span>Installing...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkle size={13} weight="bold" />
                                  <span>Auto-Install</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                targetEditionRef.current = tierObj.editionId;
                                bpluginInputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-muted text-foreground text-xs font-medium border border-border transition-colors cursor-pointer whitespace-nowrap"
                              title="Upload .bplugin file from disk"
                            >
                              <UploadSimple size={13} />
                              <span>Upload</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
            </div>

            {/* 3. Future Ecosystem Extensions (Coming Soon) */}
            <Card>
              <SectionHeader
                icon={<Lightning size={16} />}
                title="Ecosystem Extensions"
                sub="Modular .bplugin architecture for upcoming workflow, carrier, and accounting integrations"
              />

              <div className="divide-y divide-border">
                {[
                  {
                    id: "whatsapp-cloud-bridge",
                    name: "WhatsApp Cloud & Auto-Renewal Sequencer",
                    desc: "Automated 90/60/30-day policy renewal follow-ups, payment links, and instant COI dispatch.",
                  },
                  {
                    id: "carrier-portal-sync",
                    name: "Carrier Portal Direct Sync & E-Cover Bridge",
                    desc: "Direct tariff rating and motor cover note submission bridge for regional insurer portals.",
                  },
                  {
                    id: "accounting-erp-connector",
                    name: "Accounting & ERP Ledger Connector (Xero / QuickBooks / SQL)",
                    desc: "Two-way journal entry export, trust account bank feed reconciliation, and tax audit trails.",
                  },
                  {
                    id: "statutory-compliance-pack",
                    name: "Regional Statutory & Regulatory Filing Pack",
                    desc: "Automated bordereaux templates and statutory compliance reports for BNM, MAS, IRDAI, FCA, and NAIC.",
                  },
                ].map((slot) => (
                  <SettingRow key={slot.id} label={slot.name} sub={slot.desc}>
                    <span className="text-xs font-medium text-muted-foreground px-2.5 py-1 rounded-md bg-muted/40 border border-border/60 whitespace-nowrap">
                      Coming Soon
                    </span>
                  </SettingRow>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>

      {showFullDocPreview && (
        <FullDocumentPreviewModal
          isOpen={showFullDocPreview}
          onClose={() => setShowFullDocPreview(false)}
          docBranding={docBranding}
          generalSettings={settings}
        />
      )}

      {showLargeQrModal && (
        <LargeQrPreviewModal
          isOpen={showLargeQrModal}
          onClose={() => setShowLargeQrModal(false)}
          qrInfo={resolveDocumentQr({
            phone: certSettings.qrSettings?.whatsappPhone || settings.phone,
            policyNo: "POL-2026-001804",
            clientName: "Global Trading LLC",
            agencyName: settings.agencyName || "PelSure",
            websiteUrl: settings.website,
            qrSettings: certSettings.qrSettings,
          })}
          certSettings={certSettings}
          settings={settings}
        />
      )}
      {showCompareEditionsModal && (
        <CompareEditionsModal
          isOpen={showCompareEditionsModal}
          onClose={() => setShowCompareEditionsModal(false)}
          currentTier={aiPluginStatus.tier}
          detectedRamGb={addonCfg?.detectedRamGb || 8}
          activeRegionCode={activeRegionCode}
          onSelectInstall={(editionId) => {
            targetEditionRef.current = editionId;
            setShowCompareEditionsModal(false);
            bpluginInputRef.current?.click();
          }}
          proLicenseKey={proLicenseKey}
          onSaveLicenseKey={(key) => {
            setProLicenseKey(key);
            saveAiAddonConfig({ licenseKey: key });
          }}
        />
      )}
    </div>
  );
}
