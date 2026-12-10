import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Printer,
  FileText,
  CheckCircle,
  Eye,
  MagnifyingGlassPlus,
  MagnifyingGlassMinus,
  Receipt,
  ShieldCheck,
  Article,
  ChatCircleText,
  PenNib,
  FileDashed,
} from "@phosphor-icons/react";
import {
  generatePolicySummaryHtml,
  generateQuoteProposalHtml,
  generateTransactionReceiptHtml,
  generateClaimVoucherHtml,
  buildDocumentHtml,
  openPrintDocument,
} from "../../utils/documentStudio.js";
import { useSettings } from "../../SettingsContext";
import { useCurrency } from "../../hooks/useCurrency";

const DOC_TYPES = [
  { id: "policy", label: "Policy Schedule", icon: <FileText size={14} /> },
  { id: "quote", label: "Quote Proposal", icon: <Article size={14} /> },
  { id: "receipt", label: "Payment Receipt", icon: <Receipt size={14} /> },
  { id: "claim", label: "Claim Settlement", icon: <ShieldCheck size={14} /> },
];

const SAMPLE_CLIENT_SIGNATURE = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='48' viewBox='0 0 180 48'><path d='M12,34 Q32,8 54,26 T98,18 Q124,38 142,12 T168,28' fill='none' stroke='%230f172a' stroke-width='2.2' stroke-linecap='round'/></svg>";

export default function FullDocumentPreviewModal({ isOpen, onClose = () => {}, docBranding, generalSettings }) {
  const { settings, regionPreset } = useSettings?.() || {};
  const { symbol, fmt } = useCurrency?.() || { symbol: "RM" };

  const [activeDocType, setActiveDocType] = useState("policy");
  const [activePageSize, setActivePageSize] = useState(docBranding?.pageSize || "A4");
  const [consentMode, setConsentMode] = useState("whatsapp_consent"); // "blank" | "whatsapp_consent" | "client_signature"
  const [zoomLevel, setZoomLevel] = useState(100);
  const iframeRef = useRef(null);
  const [iframeHeight, setIframeHeight] = useState(1200);

  // Auto-size iframe so the inner document never needs its own scrollbar
  const updateIframeHeight = useCallback(() => {
    try {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (doc) {
        const bodyHeight = doc.body?.scrollHeight || 0;
        const elemHeight = doc.documentElement?.scrollHeight || 0;
        const container = doc.querySelector(".pelsure-doc-container");
        const containerHeight = container ? container.getBoundingClientRect().height : 0;
        const targetHeight = Math.max(bodyHeight, elemHeight, containerHeight, 800);
        setIframeHeight(targetHeight + 25);
      }
    } catch (err) {
      console.warn("[FullDocumentPreviewModal] Resize err:", err);
    }
  }, []);

  const regCode = regionPreset?.code || settings?.regionCode || "MY";
  const currencyCode = regionPreset?.currency || settings?.currency || "MYR";
  const currencySymbol = symbol || regionPreset?.currencySymbol || settings?.currencySymbol || "RM";

  // 1. Mock Rich Data for realistic previews matching region
  const sampleClient = useMemo(() => ({
    displayName: regCode === "MY" ? "SEMITECH SDN BHD" : (regCode === "SG" ? "SEMITECH PTE LTD" : "Sharma Industrial Enterprises Pvt Ltd"),
    clientType: "Commercial",
    phone: regCode === "MY" ? "+60 11-2222 1945" : (regCode === "SG" ? "+65 9123 4567" : "+91 98110 54321"),
    email: "corporate@semitech.com",
    addressLine1: regCode === "MY" ? "Bangsar 345, Jalan Maarof" : (regCode === "SG" ? "10 Marina Boulevard" : "Plot 88, Sector 18, Udyog Vihar"),
    city: regCode === "MY" ? "Kuala Lumpur" : (regCode === "SG" ? "Singapore" : "Gurugram"),
    state: regCode === "MY" ? "W.P. Kuala Lumpur" : (regCode === "SG" ? "Central Region" : "Haryana"),
    postalCode: regCode === "MY" ? "59000" : (regCode === "SG" ? "018983" : "122015"),
    country: regionPreset?.name || "Malaysia",
    registrationNumber: regCode === "MY" ? "202601004567 (1456789-A)" : (regCode === "SG" ? "202612345K" : "U74999HR2020PTC085123"),
    taxId: regCode === "MY" ? "W10-2026-12345" : (regCode === "SG" ? "M90372819X" : "AAECS1234F"),
  }), [regCode, regionPreset?.name]);

  const samplePolicy = useMemo(() => ({
    id: `POL-${regCode}-2026-0001`,
    policyNumber: `POL-${regCode}-2026-0001`,
    policyType: "Commercial Multi-Peril & Fire Package",
    insurer: regCode === "MY" ? "Allianz General Insurance Company (Malaysia) Berhad" : (regCode === "SG" ? "Allianz Insurance Singapore" : "HDFC ERGO General Insurance"),
    status: "Active",
    startDate: "2026-08-15",
    expiryDate: "2027-08-14",
    premium: 30334,
    sumInsured: 25000000,
    paymentFrequency: "Annual",
    currency: currencyCode,
    currencySymbol: currencySymbol,
    coverages: [
      { name: "Material Damage & Fire Special Perils", limit: 25000000, deductible: 1000 },
      { name: "Public & General Liability (Occurrence Limit)", limit: 2000000, deductible: 500 },
      { name: "Commercial Umbrella Excess Layer", limit: 5000000, deductible: 0 },
      { name: regCode === "SG" ? "WICA (Work Injury Compensation)" : "Workmen's Compensation & Employer Liability", limit: 10000000, deductible: 0 },
    ],
    assets: [
      { location: regCode === "MY" ? "Jalan Maarof, Bangsar, Kuala Lumpur" : "Marina Bay Tower 2", occupancy: "Commercial Corporate Headquarters", buildingValue: 18000000, contentValue: 7000000 },
    ],
  }), [regCode, currencyCode, currencySymbol]);

  const sampleQuote = useMemo(() => ({
    id: `QUO-${regCode}-2026-8802`,
    quoteRef: `QUO-${regCode}-2026-8802`,
    lineOfBusiness: "Commercial Package",
    policyType: "Commercial Package",
    status: "Active",
    currency: currencyCode,
    currencySymbol: currencySymbol,
    options: [
      { insurer: regCode === "MY" ? "Allianz Malaysia" : "Allianz Global", premium: 30334, coverageScore: "98%", features: ["Property & Assets", "General Liability", "Workmen's Comp (2,500 HC)"] },
      { insurer: regCode === "MY" ? "Etiqa General" : "Zurich Insurance", premium: 29120, coverageScore: "95%", features: ["Direct Settlement", "Priority Claims", "Sprinkler Credit"] },
    ],
  }), [regCode, currencyCode, currencySymbol]);

  const sampleTransaction = useMemo(() => ({
    id: `TX-${regCode}-2026-0412`,
    receiptNo: `RCT-${regCode}-2026-0412`,
    policyNo: `POL-${regCode}-2026-0001`,
    premium: 30334,
    amount: 30334,
    txType: "Policy Premium Settlement",
    insurer: regCode === "MY" ? "Allianz General Insurance (Malaysia)" : "Allianz Insurance",
    paymentMethod: "Corporate Bank Transfer / Direct Wire",
    status: "Completed & Reconciled",
    currency: currencyCode,
    currencySymbol: currencySymbol,
    transactionDate: new Date().toISOString(),
  }), [regCode, currencyCode, currencySymbol]);

  const sampleClaim = useMemo(() => ({
    id: `CLM-${regCode}-2026-0089`,
    claimNumber: `CLM-${regCode}-2026-0089`,
    policyNo: `POL-${regCode}-2026-0001`,
    claimAmount: 18500,
    settledAmount: 17250,
    status: "Approved & Settled",
    lossDate: "2026-07-28",
    currency: currencyCode,
    currencySymbol: currencySymbol,
    causeOfLoss: "Water Ingress to Ground Warehouse",
  }), [regCode, currencyCode, currencySymbol]);

  const agencyPayload = useMemo(() => ({
    ...generalSettings,
    agencyName: docBranding?.headerAgencyName || generalSettings?.agencyName || "PelSure Insurance Agency",
    brokerName: docBranding?.signatoryName || generalSettings?.brokerName || "Authorized Principal Broker",
    phone: docBranding?.headerContact || generalSettings?.phone || (regionPreset?.phoneCode ? `${regionPreset.phoneCode} 12-345 6789` : "+1 (555) 000-0000"),
    email: docBranding?.headerEmail || generalSettings?.email || "support@pelsure.com",
    licenseNo: docBranding?.headerRegulatorNotice || (regionPreset?.regulator ? `Licensed by ${regionPreset.regulator}` : "Licensed Insurance Broker"),
    docHeaderAgencyName: docBranding?.headerAgencyName,
    docHeaderStyle: docBranding?.headerStyle || "dual",
    docDigitalSignature: docBranding?.digitalSignature || "",
    docAgencySeal: docBranding?.agencySeal || "",
    docSignatoryName: docBranding?.signatoryName || generalSettings?.brokerName || "Authorized Principal Broker",
    docSignatoryTitle: docBranding?.signatoryTitle || "Principal Officer & Licensed Broker",
    docSealScale: docBranding?.sealScale ?? 90,
    docSealOpacity: docBranding?.sealOpacity ?? 85,
    docFooterDisclaimer: docBranding?.footerDisclaimer || "",
    docShowPageNumbers: docBranding?.showPageNumbers ?? true,
    docShowQrCode: docBranding?.showQrCode ?? true,
    docConsentMode: consentMode,
    docConsentRef: "WA-20260815-9914",
    clientSignature: consentMode === "client_signature" ? SAMPLE_CLIENT_SIGNATURE : "",
    regionPreset: regionPreset || {},
    regionCode: regCode,
    currency: currencyCode,
    currencySymbol: currencySymbol,
    taxLabel: regionPreset?.taxLabel || "SST",
    taxRate: regionPreset?.taxRate ?? 0.08,
  }), [docBranding, generalSettings, consentMode, regionPreset, regCode, currencyCode, currencySymbol]);

  // Generate full HTML document based on selected document type
  const fullHtmlDocument = useMemo(() => {
    let innerHtml = "";
    let title = "PelSure Document";

    if (activeDocType === "policy") {
      innerHtml = generatePolicySummaryHtml(samplePolicy, sampleClient, agencyPayload, []);
      title = "Master Policy Schedule";
    } else if (activeDocType === "quote") {
      innerHtml = generateQuoteProposalHtml(sampleQuote, sampleClient, agencyPayload);
      title = "Insurance Quotation Proposal";
    } else if (activeDocType === "receipt") {
      innerHtml = generateTransactionReceiptHtml(sampleTransaction, sampleClient, agencyPayload);
      title = "Payment Receipt Voucher";
    } else if (activeDocType === "claim") {
      innerHtml = generateClaimVoucherHtml(sampleClaim, sampleClient, agencyPayload);
      title = "Claim Settlement Voucher";
    }

    const baseHtml = buildDocumentHtml(innerHtml, title, activePageSize);
    
    // Inject overflow: hidden into iframe HTML so only the outer modal scrollbar is active
    return baseHtml.replace("</style>", `
      html, body {
        overflow: hidden !important;
        margin: 0 !important;
        padding: 0 !important;
        height: auto !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }
      .pelsure-doc-container {
        padding: 28px 32px !important;
        max-width: 100% !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }
    </style>`);
  }, [activeDocType, activePageSize, agencyPayload]);

  useEffect(() => {
    const timer = setTimeout(updateIframeHeight, 150);
    return () => clearTimeout(timer);
  }, [fullHtmlDocument, activeDocType, activePageSize, zoomLevel, updateIframeHeight]);

  const handlePrintTest = () => {
    let innerHtml = "";
    let title = "PelSure Document";
    if (activeDocType === "policy") {
      innerHtml = generatePolicySummaryHtml(samplePolicy, sampleClient, agencyPayload, []);
      title = "Master Policy Schedule";
    } else if (activeDocType === "quote") {
      innerHtml = generateQuoteProposalHtml(sampleQuote, sampleClient, agencyPayload);
      title = "Insurance Quotation Proposal";
    } else if (activeDocType === "receipt") {
      innerHtml = generateTransactionReceiptHtml(sampleTransaction, sampleClient, agencyPayload);
      title = "Payment Receipt Voucher";
    } else if (activeDocType === "claim") {
      innerHtml = generateClaimVoucherHtml(sampleClaim, sampleClient, agencyPayload);
      title = "Claim Settlement Voucher";
    }

    openPrintDocument(innerHtml, title, activePageSize);
  };

  // Dimensions based on paper standard with generous width to prevent clipping
  const paperWidth = activePageSize === "A5" ? "640px" : activePageSize === "letter" ? "860px" : "850px";

  if (!isOpen) return null;

  const modalContent = (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-6xl h-[92vh] rounded-2xl border border-border/80 bg-[#0d131f] shadow-[0_25px_60px_rgba(0,0,0,0.8)] overflow-hidden">
        
        {/* ── Top Enterprise Header Bar ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-b border-border/70 bg-[#111827]/90 shrink-0">
          
          {/* Left: Title & Live Document Switcher */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shadow-xs">
              <Eye size={20} weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-foreground tracking-wide">
                  Document Studio Live Preview
                </h3>
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[9.5px] font-bold text-emerald-400">
                  DocuSign-Grade Audit Active
                </span>
              </div>
              <div className="flex items-center gap-1 mt-1">
                {DOC_TYPES.map((dt) => (
                  <button
                    key={dt.id}
                    type="button"
                    onClick={() => setActiveDocType(dt.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                      activeDocType === dt.id
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    }`}
                  >
                    {dt.icon}
                    {dt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Client Consent Mode, Paper Size, Zoom & Print Controls */}
          <div className="flex items-center gap-2.5">
            {/* Client Consent Mode Switcher */}
            <div className="flex items-center bg-background/60 p-0.5 rounded-lg border border-border/70">
              <button
                type="button"
                onClick={() => setConsentMode("blank")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer ${
                  consentMode === "blank"
                    ? "bg-primary/20 text-primary border border-primary/40 shadow-2xs"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
                title="Delivery mode: Dotted blank line for manual / fresh physical signing"
              >
                <FileDashed size={12} /> Blank
              </button>

              <button
                type="button"
                onClick={() => setConsentMode("whatsapp_consent")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer ${
                  consentMode === "whatsapp_consent"
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-2xs"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
                title="Electronic Consent: Stamped with verified WhatsApp/Email Reference Ref"
              >
                <ChatCircleText size={12} /> WA Consent
              </button>

              <button
                type="button"
                onClick={() => setConsentMode("client_signature")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer ${
                  consentMode === "client_signature"
                    ? "bg-blue-500/20 text-blue-400 border border-blue-500/40 shadow-2xs"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
                title="E-Sign mode: Stamped with client's digital signature and transaction watermark"
              >
                <PenNib size={12} /> Client E-Sign
              </button>
            </div>

            {/* Paper standard toggle */}
            <div className="flex items-center bg-background/60 p-0.5 rounded-lg border border-border/70">
              {["A4", "A5", "letter"].map((ps) => (
                <button
                  key={ps}
                  type="button"
                  onClick={() => setActivePageSize(ps)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer ${
                    activePageSize === ps
                      ? "bg-primary/20 text-primary border border-primary/40 shadow-2xs"
                      : "text-muted-foreground hover:text-foreground border border-transparent"
                  }`}
                >
                  {ps.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center bg-background/60 p-0.5 rounded-lg border border-border/70">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(z - 15, 60))}
                className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Zoom Out"
              >
                <MagnifyingGlassMinus size={14} />
              </button>
              <span className="text-[10px] font-mono font-bold text-foreground px-1.5">
                {zoomLevel}%
              </span>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(z + 15, 140))}
                className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title="Zoom In"
              >
                <MagnifyingGlassPlus size={14} />
              </button>
            </div>

            {/* Print Action */}
            <button
              type="button"
              onClick={handlePrintTest}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-sm"
            >
              <Printer size={14} weight="bold" /> Print / Export PDF
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer border border-transparent hover:border-border"
              title="Close Preview (Esc)"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* ── Single Smooth Scroll Document Viewport ── */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-6 md:p-10 bg-[#060a12] flex justify-center items-start shadow-inner">
          <div
            style={{
              width: paperWidth,
              transform: `scale(${zoomLevel / 100})`,
              transformOrigin: "top center",
              transition: "transform 0.15s ease-out",
            }}
            className="relative rounded-sm bg-white shadow-[0_20px_60px_rgba(0,0,0,0.85)] border border-slate-300 overflow-hidden shrink-0 my-2"
          >
            <iframe
              ref={iframeRef}
              onLoad={updateIframeHeight}
              title="Document Live Preview Frame"
              srcDoc={fullHtmlDocument}
              style={{
                width: "100%",
                height: `${iframeHeight}px`,
                border: "none",
                display: "block",
                overflow: "hidden",
              }}
              scrolling="no"
              sandbox="allow-same-origin allow-scripts"
            />
          </div>
        </div>

        {/* ── Bottom Status Bar ── */}
        <div className="px-6 py-2.5 border-t border-border/70 bg-[#111827]/90 flex items-center justify-between text-xs text-muted-foreground shrink-0">
          <div className="flex items-center gap-5">
            <span className="flex items-center gap-1.5 text-[11px]">
              <CheckCircle size={13} className="text-emerald-400" weight="fill" /> SHA-256 Tamper Sealed
            </span>
            <span className="flex items-center gap-1.5 text-[11px]">
              <CheckCircle size={13} className="text-emerald-400" weight="fill" />
              {docBranding?.digitalSignature ? "Broker Hardware Seal Active" : "No Signature Attached"}
            </span>
            <span className="flex items-center gap-1.5 text-[11px]">
              <CheckCircle size={13} className="text-emerald-400" weight="fill" />
              {consentMode === "whatsapp_consent" ? "Verified WA Consent Ref" : consentMode === "client_signature" ? "Client E-Sign Attached" : "Blank Acceptance Line"}
            </span>
          </div>

          <div className="text-[10.5px] text-muted-foreground font-medium">
            Execution Standard: <strong className="text-foreground">IT Act Sec 65B / US ESIGN / EU eIDAS</strong> · PelSure Universal
          </div>
        </div>

      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
