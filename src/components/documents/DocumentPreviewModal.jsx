import React, { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Printer,
  WhatsappLogo,
  EnvelopeSimple,
  CaretDown,
  Copy,
  Check,
  X,
  FileText,
  Stack,
  CheckSquare,
  Square,
  ShieldCheck,
  Receipt,
  FileCode,
  FilePdf,
  CheckCircle,
  FolderOpen,
} from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { jsPDF } from "jspdf";
import { toCanvas as htmlToImageCanvas } from "html-to-image";
import html2canvas from "html2canvas-pro";
import {
  openPrintDocument,
  buildDocumentHtml,
  sanitizeDocFileName,
  DOCUMENT_STUDIO_CSS,
  generateQuoteProposalHtml,
  generateProformaEstimateHtml,
  generatePolicySummaryHtml,
  generateTransactionReceiptHtml,
  generateCertificateOfCurrencyHtml,
  generateEndorsementCertificateHtml,
  generateClientDebitNoteHtml,
  generateInsurerClosingStatementHtml,
  generateAcord50AutoIdCardHtml,
  generateAcord101RemarksHtml,
  generateUkMotorCertificateHtml,
  generateIndiaForm51CertificateHtml,
} from "../../utils/documentStudio.js";
import DOMPurify from "dompurify";
import { openExternalUrl } from "../../utils/openExternalUrl.js";
import { useSettings } from "../../SettingsContext";
import useAppStore from "../../store/useAppStore.js";
import { formatDateHuman } from "../../utils/formatDate.js";

const REGION_DOC_NAMES = {
  MY: {
    // Quote Mode Docs
    quoteProposal: "1. Quotation Proposal",
    quoteProposalSub: "Comparison & Schedule",
    proformaEstimate: "2. Proforma Estimate",
    proformaEstimateSub: "Budget & PO Slip",
    // Policy Mode Docs
    schedule: "1. Policy Schedule",
    scheduleSub: "Master Contract",
    debitNote: "2. Tax Debit Note",
    debitNoteSub: "Official Tax Invoice",
    closingStatement: "3. Insurer Statement",
    closingStatementSub: "Bordereau Remittance",
    receipt: "4. Official Receipt",
    receiptSub: "Payment Proof",
    coi: "5. Certificate / Cover Note",
    coiSub: "JPJ / Road Tax",
    endorsement: "6. Endorsement (MTA)",
    endorsementSub: "Policy Amendment",
  },
  SG: {
    quoteProposal: "1. Quotation Proposal",
    quoteProposalSub: "Carrier Comparison",
    proformaEstimate: "2. Proforma Estimate",
    proformaEstimateSub: "Budget / PO Clearance",
    schedule: "1. Policy Schedule",
    scheduleSub: "Insurance Contract",
    debitNote: "2. Tax Debit Note",
    debitNoteSub: "9% GST Invoice",
    closingStatement: "3. Insurer Statement",
    closingStatementSub: "Bordereau Remittance",
    receipt: "4. Official Receipt",
    receiptSub: "Payment Voucher",
    coi: "5. Certificate of Insurance",
    coiSub: "LTA / Financing",
    endorsement: "6. Endorsement Slip",
    endorsementSub: "Policy Amendment",
  },
  IN: {
    quoteProposal: "1. Quotation Proposal",
    quoteProposalSub: "Insurer Comparison",
    proformaEstimate: "2. Proforma Estimate",
    proformaEstimateSub: "Budget Estimate",
    schedule: "1. Policy Schedule",
    scheduleSub: "Policy Summary",
    debitNote: "2. Tax Invoice / Debit Note",
    debitNoteSub: "18% GST Invoice",
    closingStatement: "3. Insurer Statement",
    closingStatementSub: "Commission Settlement",
    receipt: "4. Premium Receipt",
    receiptSub: "80D Tax Receipt",
    coi: "5. Cover Note / Certificate",
    coiSub: "Section 64VB Note",
    motorCert: "6. Form 51 Motor Certificate",
    motorCertSub: "Rule 141 CMVR 1989",
    endorsement: "7. Endorsement Schedule",
    endorsementSub: "Policy Alteration",
  },
  US: {
    quoteProposal: "1. Quote Proposal",
    quoteProposalSub: "Carrier Comparison",
    proformaEstimate: "2. Proforma Estimate",
    proformaEstimateSub: "Billing Estimate",
    schedule: "1. Policy Dec Page",
    scheduleSub: "Coverage Schedule",
    debitNote: "2. Premium Invoice",
    debitNoteSub: "Client Billing",
    closingStatement: "3. Carrier Remittance",
    closingStatementSub: "Net Settlement",
    receipt: "4. Payment Receipt",
    receiptSub: "Proof of Payment",
    coi: "5. ACORD 25 Certificate",
    coiSub: "Certificate of Insurance",
    autoCard: "6. ACORD 50 Auto ID Card",
    autoCardSub: "2-Up Wallet & Glovebox",
    remarks: "7. ACORD 101 Remarks",
    remarksSub: "Additional Remarks",
    endorsement: "8. Policy Change Endorsement",
    endorsementSub: "Coverage Amendment",
  },
  UK: {
    quoteProposal: "1. Quotation Specification",
    quoteProposalSub: "Market Comparison",
    proformaEstimate: "2. Proforma Slip",
    proformaEstimateSub: "Indicative Costing",
    schedule: "1. Policy Schedule",
    scheduleSub: "Contract Specification",
    debitNote: "2. Broker Debit Note",
    debitNoteSub: "12% IPT Tax Invoice",
    closingStatement: "3. Insurer Settlement",
    closingStatementSub: "Bordereau Remittance",
    receipt: "4. Premium Receipt",
    receiptSub: "Settlement Voucher",
    coi: "5. Certificate of Currency",
    coiSub: "MID / Legal Proof",
    motorCert: "6. Certificate of Motor Insurance",
    motorCertSub: "Road Traffic Act 1988",
    endorsement: "7. Endorsement Notice",
    endorsementSub: "Mid-Term Alteration (MTA)",
  },
  AU: {
    quoteProposal: "1. Quotation Schedule",
    quoteProposalSub: "Carrier Comparison",
    proformaEstimate: "2. Proforma Estimate",
    proformaEstimateSub: "Budget Slip",
    schedule: "1. Policy Schedule",
    scheduleSub: "Schedule of Insurance",
    debitNote: "2. Tax Invoice / Debit Note",
    debitNoteSub: "10% GST Tax Invoice",
    closingStatement: "3. Insurer Closing Statement",
    closingStatementSub: "Broker Remittance",
    receipt: "4. Official Receipt",
    receiptSub: "Payment Confirmation",
    coi: "5. Certificate of Currency",
    coiSub: "Proof of Insurance",
    endorsement: "6. Endorsement Schedule",
    endorsementSub: "Policy Variation",
  },
  AE: {
    quoteProposal: "1. Quotation Proposal",
    quoteProposalSub: "Carrier Comparison",
    proformaEstimate: "2. Proforma Estimate",
    proformaEstimateSub: "Budget & PO Slip",
    schedule: "1. Policy Schedule",
    scheduleSub: "Policy Document",
    debitNote: "2. Tax Invoice / Debit Note",
    debitNoteSub: "5% VAT Tax Invoice",
    closingStatement: "3. Insurer Statement",
    closingStatementSub: "Remittance Bordereau",
    receipt: "4. Official Receipt",
    receiptSub: "Payment Receipt",
    coi: "5. Certificate of Insurance",
    coiSub: "RTA / Traffic Dept / Bank",
    endorsement: "6. Endorsement Schedule",
    endorsementSub: "Policy Amendment",
  },
};

const PRINT_OPTIMIZED_PDF_CSS = `
  * { box-sizing: border-box !important; }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    width: 800px !important;
    background: #ffffff !important;
    overflow: hidden !important;
    -webkit-font-smoothing: antialiased;
  }
  .pelsure-doc-container {
    width: 800px !important;
    max-width: 800px !important;
    padding: 16px 24px !important;
    margin: 0 !important;
    box-sizing: border-box !important;
    background: #ffffff !important;
  }

  /* Robust, pixel-perfect pill & badge centering for html2canvas & jsPDF */
  .pelsure-doc-container .pill,
  .pill {
    display: inline-block !important;
    vertical-align: middle !important;
    height: 18px !important;
    line-height: 18px !important;
    padding: 0 7px !important;
    border-radius: 9px !important;
    font-size: 9.5px !important;
    font-weight: 600 !important;
    white-space: nowrap !important;
    box-sizing: border-box !important;
    text-align: center !important;
    margin: 0 0 0 6px !important;
  }
  .pelsure-doc-container .pill-green, .pill-green { background: #dcfce7 !important; color: #15803d !important; }
  .pelsure-doc-container .pill-blue, .pill-blue { background: #e0f2fe !important; color: #0369a1 !important; }
  .pelsure-doc-container .pill-amber, .pill-amber { background: #fef3c7 !important; color: #b45309 !important; }
  .pelsure-doc-container .pill-purple, .pill-purple { background: #f3e8ff !important; color: #7e22ce !important; }
  .pelsure-doc-container .pill-slate, .pill-slate { background: #f1f5f9 !important; color: #475569 !important; border: 1px solid #cbd5e1 !important; }

  /* Compact Document Layout (Matches @media print in DOCUMENT_STUDIO_CSS) */
  .pelsure-doc-container .doc-header {
    margin-bottom: 8px !important;
    padding-bottom: 6px !important;
  }
  .pelsure-doc-container .doc-header > div:first-child,
  .pelsure-doc-container .doc-header .header-broker-info {
    flex: 1 1 52% !important;
    min-width: 280px !important;
    max-width: 55% !important;
    flex-shrink: 0 !important;
  }
  .pelsure-doc-container .doc-header > div:last-child,
  .pelsure-doc-container .doc-header .header-doc-info {
    flex: 0 1 48% !important;
    max-width: 48% !important;
  }
  .pelsure-doc-container .agency-title {
    font-size: 16px !important;
    white-space: nowrap !important;
  }
  .pelsure-doc-container .agency-sub {
    font-size: 9.5px !important;
    line-height: 1.25 !important;
    white-space: normal !important;
  }
  .pelsure-doc-container .doc-type-title {
    font-size: 13px !important;
    line-height: 1.2 !important;
    white-space: normal !important;
  }
  .pelsure-doc-container .doc-ref {
    font-size: 10.5px !important;
    padding: 1px 5px !important;
    white-space: nowrap !important;
  }
  .pelsure-doc-container .grid-2,
  .pelsure-doc-container .grid-3,
  .pelsure-doc-container .grid-4 {
    gap: 8px !important;
    margin-bottom: 6px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .card {
    padding: 6px 10px !important;
    margin-bottom: 6px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .card-title {
    font-size: 9.5px !important;
    margin-bottom: 3px !important;
    padding-bottom: 2px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .field-row {
    margin-bottom: 2px !important;
    font-size: 9.5px !important;
    line-height: 1.25 !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .section-title {
    margin: 6px 0 3px 0 !important;
    padding-bottom: 2px !important;
    font-size: 9.5px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) table.data-table {
    margin: 4px 0 6px 0 !important;
    font-size: 9.5px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) table.data-table th,
  .pelsure-doc-container:not(.two-page-doc) table.data-table td {
    padding: 3.5px 6px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .financial-table {
    margin: 3px 0 4px 0 !important;
    font-size: 9.5px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .financial-table td {
    padding: 2.5px 6px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .financial-table tr.total-row td {
    padding: 3.5px 6px !important;
    font-size: 10.5px !important;
  }
  .pelsure-doc-container .total-box {
    padding: 8px 12px !important;
    margin: 6px 0 !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .footer-sign {
    margin-top: 8px !important;
    padding-top: 6px !important;
    gap: 16px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .sign-box {
    padding: 4px 8px !important;
  }
  .pelsure-doc-container:not(.two-page-doc) .sign-line {
    margin-top: 16px !important;
    margin-bottom: 2px !important;
  }
  .pelsure-doc-container .cert-execution-box {
    margin-top: 6px !important;
    padding: 4px 8px !important;
    font-size: 8px !important;
    line-height: 1.2 !important;
  }
  .pelsure-doc-container .disclaimer {
    margin-top: 6px !important;
    padding-top: 3px !important;
    font-size: 7.5px !important;
  }

  /* Two-Page Commercial Rules */
  .pelsure-doc-container.two-page-doc {
    padding: 0 !important;
  }
  .pelsure-doc-container.two-page-doc .doc-page {
    box-sizing: border-box !important;
    padding: 20px 28px !important;
    width: 800px !important;
    max-width: 800px !important;
    background: #ffffff !important;
  }
  .two-page-doc .page-break {
    display: none !important;
  }
  .no-print {
    display: none !important;
  }
`;

/**
 * Ultra-high-fidelity DOM capture engine.
 * 1. Primary: html-to-image (SVG foreignObject via native Chromium layout engine).
 *    Guarantees 100% pixel-perfect text baseline, pill vertical centering, and badge alignment.
 * 2. Fallback: html2canvas-pro (Modern community fork supporting modern CSS features).
 */
async function captureElementToCanvas(targetEl) {
  try {
    const canvas = await htmlToImageCanvas(targetEl, {
      pixelRatio: 2.5,
      backgroundColor: "#ffffff",
      cacheBust: false,
    });
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      return canvas;
    }
  } catch (err) {
    console.warn("[DocumentPreviewModal] html-to-image capture fallback to html2canvas-pro:", err);
  }

  return await html2canvas(targetEl, {
    scale: 2.5,
    useCORS: true,
    allowTaint: true,
    logging: false,
    backgroundColor: "#ffffff",
    scrollX: 0,
    scrollY: 0,
    width: 800,
    windowWidth: 800,
  });
}

export default function DocumentPreviewModal({
  isOpen,
  onClose = () => {},
  mode = "auto", // "quote" | "policy" | "auto"
  title = "Document Preview",
  policy = null,
  quote = null,
  client = null,
  agency = null,
  transactions = [],
  endorsementTx = null,
  htmlContent = "",
  policyPackHtml = "",
  whatsappText = "",
  recipientPhone = "",
  defaultDoc = "schedule",
}) {
  let settingsCtx = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    settingsCtx = useSettings();
  } catch {
    // fallback if called outside provider
  }

  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__) : null) || {};
  const effectiveAgency = useMemo(() => ({
    ...appSettings,
    ...(agency || {}),
    bankName: agency?.bankName || appSettings.docBankName || appSettings.bankName,
    bankAccountNo: agency?.bankAccountNo || appSettings.docBankAccountNo || appSettings.bankAccountNo,
    bankAccountName: agency?.bankAccountName || appSettings.docBankAccountName || appSettings.bankAccountName,
    bankSwiftBic: agency?.bankSwiftBic || appSettings.docBankSwiftBic || appSettings.bankSwiftBic,
    bankPaymentInstructions: agency?.bankPaymentInstructions || appSettings.docBankPaymentInstructions || appSettings.bankPaymentInstructions,
    documentNumbering: agency?.documentNumbering || appSettings?.documentNumbering || {},
  }), [appSettings, agency]);

  const activeRegionCode = String(effectiveAgency.regionCode || effectiveAgency.countryCode || "MY").toUpperCase();
  const docNames = REGION_DOC_NAMES[activeRegionCode] || REGION_DOC_NAMES["MY"];

  // Intelligent Stage Detection: "quote" vs "policy"
  const isQuoteMode = useMemo(() => {
    if (mode === "quote") return true;
    if (mode === "policy") return false;
    if (quote) return true;
    const lowerTitle = String(title || "").toLowerCase();
    if (lowerTitle.includes("quote") || lowerTitle.includes("proposal") || defaultDoc === "proposal" || defaultDoc === "quoteProposal" || defaultDoc === "proforma") {
      return true;
    }
    return false;
  }, [mode, quote, title, defaultDoc]);

  const [copied, setCopied] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const shareMenuRef = useRef(null);

  useEffect(() => {
    if (!showShareMenu) return;
    const handleClickOutside = (e) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target)) {
        setShowShareMenu(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setShowShareMenu(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showShareMenu]);

  // Quote Mode Selection State
  const [selectedQuoteDocs, setSelectedQuoteDocs] = useState({
    quoteProposal: true,
    proformaEstimate: defaultDoc === "proforma" || defaultDoc === "proformaEstimate",
  });

  // Policy Mode Selection State
  const [selectedPolicyDocs, setSelectedPolicyDocs] = useState({
    schedule: defaultDoc === "schedule",
    debitNote: defaultDoc === "debitNote",
    closingStatement: defaultDoc === "closingStatement",
    receipt: defaultDoc === "receipt",
    coi: defaultDoc === "coi",
    autoCard: defaultDoc === "autoCard" || defaultDoc === "acord50",
    remarks: defaultDoc === "remarks" || defaultDoc === "acord101",
    ukMotor: defaultDoc === "ukMotor" || defaultDoc === "cmi",
    form51: defaultDoc === "form51" || defaultDoc === "f51",
    endorsement: defaultDoc === "endorsement",
  });

  useEffect(() => {
    if (isOpen) {
      if (isQuoteMode) {
        setSelectedQuoteDocs({
          quoteProposal: true,
          proformaEstimate: defaultDoc === "proforma" || defaultDoc === "proformaEstimate",
        });
      } else {
        setSelectedPolicyDocs({
          schedule: defaultDoc === "schedule",
          debitNote: defaultDoc === "debitNote",
          closingStatement: defaultDoc === "closingStatement",
          receipt: defaultDoc === "receipt",
          coi: defaultDoc === "coi",
          autoCard: defaultDoc === "autoCard" || defaultDoc === "acord50",
          remarks: defaultDoc === "remarks" || defaultDoc === "acord101",
          ukMotor: defaultDoc === "ukMotor" || defaultDoc === "cmi",
          form51: defaultDoc === "form51" || defaultDoc === "f51",
          endorsement: defaultDoc === "endorsement",
        });
      }
    }
  }, [isOpen, isQuoteMode, defaultDoc]);

  const effectiveClient = useMemo(() => {
    let clientData = {};
    if (client?.data) {
      try { clientData = typeof client.data === "string" ? JSON.parse(client.data) : (client.data || {}); } catch {}
    }
    const norm = { ...clientData, ...(client || {}) };
    if (client) {
      return {
        ...norm,
        displayName: norm.displayName || norm.name || norm.fullName || norm.businessName || norm.business_name || "Valued Client",
        name: norm.displayName || norm.name || norm.fullName || norm.businessName || norm.business_name || "Valued Client",
        phone: norm.phone || "",
        email: norm.email || "",
        address: norm.addressLine1 || norm.address || "",
        icNumber: norm.registrationNumber || norm.registration_number || norm.taxId || norm.tax_id || norm.icNumber || norm.ic_number || norm.idNumber || "—",
      };
    }
    const target = quote || policy;
    if (target?.clientName || target?.displayName) {
      return {
        displayName: target.displayName || target.clientName || "Valued Client",
        name: target.displayName || target.clientName || "Valued Client",
        phone: target.clientPhone || target.client_phone || target.phone || target.contactPhone || target.setup?.clientPhone || target.setup?.phone || target.quoteData?.setup?.clientPhone || target.data?.setup?.clientPhone || "",
        email: target.clientEmail || target.email || "",
        address: target.clientAddress || target.address || "",
        icNumber: target.clientTaxId || target.taxId || target.icNumber || target.registrationNumber || "—",
      };
    }
    return { displayName: "Valued Client" };
  }, [client, quote, policy]);

  const effectiveEntity = useMemo(() => {
    const raw = quote || policy;
    if (!raw) return null;
    let qd = raw.quoteData || raw.data || {};
    if (typeof qd === "string") {
      try { qd = JSON.parse(qd); } catch { qd = {}; }
    }
    if (qd.quoteData && typeof qd.quoteData === "object") {
      qd = { ...qd, ...qd.quoteData };
    }
    const firstResult = Array.isArray(qd.results) && qd.results[0] ? qd.results[0] : (Array.isArray(raw.results) && raw.results[0] ? raw.results[0] : null);

    const grossPrem = Number(firstResult?.grossPremium || firstResult?.annual || raw.grossPremium || raw.gross_premium || raw.premium || raw.annualPremium || raw.premium_amount || 0);
    const taxAmt = Number(firstResult?.taxAmount || raw.taxAmount || raw.tax_amount || (grossPrem > 0 ? grossPrem * 0.08 : 0));
    const stampAmt = Number(firstResult?.stampDuty || raw.stampDuty || (grossPrem > 0 ? 10 : 0));
    const calculatedTot = Number(grossPrem + taxAmt + stampAmt);
    const totPayable = Number(firstResult?.totalPayable || (raw.totalPayable && raw.totalPayable >= calculatedTot ? raw.totalPayable : raw.total_due || calculatedTot));

    return {
      ...qd,
      ...raw,
      policyNumber: raw.policyNumber || raw.policy_number || raw.policyNo || raw.policy_no || raw.quoteRef || raw.quote_ref || raw.refNum || raw.id || "POL-2026-0001",
      quoteRef: raw.quoteRef || raw.quote_ref || raw.policyNumber || raw.policy_number || raw.policyNo || raw.policy_no || raw.refNum || raw.id || "QUO-2026-0001",
      insurer: raw.insurer || raw.insurer_name || raw.carrier || firstResult?.carrierName || firstResult?.name || qd.setup?.insurer || "Underwriting Insurance Carrier",
      policyType: raw.policyType || raw.policy_type || raw.lineType || qd.setup?.policyType || "General Insurance",
      grossPremium: grossPrem,
      premium: totPayable || grossPrem,
      annualPremium: grossPrem,
      taxAmount: taxAmt,
      stampDuty: stampAmt,
      totalPayable: totPayable,
      effectiveDate: raw.effectiveDate || raw.effective_date || raw.startDate || raw.start_date || qd.setup?.effectiveDate || new Date().toISOString(),
      expiryDate: raw.expiryDate || raw.expiry_date || raw.endDate || raw.end_date || qd.setup?.expiryDate,
      quoteData: qd,
    };
  }, [quote, policy]);

  // --- QUOTE MODE HTML GENERATORS ---
  const quoteProposalHtml = useMemo(() => {
    if (htmlContent) return htmlContent;
    if (effectiveEntity && effectiveClient) {
      try {
        return generateQuoteProposalHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Proposal HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency, htmlContent]);

  const proformaEstimateHtml = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateProformaEstimateHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Proforma HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  // --- POLICY MODE HTML GENERATORS ---
  const scheduleHtml = useMemo(() => {
    if (!isQuoteMode && htmlContent) return htmlContent;
    if (effectiveEntity && effectiveClient) {
      try {
        return generatePolicySummaryHtml(effectiveEntity, effectiveClient, effectiveAgency, transactions || []);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Schedule HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [isQuoteMode, effectiveEntity, effectiveClient, effectiveAgency, transactions, htmlContent]);

  const debitNoteHtml = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateClientDebitNoteHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Debit Note HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  const closingStatementHtml = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateInsurerClosingStatementHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Closing Statement HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  const receiptHtml = useMemo(() => {
    if (effectiveClient) {
      try {
        const targetTotal = Number(
          effectiveEntity?.totalPayable ||
          (effectiveEntity?.grossPremium ? effectiveEntity.grossPremium + (effectiveEntity.taxAmount || (effectiveEntity.grossPremium * 0.08)) + 10 : 0) ||
          effectiveEntity?.premium ||
          0
        );

        const rawTx = (Array.isArray(transactions) && transactions.length > 0) ? transactions[0] : null;
        const primaryTx = rawTx
          ? {
              ...rawTx,
              totalPayable: targetTotal > 0 ? targetTotal : rawTx.totalPayable || rawTx.amount || rawTx.premium,
              amount: targetTotal > 0 ? targetTotal : rawTx.amount || rawTx.totalPayable || rawTx.premium,
              premium: targetTotal > 0 ? targetTotal : rawTx.premium,
            }
          : {
              transactionDate: effectiveEntity?.effectiveDate || new Date(),
              txType: "Policy Inception Premium Deposit",
              policyNo: effectiveEntity?.policyNumber || effectiveEntity?.policyNo || "Schedule",
              insurer: effectiveEntity?.insurer || effectiveEntity?.carrier || "Underwriter",
              totalPayable: targetTotal,
              amount: targetTotal,
              premium: targetTotal,
              grossPremium: effectiveEntity?.grossPremium || effectiveEntity?.annualPremium || 0,
              paymentMethod: "Direct Carrier Settlement / Paid",
              status: "Completed",
            };
        return generateTransactionReceiptHtml(primaryTx, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Receipt HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency, transactions]);

  const coiHtml = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateCertificateOfCurrencyHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] COI/ACORD HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  const autoCardHtml = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateAcord50AutoIdCardHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Auto ID Card HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  const remarksHtml = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateAcord101RemarksHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] ACORD 101 Remarks HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  const ukMotorHtml = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateUkMotorCertificateHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] UK Motor Cert HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  const form51Html = useMemo(() => {
    if (effectiveEntity && effectiveClient) {
      try {
        return generateIndiaForm51CertificateHtml(effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Form 51 HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [effectiveEntity, effectiveClient, effectiveAgency]);

  const endorsementHtml = useMemo(() => {
    if (endorsementTx && effectiveEntity && effectiveClient) {
      try {
        return generateEndorsementCertificateHtml(endorsementTx, effectiveEntity, effectiveClient, effectiveAgency);
      } catch (err) {
        console.warn("[DocumentPreviewModal] Endorsement HTML generation warning:", err);
        return "";
      }
    }
    return "";
  }, [endorsementTx, effectiveEntity, effectiveClient, effectiveAgency]);

  const hasEndorsement = Boolean(endorsementHtml);

  const toggleQuoteDoc = (key) => {
    setSelectedQuoteDocs((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const togglePolicyDoc = (key) => {
    setSelectedPolicyDocs((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Group individual documents into separate parts for clean page-by-page PDF generation
  const activeDocParts = useMemo(() => {
    if (isQuoteMode) {
      const parts = [];
      if (selectedQuoteDocs.quoteProposal && quoteProposalHtml) {
        parts.push({ id: "quoteProposal", html: quoteProposalHtml });
      }
      if (selectedQuoteDocs.proformaEstimate && proformaEstimateHtml) {
        parts.push({ id: "proformaEstimate", html: proformaEstimateHtml });
      }
      return parts;
    }

    if (policyPackHtml && !policy && !quote) {
      const isAll = selectedPolicyDocs.schedule && selectedPolicyDocs.receipt && selectedPolicyDocs.coi;
      if (isAll) return [{ id: "pack", html: policyPackHtml }];
      return [{ id: "default", html: htmlContent || policyPackHtml }];
    }

    const parts = [];
    if (selectedPolicyDocs.schedule && scheduleHtml) parts.push({ id: "schedule", html: scheduleHtml });
    if (selectedPolicyDocs.debitNote && debitNoteHtml) parts.push({ id: "debitNote", html: debitNoteHtml });
    if (selectedPolicyDocs.closingStatement && closingStatementHtml) parts.push({ id: "closingStatement", html: closingStatementHtml });
    if (selectedPolicyDocs.receipt && receiptHtml) parts.push({ id: "receipt", html: receiptHtml });
    if (selectedPolicyDocs.coi && coiHtml) parts.push({ id: "coi", html: coiHtml });
    if (selectedPolicyDocs.autoCard && autoCardHtml) parts.push({ id: "autoCard", html: autoCardHtml });
    if (selectedPolicyDocs.remarks && remarksHtml) parts.push({ id: "remarks", html: remarksHtml });
    if (selectedPolicyDocs.ukMotor && ukMotorHtml) parts.push({ id: "ukMotor", html: ukMotorHtml });
    if (selectedPolicyDocs.form51 && form51Html) parts.push({ id: "form51", html: form51Html });
    if (selectedPolicyDocs.endorsement && endorsementHtml) parts.push({ id: "endorsement", html: endorsementHtml });
    return parts;
  }, [
    isQuoteMode, selectedQuoteDocs, selectedPolicyDocs,
    quoteProposalHtml, proformaEstimateHtml, scheduleHtml, debitNoteHtml,
    closingStatementHtml, receiptHtml, coiHtml, autoCardHtml, remarksHtml,
    ukMotorHtml, form51Html, endorsementHtml, policyPackHtml, policy, quote, htmlContent
  ]);

  // Compile composite document based on mode & selection
  const combinedHtml = useMemo(() => {
    if (activeDocParts.length === 0) {
      return `<div style="padding: 60px 20px; text-align: center; color: #64748b; font-family: sans-serif;">
        <h3 style="font-size: 16px; font-weight: 700; color: #334155; margin-bottom: 8px;">No Documents Selected</h3>
        <p style="font-size: 13px; margin: 0;">Please check at least one document above to preview and print.</p>
      </div>`;
    }
    return activeDocParts.map((p) => p.html).join(`
      <div class="page-break" style="page-break-before: always; break-before: page; margin-top: 36px; margin-bottom: 28px; border-top: 2px dashed #cbd5e1; padding-top: 28px;"></div>
    `);
  }, [activeDocParts]);

  const activeDocCount = activeDocParts.length;

  const cleanQuoteRef = useMemo(() => {
    return effectiveEntity?.quoteRef || effectiveEntity?.policyNumber || effectiveEntity?.refNum || "";
  }, [effectiveEntity]);

  const cleanClientName = useMemo(() => {
    const raw = effectiveClient?.displayName || effectiveClient?.name || quote?.clientName || policy?.clientName || "";
    if (raw === "Valued Client") return "";
    return raw;
  }, [effectiveClient, quote, policy]);

  const docLabel = useMemo(() => {
    if (isQuoteMode) {
      if (activeDocCount > 1) return "Quotation_Pack";
      if (selectedQuoteDocs.proformaEstimate) return "Proforma_Estimate";
      return "Quotation_Proposal";
    }

    if (activeDocCount > 1) return "Policy_Pack";

    if (selectedPolicyDocs.schedule) return "Policy_Schedule";
    if (selectedPolicyDocs.debitNote) return "Tax_Debit_Note";
    if (selectedPolicyDocs.closingStatement) return "Insurer_Closing_Statement";
    if (selectedPolicyDocs.receipt) return "Payment_Receipt";
    if (selectedPolicyDocs.coi) return "Certificate_of_Insurance";
    if (selectedPolicyDocs.autoCard) return "Auto_ID_Card";
    if (selectedPolicyDocs.remarks) return "Remarks_Schedule";
    if (selectedPolicyDocs.ukMotor) return "Motor_Certificate";
    if (selectedPolicyDocs.form51) return "Form51_Motor_Certificate";
    if (selectedPolicyDocs.endorsement) return "Endorsement_Schedule";

    return "Policy_Document";
  }, [isQuoteMode, activeDocCount, selectedQuoteDocs, selectedPolicyDocs]);

  const fullPrintTitle = useMemo(() => {
    const parts = [];
    if (cleanQuoteRef && cleanQuoteRef !== "—") parts.push(cleanQuoteRef);
    if (cleanClientName) parts.push(cleanClientName);
    parts.push(docLabel);
    const candidate = parts.join("_");
    if (candidate) return sanitizeDocFileName(candidate);
    return sanitizeDocFileName(title || "PelSure_Document");
  }, [cleanQuoteRef, cleanClientName, docLabel, title]);

  const displayTitle = useMemo(() => {
    const parts = [];
    if (cleanQuoteRef && cleanQuoteRef !== "—") parts.push(cleanQuoteRef);
    if (cleanClientName) parts.push(cleanClientName);
    parts.push(docLabel.replace(/_/g, " "));
    return parts.join(" · ") || title || "PelSure Document";
  }, [cleanQuoteRef, cleanClientName, docLabel, title]);

  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [downloadConfirmation, setDownloadConfirmation] = useState("");
  const [deliveryNotice, setDeliveryNotice] = useState(null);
  const printContentRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setDeliveryNotice(null);
      setDownloadConfirmation("");
    }
  }, [isOpen]);

  const handlePrint = () => {
    openPrintDocument(combinedHtml, fullPrintTitle);
  };

  const handleOpenDownloadsFolder = async () => {
    try {
      await invoke("open_folder", { path: "downloads" });
    } catch (err) {
      console.warn("[DocumentPreviewModal] Could not open downloads folder:", err);
    }
  };

  const generateAndSavePdf = async (triggerDownload = true) => {
    if (isGeneratingPdf) return { success: false, reason: "in_progress" };
    setIsGeneratingPdf(true);
    let iframe = null;
    try {
      const isUsRegion = activeRegionCode === "US";
      const targetFormat = isUsRegion ? "letter" : "a4";
      const pageWidthMm = isUsRegion ? 215.9 : 210;
      const pageHeightMm = isUsRegion ? 279.4 : 297;

      // Render in isolated iframe to prevent global CSS reset conflicts
      iframe = document.createElement("iframe");
      iframe.id = "pelsure-pdf-render-frame";
      iframe.setAttribute("scrolling", "no");
      iframe.style.position = "fixed";
      iframe.style.left = "0px";
      iframe.style.top = "0px";
      iframe.style.width = "800px";
      iframe.style.height = "1600px";
      iframe.style.border = "0";
      iframe.style.opacity = "0";
      iframe.style.pointerEvents = "none";
      iframe.style.zIndex = "-9999";
      document.body.appendChild(iframe);

      const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!frameDoc) throw new Error("Could not access iframe document");

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: targetFormat,
      });

      const partsToRender = activeDocParts.length > 0
        ? activeDocParts.map((p) => p.html)
        : [combinedHtml];

      const safeTitle = String(fullPrintTitle || "PelSure Document")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      for (let i = 0; i < partsToRender.length; i++) {
        const partHtml = partsToRender[i];
        const isTwoPage = typeof partHtml === "string" && partHtml.includes("two-page-doc");

        const sanitizedPartHtml = DOMPurify.sanitize(partHtml, {
          ADD_TAGS: ["style", "svg", "path", "rect", "circle", "defs", "linearGradient", "stop", "g"],
          ADD_ATTR: [
            "target", "style", "class", "viewBox", "xmlns", "d", "fill", "stroke", 
            "stroke-width", "width", "height", "id", "x1", "y1", "x2", "y2", "offset", "stop-color", "transform"
          ],
        });

        frameDoc.open();
        frameDoc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
    <style>
      ${DOCUMENT_STUDIO_CSS}
      ${PRINT_OPTIMIZED_PDF_CSS}
    </style>
  </head>
  <body style="background:#ffffff; margin:0; padding:0; overflow:hidden;">
    <div class="pelsure-doc-container${isTwoPage ? " two-page-doc" : ""}" style="width:800px; max-width:800px; box-sizing:border-box;">
      ${sanitizedPartHtml}
    </div>
  </body>
</html>`);
        frameDoc.close();

        // Allow DOM, SVGs, and inline layout inside iframe to settle
        await new Promise((resolve) => setTimeout(resolve, 250));

        const targetEl = frameDoc.querySelector(".pelsure-doc-container") || frameDoc.body;
        const docPages = frameDoc.querySelectorAll(".two-page-doc .doc-page");

        // Ensure iframe viewport is large enough to contain the full element without clipping
        const requiredHeight = Math.max(1600, (targetEl.scrollHeight || 1200) + 200);
        iframe.style.height = `${requiredHeight}px`;

        if (docPages && docPages.length > 1) {
          // Render each doc-page as an independent page in the PDF
          for (let pIdx = 0; pIdx < docPages.length; pIdx++) {
            if (i > 0 || pIdx > 0) {
              pdf.addPage();
            }
            const pageEl = docPages[pIdx];
            const canvas = await captureElementToCanvas(pageEl);

            const imgData = canvas.toDataURL("image/png");
            const renderedHeightMm = (canvas.height * pageWidthMm) / canvas.width;

            if (renderedHeightMm <= pageHeightMm * 1.15) {
              const fitScale = renderedHeightMm > pageHeightMm ? pageHeightMm / renderedHeightMm : 1;
              const fitWidth = pageWidthMm * fitScale;
              const fitX = (pageWidthMm - fitWidth) / 2;
              pdf.addImage(imgData, "PNG", fitX, 0, fitWidth, Math.min(pageHeightMm, renderedHeightMm * fitScale), undefined, "FAST");
            } else {
              let heightLeft = renderedHeightMm;
              let position = 0;
              pdf.addImage(imgData, "PNG", 0, position, pageWidthMm, renderedHeightMm, undefined, "FAST");
              heightLeft -= pageHeightMm;
              while (heightLeft > 0) {
                position -= pageHeightMm;
                pdf.addPage();
                pdf.addImage(imgData, "PNG", 0, position, pageWidthMm, renderedHeightMm, undefined, "FAST");
                heightLeft -= pageHeightMm;
              }
            }
          }
        } else {
          // Standard single or continuous document
          if (i > 0) {
            pdf.addPage();
          }

          const canvas = await captureElementToCanvas(targetEl);

          const imgData = canvas.toDataURL("image/png");
          const renderedHeightMm = (canvas.height * pageWidthMm) / canvas.width;

          if (renderedHeightMm <= pageHeightMm) {
            // Fits cleanly on 1 page with 100% full width and exact preview margins
            pdf.addImage(imgData, "PNG", 0, 0, pageWidthMm, renderedHeightMm, undefined, "FAST");
          } else if (renderedHeightMm <= pageHeightMm * 1.15) {
            // Fits on 1 page with minor proportional scaling to prevent an awkward spillover onto page 2
            const fitScale = pageHeightMm / renderedHeightMm;
            const fitWidth = pageWidthMm * fitScale;
            const fitX = (pageWidthMm - fitWidth) / 2;
            pdf.addImage(imgData, "PNG", fitX, 0, fitWidth, pageHeightMm, undefined, "FAST");
          } else {
            // Multi-page document: slice smoothly across pages with 100% full width
            let heightLeft = renderedHeightMm;
            let position = 0;

            pdf.addImage(imgData, "PNG", 0, position, pageWidthMm, renderedHeightMm, undefined, "FAST");
            heightLeft -= pageHeightMm;

            while (heightLeft > 0) {
              position -= pageHeightMm;
              pdf.addPage();
              pdf.addImage(imgData, "PNG", 0, position, pageWidthMm, renderedHeightMm, undefined, "FAST");
              heightLeft -= pageHeightMm;
            }
          }
        }
      }

      const safeFilename = sanitizeDocFileName(fullPrintTitle || "PelSure_Document");
      if (triggerDownload) {
        pdf.save(`${safeFilename}.pdf`);
      }

      return { success: true, fileName: `${safeFilename}.pdf`, safeFilename, pdf };
    } catch (err) {
      console.error("[DocumentPreviewModal] PDF generation failed:", err);
      // Fallback: direct programmatic PDF without opening print dialog
      try {
        const isUsRegion = activeRegionCode === "US";
        const targetFormat = isUsRegion ? "letter" : "a4";
        const safeFilename = sanitizeDocFileName(fullPrintTitle || "PelSure_Document");
        const fallbackPdf = new jsPDF({ orientation: "portrait", unit: "mm", format: targetFormat });
        fallbackPdf.setFont("helvetica", "bold");
        fallbackPdf.setFontSize(16);
        fallbackPdf.text(fullPrintTitle || "PelSure Insurance Document", 15, 20);
        fallbackPdf.setFont("helvetica", "normal");
        fallbackPdf.setFontSize(10);
        fallbackPdf.text(`Client: ${cleanClientName || "Valued Client"}`, 15, 30);
        fallbackPdf.text(`Reference: ${cleanQuoteRef || "—"}`, 15, 36);
        fallbackPdf.text(`Generated: ${formatDateHuman(new Date())}`, 15, 42);
        if (triggerDownload) {
          fallbackPdf.save(`${safeFilename}.pdf`);
        }
        return { success: true, fileName: `${safeFilename}.pdf`, safeFilename, pdf: fallbackPdf };
      } catch (fallbackErr) {
        console.error("[DocumentPreviewModal] Fallback PDF also failed:", fallbackErr);
        return { success: false, error: fallbackErr };
      }
    } finally {
      if (iframe && iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadPdf = async () => {
    const res = await generateAndSavePdf(true);
    if (res?.success) {
      setDeliveryNotice({
        type: "download",
        channel: "local",
        fileName: res.fileName,
        title: "Document Downloaded to Local Computer",
        message: "File is saved to your default Downloads folder.",
      });
      setDownloadConfirmation(`PDF downloaded successfully: ${res.fileName}`);
      setTimeout(() => setDownloadConfirmation(""), 4500);
    } else {
      setDownloadConfirmation("PDF download failed. Please check browser file download permissions.");
      setTimeout(() => setDownloadConfirmation(""), 4500);
    }
  };

  const handleCopyWhatsApp = () => {
    if (!whatsappText) return;
    try {
      navigator.clipboard?.writeText(whatsappText).catch(() => {});
    } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const targetClientEmail = effectiveClient?.email || quote?.clientEmail || policy?.clientEmail || client?.email || "";
  const targetClientPhone = recipientPhone ||
    effectiveClient?.phone ||
    effectiveClient?.contactPhone ||
    effectiveClient?.mobile ||
    quote?.clientPhone ||
    quote?.client_phone ||
    quote?.phone ||
    quote?.setup?.clientPhone ||
    quote?.quoteData?.setup?.clientPhone ||
    quote?.data?.setup?.clientPhone ||
    policy?.clientPhone ||
    policy?.client_phone ||
    policy?.phone ||
    client?.phone ||
    client?.clientPhone ||
    client?.client_phone ||
    effectiveEntity?.clientPhone ||
    effectiveEntity?.client_phone ||
    effectiveEntity?.phone ||
    effectiveEntity?.setup?.clientPhone ||
    effectiveEntity?.setup?.phone ||
    effectiveEntity?.quoteData?.setup?.clientPhone ||
    effectiveEntity?.data?.setup?.clientPhone ||
    "";

  const handleOpenWhatsApp = async () => {
    if (whatsappText) {
      try {
        navigator.clipboard?.writeText(whatsappText).catch(() => {});
      } catch {}
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }

    let generatedFileName = `${sanitizeDocFileName(fullPrintTitle || "PelSure_Document")}.pdf`;
    if (appSettings?.autoSaveDocsOnSend !== false) {
      const res = await generateAndSavePdf(true);
      if (res?.fileName) {
        generatedFileName = res.fileName;
      }
    }

    let cleanPhone = String(targetClientPhone || "").replace(/[^\d]/g, "");
    if (cleanPhone.startsWith("0")) {
      const regionPrefixes = { MY: "60", SG: "65", IN: "91", AE: "971", GB: "44", US: "1", AU: "61" };
      const code = regionPrefixes[activeRegionCode] || "60";
      cleanPhone = `${code}${cleanPhone.slice(1)}`;
    }

    const channelPref = appSettings?.whatsappChannel || "in_app";

    if (channelPref === "in_app") {
      useAppStore.getState().setShowAI(true);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("pelsure-open-whatsapp-panel", {
            detail: {
              phone: cleanPhone,
              text: whatsappText || "",
              fileName: generatedFileName,
              clientName: effectiveClient?.displayName || effectiveClient?.name || "Client",
            },
          })
        );
      }

      // Close share menu and close the modal dialog to completely eliminate the z-index clash with the WhatsApp panel
      setShowShareMenu(false);
      onClose?.();

      const store = useAppStore.getState();
      if (store.addToast) {
        store.addToast(
          `PDF saved to Downloads & WhatsApp opened${cleanPhone ? ` for +${cleanPhone}` : ""}.`,
          "success"
        );
      }
    } else {
      const encoded = encodeURIComponent(whatsappText || "");
      const url = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
      openExternalUrl(url, channelPref);

      setDeliveryNotice({
        type: "whatsapp",
        channel: channelPref === "desktop" ? "WhatsApp Desktop" : "WhatsApp Web",
        fileName: generatedFileName,
        title: "PDF Saved to Downloads & WhatsApp Dispatched",
        message: "Chat opened with message pre-filled. Drag & drop the PDF or click Open Folder to attach.",
      });
    }
  };

  const handleOpenEmail = async () => {
    let generatedFileName = `${sanitizeDocFileName(fullPrintTitle || "PelSure_Document")}.pdf`;
    if (appSettings?.autoSaveDocsOnSend !== false) {
      const res = await generateAndSavePdf(true);
      if (res?.fileName) {
        generatedFileName = res.fileName;
      }
    }

    const docSubject = isQuoteMode
      ? `[Quotation Proposal] ${effectiveEntity?.quoteRef || "Quotation"} - ${effectiveClient?.displayName || effectiveClient?.name || "Client"}`
      : `[Insurance Policy Pack] ${effectiveEntity?.policyNumber || "Policy"} - ${effectiveClient?.displayName || effectiveClient?.name || "Client"}`;
    
    const currSym = effectiveAgency?.currencySymbol || settingsCtx?.regionPreset?.currencySymbol || "$";
    const emailBody = whatsappText ||
      `Dear ${effectiveClient?.displayName || effectiveClient?.name || "Valued Client"},\n\nPlease find attached the ${isQuoteMode ? "quotation proposal" : "official policy schedule and documents"}.\n\nReference: ${effectiveEntity?.policyNumber || effectiveEntity?.quoteRef || "—"}\nInsurer: ${effectiveEntity?.insurer || "Underwriter"}\nTotal Due: ${effectiveEntity?.totalPayable ? `${currSym} ${Number(effectiveEntity.totalPayable).toFixed(2)}` : "As scheduled"}\n\nBest regards,\n${effectiveAgency?.brokerName || "PelSure Servicing Team"}\n${effectiveAgency?.agencyName || ""}`;
    
    const mailtoUrl = `mailto:${encodeURIComponent(targetClientEmail)}?subject=${encodeURIComponent(docSubject)}&body=${encodeURIComponent(emailBody)}`;
    openExternalUrl(mailtoUrl);

    setDeliveryNotice({
      type: "email",
      channel: "Default Email Client",
      fileName: generatedFileName,
      title: "PDF Saved to Downloads & Email Draft Opened",
      message: "Email composer opened with client details. Click Open Folder to attach your PDF in 1 click.",
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative flex flex-col w-full max-w-5xl max-h-[92vh] bg-card border border-border rounded-xl shadow-2xl overflow-hidden">
        
        {/* Floating Download Confirmation Toast */}
        {downloadConfirmation && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[250] flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white font-medium text-xs shadow-xl animate-in fade-in slide-in-from-top-2 duration-200">
            <CheckCircle size={16} weight="fill" />
            <span>{downloadConfirmation}</span>
          </div>
        )}

        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-border bg-card shrink-0 gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0 border border-primary/20">
              <FileText size={19} weight="bold" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-foreground truncate max-w-[340px] sm:max-w-md" title={`${displayTitle} (${fullPrintTitle}.pdf)`}>
                  {displayTitle}
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                  {isQuoteMode ? "Quotation Stage" : "Policy Pack"} · {activeDocCount} {activeDocCount === 1 ? "Doc" : "Docs Selected"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5 truncate">
                <span>Output Name:</span>
                <span className="font-mono text-[11px] font-medium text-foreground/85 bg-muted/60 px-1.5 py-0.5 rounded border border-border/50">
                  {fullPrintTitle}.pdf
                </span>
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Delivery / Share Dropdown Menu */}
            <div className="relative" ref={shareMenuRef}>
              <button
                type="button"
                onClick={() => setShowShareMenu((prev) => !prev)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                title="Send via WhatsApp or Email"
              >
                <WhatsappLogo size={15} weight="fill" />
                <span>Send / Share</span>
                <CaretDown size={12} weight="bold" className={`transition-transform duration-200 ${showShareMenu ? "rotate-180" : ""}`} />
              </button>

              {showShareMenu && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-68 rounded-xl border border-border shadow-2xl p-1.5 z-[210] animate-in fade-in zoom-in-95 duration-150"
                  style={{ backgroundColor: "hsl(var(--card))" }}
                >
                  <div className="px-2.5 py-1.5 border-b border-border/60 mb-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Export & Delivery</p>
                  </div>

                  {/* 1. Download PDF */}
                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadPdf();
                      setShowShareMenu(false);
                    }}
                    disabled={isGeneratingPdf}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-foreground hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer group disabled:opacity-60"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
                      <FilePdf size={16} weight="bold" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground group-hover:text-primary">
                        {isGeneratingPdf ? "Generating PDF…" : "Download PDF Document"}
                      </div>
                      <div className="text-[10.5px] text-muted-foreground truncate">{fullPrintTitle}.pdf</div>
                    </div>
                  </button>

                  {/* 2. Print Document */}
                  <button
                    type="button"
                    onClick={() => {
                      handlePrint();
                      setShowShareMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-foreground hover:bg-muted transition-colors cursor-pointer group"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-muted-foreground shrink-0">
                      <Printer size={16} weight="bold" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground">Print Document</div>
                      <div className="text-[10.5px] text-muted-foreground truncate">Opens system print & PDF dialog</div>
                    </div>
                  </button>

                  <div className="my-1 border-t border-border/50" />

                  {/* 3. Send WhatsApp */}
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenWhatsApp();
                      setShowShareMenu(false);
                    }}
                    disabled={isGeneratingPdf}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-foreground hover:bg-emerald-500/10 hover:text-emerald-400 transition-colors cursor-pointer group disabled:opacity-60"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-500 shrink-0">
                      <WhatsappLogo size={16} weight="fill" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground group-hover:text-emerald-400">Send via WhatsApp</div>
                      <div className="text-[10.5px] text-muted-foreground truncate">
                        {isGeneratingPdf ? "Preparing PDF document…" : "Auto-saves PDF & opens chat with message"}
                      </div>
                    </div>
                  </button>

                  {/* 4. Send Email */}
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenEmail();
                      setShowShareMenu(false);
                    }}
                    disabled={isGeneratingPdf}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-foreground hover:bg-blue-500/10 hover:text-blue-400 transition-colors cursor-pointer group disabled:opacity-60"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-500/15 text-blue-500 shrink-0">
                      <EnvelopeSimple size={16} weight="bold" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground group-hover:text-blue-400">Send via Email</div>
                      <div className="text-[10.5px] text-muted-foreground truncate">
                        {isGeneratingPdf ? "Preparing PDF document…" : "Auto-saves PDF & opens email draft"}
                      </div>
                    </div>
                  </button>

                  {/* 5. Copy Text */}
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyWhatsApp();
                      setShowShareMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-foreground hover:bg-muted transition-colors cursor-pointer group"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-muted-foreground shrink-0">
                      {copied ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground">{copied ? "Copied to Clipboard!" : "Copy Summary Text"}</div>
                      <div className="text-[10.5px] text-muted-foreground">Copy proposal text for messaging</div>
                    </div>
                  </button>
                </div>
              )}
            </div>


            {/* Direct Download PDF Button */}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf || activeDocCount === 0}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-card hover:bg-muted text-foreground border border-border text-xs font-semibold transition-colors cursor-pointer shadow-2xs disabled:opacity-50 whitespace-nowrap"
              title={`Download PDF Document (${fullPrintTitle}.pdf)`}
            >
              <FilePdf size={15} weight="bold" className="text-rose-500 shrink-0" />
              <span>{isGeneratingPdf ? "Generating…" : "Download PDF"}</span>
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={activeDocCount === 0}
              className="flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap"
              title={`Print Document (${fullPrintTitle})`}
            >
              <Printer size={15} weight="bold" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center justify-center h-8 w-8 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer ml-1"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Modular Document Inclusion Checklist */}
        <div className="flex items-center justify-between gap-3 px-6 py-2.5 bg-muted/40 border-b border-border flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
              <Stack size={14} className="text-primary" /> {isQuoteMode ? "Proposal Docs:" : "Policy Pack:"}
            </span>

            {isQuoteMode ? (
              <>
                {/* Checkbox Q1: Quotation Proposal */}
                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                  selectedQuoteDocs.quoteProposal
                    ? "bg-primary/10 border-primary/30 text-primary font-semibold"
                    : "bg-background border-border text-foreground hover:bg-muted"
                }`}>
                  <input
                    type="checkbox"
                    checked={selectedQuoteDocs.quoteProposal}
                    onChange={() => toggleQuoteDoc("quoteProposal")}
                    className="accent-primary h-3.5 w-3.5 cursor-pointer rounded"
                  />
                  <span>{docNames.quoteProposal}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/15 text-primary font-medium">{docNames.quoteProposalSub}</span>
                </label>

                {/* Checkbox Q2: Proforma Estimate */}
                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                  selectedQuoteDocs.proformaEstimate
                    ? "bg-sky-500/15 border-sky-500/30 text-sky-500 font-semibold"
                    : "bg-background border-border text-foreground hover:bg-muted"
                }`}>
                  <input
                    type="checkbox"
                    checked={selectedQuoteDocs.proformaEstimate}
                    onChange={() => toggleQuoteDoc("proformaEstimate")}
                    className="accent-sky-500 h-3.5 w-3.5 cursor-pointer rounded"
                  />
                  <span>{docNames.proformaEstimate}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 font-medium">{docNames.proformaEstimateSub}</span>
                </label>
              </>
            ) : (
              <>
                {/* Checkbox 1: Schedule */}
                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                  selectedPolicyDocs.schedule
                    ? "bg-primary/10 border-primary/30 text-primary font-semibold"
                    : "bg-background border-border text-foreground hover:bg-muted"
                }`}>
                  <input
                    type="checkbox"
                    checked={selectedPolicyDocs.schedule}
                    onChange={() => togglePolicyDoc("schedule")}
                    className="accent-primary h-3.5 w-3.5 cursor-pointer rounded"
                  />
                  <span>{docNames.schedule}</span>
                </label>

                {/* Checkbox 2: Debit Note (Client Invoice) */}
                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                  selectedPolicyDocs.debitNote
                    ? "bg-sky-500/15 border-sky-500/30 text-sky-500 font-semibold"
                    : "bg-background border-border text-foreground hover:bg-muted"
                }`}>
                  <input
                    type="checkbox"
                    checked={selectedPolicyDocs.debitNote}
                    onChange={() => togglePolicyDoc("debitNote")}
                    className="accent-sky-500 h-3.5 w-3.5 cursor-pointer rounded"
                  />
                  <span>{docNames.debitNote}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 font-medium">{docNames.debitNoteSub}</span>
                </label>

                {/* Checkbox 3: Insurer Closing Statement */}
                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                  selectedPolicyDocs.closingStatement
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-500 font-semibold"
                    : "bg-background border-border text-foreground hover:bg-muted"
                }`}>
                  <input
                    type="checkbox"
                    checked={selectedPolicyDocs.closingStatement}
                    onChange={() => togglePolicyDoc("closingStatement")}
                    className="accent-emerald-500 h-3.5 w-3.5 cursor-pointer rounded"
                  />
                  <span>{docNames.closingStatement}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium">{docNames.closingStatementSub}</span>
                </label>

                {/* Checkbox 4: Receipt Voucher */}
                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                  selectedPolicyDocs.receipt
                    ? "bg-primary/10 border-primary/30 text-primary font-semibold"
                    : "bg-background border-border text-foreground hover:bg-muted"
                }`}>
                  <input
                    type="checkbox"
                    checked={selectedPolicyDocs.receipt}
                    onChange={() => togglePolicyDoc("receipt")}
                    className="accent-primary h-3.5 w-3.5 cursor-pointer rounded"
                  />
                  <span>{docNames.receipt}</span>
                </label>

                {/* Checkbox 5: Certificate of Currency */}
                <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                  selectedPolicyDocs.coi
                    ? "bg-primary/10 border-primary/30 text-primary font-semibold"
                    : "bg-background border-border text-foreground hover:bg-muted"
                }`}>
                  <input
                    type="checkbox"
                    checked={selectedPolicyDocs.coi}
                    onChange={() => togglePolicyDoc("coi")}
                    className="accent-primary h-3.5 w-3.5 cursor-pointer rounded"
                  />
                  <span>{docNames.coi}</span>
                </label>

                {/* Checkbox US-1: ACORD 50 Auto Card */}
                {docNames.autoCard && (
                  <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                    selectedPolicyDocs.autoCard
                      ? "bg-amber-500/15 border-amber-500/30 text-amber-500 font-semibold"
                      : "bg-background border-border text-foreground hover:bg-muted"
                  }`}>
                    <input
                      type="checkbox"
                      checked={selectedPolicyDocs.autoCard}
                      onChange={() => togglePolicyDoc("autoCard")}
                      className="accent-amber-500 h-3.5 w-3.5 cursor-pointer rounded"
                    />
                    <span>{docNames.autoCard}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-medium">{docNames.autoCardSub}</span>
                  </label>
                )}

                {/* Checkbox US-2: ACORD 101 Remarks */}
                {docNames.remarks && (
                  <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                    selectedPolicyDocs.remarks
                      ? "bg-indigo-500/15 border-indigo-500/30 text-indigo-400 font-semibold"
                      : "bg-background border-border text-foreground hover:bg-muted"
                  }`}>
                    <input
                      type="checkbox"
                      checked={selectedPolicyDocs.remarks}
                      onChange={() => togglePolicyDoc("remarks")}
                      className="accent-indigo-500 h-3.5 w-3.5 cursor-pointer rounded"
                    />
                    <span>{docNames.remarks}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-medium">{docNames.remarksSub}</span>
                  </label>
                )}

                {/* Checkbox UK: Motor Certificate */}
                {activeRegionCode === "UK" && docNames.motorCert && (
                  <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                    selectedPolicyDocs.ukMotor
                      ? "bg-amber-500/15 border-amber-500/30 text-amber-500 font-semibold"
                      : "bg-background border-border text-foreground hover:bg-muted"
                  }`}>
                    <input
                      type="checkbox"
                      checked={selectedPolicyDocs.ukMotor}
                      onChange={() => togglePolicyDoc("ukMotor")}
                      className="accent-amber-500 h-3.5 w-3.5 cursor-pointer rounded"
                    />
                    <span>{docNames.motorCert}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-medium">{docNames.motorCertSub}</span>
                  </label>
                )}

                {/* Checkbox IN: Form 51 Motor */}
                {activeRegionCode === "IN" && docNames.motorCert && (
                  <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                    selectedPolicyDocs.form51
                      ? "bg-amber-500/15 border-amber-500/30 text-amber-500 font-semibold"
                      : "bg-background border-border text-foreground hover:bg-muted"
                  }`}>
                    <input
                      type="checkbox"
                      checked={selectedPolicyDocs.form51}
                      onChange={() => togglePolicyDoc("form51")}
                      className="accent-amber-500 h-3.5 w-3.5 cursor-pointer rounded"
                    />
                    <span>{docNames.motorCert}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-medium">{docNames.motorCertSub}</span>
                  </label>
                )}

                {/* Checkbox: Endorsement (if available) */}
                {hasEndorsement && (
                  <label className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                    selectedPolicyDocs.endorsement
                      ? "bg-violet-500/15 border-violet-500/30 text-violet-400 font-semibold"
                      : "bg-background border-border text-foreground hover:bg-muted"
                  }`}>
                    <input
                      type="checkbox"
                      checked={selectedPolicyDocs.endorsement}
                      onChange={() => togglePolicyDoc("endorsement")}
                      className="accent-violet-500 h-3.5 w-3.5 cursor-pointer rounded"
                    />
                    <span>{docNames.endorsement}</span>
                  </label>
                )}
              </>
            )}
          </div>

          {/* Quick Presets */}
          <div className="flex items-center gap-2 shrink-0">
            {isQuoteMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedQuoteDocs({ quoteProposal: true, proformaEstimate: true })}
                  className="px-2 py-1 text-xs font-semibold text-primary hover:underline cursor-pointer border-none bg-transparent"
                >
                  Select All (Proposal Pack)
                </button>
                <span className="text-muted-foreground text-xs">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedQuoteDocs({ quoteProposal: true, proformaEstimate: false })}
                  className="px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent"
                >
                  Proposal Only
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedPolicyDocs({
                    schedule: true,
                    debitNote: true,
                    closingStatement: true,
                    receipt: true,
                    coi: true,
                    autoCard: Boolean(docNames.autoCard),
                    remarks: Boolean(docNames.remarks),
                    ukMotor: activeRegionCode === "UK",
                    form51: activeRegionCode === "IN",
                    endorsement: hasEndorsement,
                  })}
                  className="px-2 py-1 text-xs font-semibold text-primary hover:underline cursor-pointer border-none bg-transparent"
                >
                  Select All (Full Pack)
                </button>
                <span className="text-muted-foreground text-xs">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedPolicyDocs({
                    schedule: true,
                    debitNote: false,
                    closingStatement: false,
                    receipt: false,
                    coi: false,
                    autoCard: false,
                    remarks: false,
                    ukMotor: false,
                    form51: false,
                    endorsement: false,
                  })}
                  className="px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent"
                >
                  Schedule Only
                </button>
              </>
            )}
          </div>
        </div>

        {/* Floating Delivery & Auto-Download HUD Banner */}
        {deliveryNotice && (
          <div
            className={`mx-6 my-2 px-4 py-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg z-[220] animate-in fade-in slide-in-from-top-2 duration-200 shrink-0 ${
              deliveryNotice.type === "whatsapp"
                ? "bg-[#0c1f17] border-emerald-500/35 text-emerald-100"
                : deliveryNotice.type === "email"
                ? "bg-[#0b1b2f] border-blue-500/35 text-blue-100"
                : "bg-secondary/70 border-border text-foreground"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                  deliveryNotice.type === "whatsapp"
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                    : deliveryNotice.type === "email"
                    ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                    : "bg-primary/20 text-primary border border-primary/30"
                }`}
              >
                {deliveryNotice.type === "whatsapp" ? (
                  <WhatsappLogo size={20} weight="fill" />
                ) : deliveryNotice.type === "email" ? (
                  <EnvelopeSimple size={20} weight="bold" />
                ) : (
                  <FilePdf size={20} weight="bold" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold tracking-tight text-white">
                    {deliveryNotice.title}
                  </span>
                  <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-black/40 border border-white/10 text-white/90 truncate max-w-[260px]">
                    {deliveryNotice.fileName}
                  </span>
                </div>
                <p className="text-[11px] opacity-85 mt-0.5 leading-tight">
                  {deliveryNotice.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={handleOpenDownloadsFolder}
                className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 transition-all cursor-pointer shadow-xs whitespace-nowrap"
                title="Open the Downloads folder in Windows File Explorer"
              >
                <FolderOpen size={14} weight="bold" />
                <span>Open Folder</span>
              </button>
              <button
                type="button"
                onClick={() => setDeliveryNotice(null)}
                className="h-7 w-7 rounded-lg bg-transparent hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Dismiss"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Viewport with Breathing Room */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-10 bg-slate-950/85 flex flex-col items-center">
          <div ref={printContentRef} className="w-full max-w-[800px] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200/90 overflow-hidden my-4 shrink-0">
            <style>{DOCUMENT_STUDIO_CSS}</style>
            <div 
              className={`pelsure-doc-container${combinedHtml?.includes("two-page-doc") ? " two-page-doc" : ""}`}
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(combinedHtml, {
                  ADD_TAGS: ["style", "svg", "path", "rect", "circle"],
                  ADD_ATTR: ["target", "style", "class", "viewBox", "xmlns", "d", "fill", "stroke"],
                }),
              }}
            />
          </div>
        </div>

      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
